export const TWO_PI = Math.PI * 2;
export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 9;
export const MAX_ITEMS = 24;
export const MAX_GROUPS = 12;
export const MAX_HISTORY = 100;
export const HISTORY_PREVIEW = 8;

// Sakuga 风格：白纸、墨线、薰衣草与粉色点缀，全部为平涂色块
export const PALETTES = {
  light: {
    colors: ["#8f8df7", "#ff9fce", "#b8b3ff", "#ffd166", "#7ad7c4", "#c9c4ff", "#ffc0de", "#9de6d6"],
    ink: "#1d1a4a",
    outline: "#1d1a4a",
    rim: "#1d1a4a",
    paper: "#ffffff",
    shade: "#dcdaf0",
    accent: "#ff5fa8",
    hub: "#f4f3fc",
  },
  dark: {
    colors: ["#9d9bff", "#ff9fce", "#b8b3ff", "#ffd166", "#7ad7c4", "#c9c4ff", "#ffc0de", "#9de6d6"],
    ink: "#f4f3fc",
    outline: "#1d1a4a",
    rim: "#b8b3ff",
    paper: "#252052",
    shade: "#3b3578",
    accent: "#ff5fa8",
    hub: "#1d1a4a",
  },
};

const DEFAULT_NAMES = ["火锅", "烧烤", "日料", "麻辣烫", "炸鸡汉堡", "兰州拉面", "煲仔饭", "轻食沙拉"];

export const DEFAULT_ITEMS = DEFAULT_NAMES.map((name) => ({
  name,
  weight: 1,
  flavor: "",
  detail: "",
}));

export const DEFAULT_GROUPS = [
  { id: "default", name: "默认分组", items: DEFAULT_ITEMS },
];

export function normalizeAngle(angle) {
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
}

export function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];

  const out = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      out.push({ name: entry, at: null });
    } else if (entry && typeof entry === "object" && typeof entry.name === "string") {
      const at = Number(entry.at);
      out.push({ name: entry.name, at: Number.isFinite(at) ? at : null });
    }
    if (out.length >= MAX_HISTORY) break;
  }
  return out;
}

export function getSegments(items) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let acc = 0;

  return items.map((item) => {
    const frac = item.weight / total;
    const segment = { start: acc, frac };
    acc += frac;
    return segment;
  });
}

export function pickWeighted(items) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;

  for (let i = 0; i < items.length; i++) {
    roll -= items[i].weight;
    if (roll < 0) return i;
  }
  return items.length - 1;
}

