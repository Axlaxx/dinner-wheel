import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DINNER_WHEEL_DB || path.join(__dirname, "data.sqlite");
const PORT = Number(process.env.PORT) || 6767;

const MAX_ITEMS = 24;
const MAX_GROUPS = 12;
const MAX_HISTORY = 100;
const MIN_WEIGHT = 1;
const MAX_WEIGHT = 9;
const DEFAULT_GROUP_ID = "default";

const DEFAULT_ITEMS = [
  "火锅",
  "烧烤",
  "日料",
  "麻辣烫",
  "炸鸡汉堡",
  "兰州拉面",
  "煲仔饭",
  "轻食沙拉",
].map((name) => ({ name, weight: 1, flavor: "", detail: "" }));

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    position INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    weight INTEGER NOT NULL DEFAULT 1,
    flavor TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    position INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    at INTEGER
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// 旧库没有分组：补字段，并把已有选项归入默认分组，不丢数据
const itemColumns = db.prepare("PRAGMA table_info(items)").all();
if (!itemColumns.some((column) => column.name === "group_id")) {
  db.exec("ALTER TABLE items ADD COLUMN group_id TEXT NOT NULL DEFAULT ''");
}

const groupCount = db.prepare("SELECT COUNT(*) AS total FROM groups").get().total;
if (groupCount === 0) {
  db.prepare("INSERT INTO groups (id, name, position) VALUES (?, ?, ?)").run(
    DEFAULT_GROUP_ID,
    "默认分组",
    0
  );
  db.prepare("UPDATE items SET group_id = ? WHERE group_id = ''").run(DEFAULT_GROUP_ID);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeItems(raw, minCount = 2) {
  if (!Array.isArray(raw)) return null;

  const clean = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;

    const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 12) : "";
    if (!name) continue;

    const weightRaw = Number(entry.weight);
    const weight = Number.isFinite(weightRaw)
      ? clamp(Math.round(weightRaw * 10) / 10, MIN_WEIGHT, MAX_WEIGHT)
      : 1;

    clean.push({
      name,
      weight,
      flavor: typeof entry.flavor === "string" ? entry.flavor.trim().slice(0, 20) : "",
      detail: typeof entry.detail === "string" ? entry.detail.trim().slice(0, 80) : "",
    });

    if (clean.length >= MAX_ITEMS) break;
  }

  return clean.length >= minCount ? clean : null;
}

function normalizeGroups(raw) {
  if (!Array.isArray(raw)) return null;

  const groups = [];
  const seen = new Set();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;

    const id = typeof entry.id === "string" ? entry.id.trim().slice(0, 64) : "";
    if (!id || seen.has(id)) continue;

    // 分组允许少于两个选项（例如转中后移除到只剩一个），转盘会提示补充
    const items = normalizeItems(entry.items, 0);
    if (!items) continue;

    seen.add(id);
    const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 12) : "";
    groups.push({ id, name: name || `分组 ${groups.length + 1}`, items });

    if (groups.length >= MAX_GROUPS) break;
  }

  return groups.length ? groups : null;
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];

  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    if (typeof entry.name !== "string" || !entry.name.trim()) continue;

    const at = Number(entry.at);
    out.push({
      name: entry.name.trim().slice(0, 12),
      at: Number.isFinite(at) ? Math.trunc(at) : null,
    });

    if (out.length >= MAX_HISTORY) break;
  }
  return out;
}

function readState() {
  const groupRows = db
    .prepare("SELECT id, name FROM groups ORDER BY position ASC")
    .all();
  const itemRows = db
    .prepare("SELECT group_id, name, weight, flavor, detail FROM items ORDER BY position ASC")
    .all();

  const groups = groupRows.map((group) => ({
    id: group.id,
    name: group.name,
    items: itemRows
      .filter((item) => item.group_id === group.id)
      .map((item) => ({
        name: item.name,
        weight: item.weight,
        flavor: item.flavor,
        detail: item.detail,
      })),
  }));

  const history = db
    .prepare("SELECT name, at FROM history ORDER BY id ASC LIMIT ?")
    .all(MAX_HISTORY);

  const activeRow = db
    .prepare("SELECT value FROM settings WHERE key = 'activeGroupId'")
    .get();
  const removeRow = db
    .prepare("SELECT value FROM settings WHERE key = 'removeWinner'")
    .get();

  const activeGroupId = groups.some((group) => group.id === activeRow?.value)
    ? activeRow.value
    : groups[0]?.id ?? null;

  return {
    groups,
    activeGroupId,
    history,
    removeWinner: removeRow?.value === "1",
  };
}

function writeState({ groups, activeGroupId, history, removeWinner }) {
  const insertGroup = db.prepare(
    "INSERT INTO groups (id, name, position) VALUES (?, ?, ?)"
  );
  const insertItem = db.prepare(
    "INSERT INTO items (group_id, name, weight, flavor, detail, position) VALUES (?, ?, ?, ?, ?, ?)"
  );
  const insertHistory = db.prepare("INSERT INTO history (name, at) VALUES (?, ?)");
  const upsertSetting = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );

  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM items");
    db.exec("DELETE FROM groups");
    db.exec("DELETE FROM history");

    groups.forEach((group, groupIndex) => {
      insertGroup.run(group.id, group.name, groupIndex);
      group.items.forEach((item, itemIndex) => {
        insertItem.run(group.id, item.name, item.weight, item.flavor, item.detail, itemIndex);
      });
    });

    history.forEach((entry) => insertHistory.run(entry.name, entry.at));

    upsertSetting.run("activeGroupId", activeGroupId);
    upsertSetting.run("removeWinner", removeWinner ? "1" : "0");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const itemCount = db.prepare("SELECT COUNT(*) AS total FROM items").get().total;
if (itemCount === 0) {
  const firstGroup = db.prepare("SELECT id FROM groups ORDER BY position ASC LIMIT 1").get();
  const insertItem = db.prepare(
    "INSERT INTO items (group_id, name, weight, flavor, detail, position) VALUES (?, ?, ?, ?, ?, ?)"
  );
  DEFAULT_ITEMS.forEach((item, index) => {
    insertItem.run(firstGroup.id, item.name, item.weight, item.flavor, item.detail, index);
  });
}

const app = express();
app.use(express.json({ limit: "256kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/state", (_req, res) => {
  res.json(readState());
});

app.put("/api/state", (req, res) => {
  const body = req.body || {};
  const groups = normalizeGroups(body.groups);

  if (!groups) {
    res.status(400).json({
      error: "分组数据不合法：至少需要一个分组，选项名称不能为空。请联系管理员。",
    });
    return;
  }

  const activeGroupId = groups.some((group) => group.id === body.activeGroupId)
    ? body.activeGroupId
    : groups[0].id;

  writeState({
    groups,
    activeGroupId,
    history: normalizeHistory(body.history),
    removeWinner: body.removeWinner === true,
  });

  res.json(readState());
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "接口不存在，请检查地址或联系管理员。" });
});

const httpServer = http.createServer(app);

// 开发时由 Vite 中间件提供页面和 HMR；--serve-dist 时直接托管构建产物
async function attachFrontend() {
  if (process.argv.includes("--serve-dist")) {
    const distDir = path.join(__dirname, "../dist");
    if (!fs.existsSync(path.join(distDir, "index.html"))) {
      console.warn("[dinner-wheel] 未找到 dist/index.html，请先执行 npm run build");
    }

    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      res.sendFile(path.join(distDir, "index.html"), (error) => {
        if (error) next(error);
      });
    });
    return null;
  }

  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: "spa",
  });
  app.use(vite.middlewares);
  return vite;
}

const vite = await attachFrontend();

app.use((error, _req, res, _next) => {
  console.error("[dinner-wheel] 请求处理失败：", error);

  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ error: "请求数据格式错误，请重试或联系管理员。" });
    return;
  }

  res.status(500).json({ error: "服务内部错误，请稍后重试或联系管理员。" });
});

httpServer.listen(PORT, "127.0.0.1", () => {
  console.log(`[dinner-wheel] 已启动（${vite ? "开发" : "生产"}模式）：http://127.0.0.1:${PORT}`);
  console.log(`[dinner-wheel] 数据库文件：${DB_PATH}`);
});

function shutdown() {
  httpServer.close(async () => {
    if (vite) await vite.close();
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);