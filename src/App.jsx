import { useCallback, useEffect, useRef, useState } from "react";
import { History, Moon, Sun, Volume2, VolumeX } from "lucide-react";
import Wheel from "@/components/Wheel";
import ConfigPanel from "@/components/ConfigPanel";
import HistoryDialog from "@/components/HistoryDialog";
import ModeTabs from "@/components/ModeTabs";
import PackStage from "@/components/PackStage";
import ResultDialog from "@/components/ResultDialog";
import { SakugaToast } from "@/components/ui/sakuga-controls";
import { getFx, toast } from "@/lib/feedback";
import { fetchState, saveState } from "@/lib/api";
import { buildPackCard } from "@/lib/pack";
import { KEYS, hadStorageReadError, readJSON, writeJSON } from "@/lib/storage";
import {
  DEFAULT_GROUPS,
  HISTORY_PREVIEW,
  MAX_HISTORY,
  normalizeHistory,
  pickWeighted,
} from "@/lib/wheel";

// 侧边面板从右边（桌面）或底部（手机）进出，在边缘补一点动画特效
function playPanelFx(opening) {
  const fx = getFx();
  if (!fx) return;

  const desktop = window.innerWidth >= 1024;
  const x = window.scrollX + (desktop ? window.innerWidth - 80 : window.innerWidth / 2);
  const y = window.scrollY + (desktop ? window.innerHeight * 0.34 : window.innerHeight - 120);

  if (opening) {
    fx.lines(x, y, { n: 7, dir: Math.PI, len: 46, spread: 40, life: 0.4 });
    fx.ticks(x, y - 60, {
      n: 3,
      r: 4,
      len: 16,
      dir: desktop ? -Math.PI / 2 : 0,
      fan: 0.5,
      life: 0.4,
    });
    fx.sfx("shu", x, y - 90, { size: 64, rot: desktop ? -1.3 : -0.1, life: 0.6 });
  } else {
    fx.puff(x, y, { size: 12, n: 5, life: 0.6 });
    fx.sfx("zuza", x, y - 40, { size: 64, rot: desktop ? -1.2 : -0.08, life: 0.65 });
  }
}

export default function App() {
  const [groups, setGroups] = useState(() =>
    DEFAULT_GROUPS.map((group) => ({
      ...group,
      items: group.items.map((item) => ({ ...item })),
    }))
  );
  const [activeGroupId, setActiveGroupId] = useState(DEFAULT_GROUPS[0].id);
  const [removeWinner, setRemoveWinner] = useState(false);
  const [history, setHistory] = useState([]);
  const [theme, setTheme] = useState(() =>
    readJSON(KEYS.theme, "light") === "dark" ? "dark" : "light"
  );

  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultPending, setResultPending] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [configClosing, setConfigClosing] = useState(false);
  const [previewItems, setPreviewItems] = useState(null);
  const [liftedIndex, setLiftedIndex] = useState(null);
  const [logOpen, setLogOpen] = useState(false);

  const [mode, setMode] = useState("wheel");
  const [packCard, setPackCard] = useState(null);
  const [packRound, setPackRound] = useState(0);
  const [packFlipped, setPackFlipped] = useState(false);
  const [packMuted, setPackMuted] = useState(false);
  const [muteSignal, setMuteSignal] = useState(0);

  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? groups[0];
  const items = activeGroup?.items ?? [];

  const wheelRef = useRef(null);
  const itemsRef = useRef(items);
  const groupsRef = useRef(groups);
  const activeGroupIdRef = useRef(activeGroupId);
  const configClosingRef = useRef(false);
  const packFlippedRef = useRef(false);
  const readErrorNotified = useRef(false);
  const hydratedRef = useRef(false);
  const saveErrorNotified = useRef(false);
  const savedSnapshotRef = useRef(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  useEffect(() => {
    activeGroupIdRef.current = activeGroupId;
  }, [activeGroupId]);

  useEffect(() => {
    if (!readErrorNotified.current && hadStorageReadError()) {
      readErrorNotified.current = true;
      toast("主题偏好读取失败，已使用默认主题。请联系管理员。");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchState()
      .then((state) => {
        if (cancelled) return;

        const nextGroups =
          Array.isArray(state.groups) && state.groups.length > 0 ? state.groups : null;
        const nextHistory = normalizeHistory(state.history);
        const nextRemove = state.removeWinner === true;
        const nextActive = nextGroups
          ? nextGroups.some((group) => group.id === state.activeGroupId)
            ? state.activeGroupId
            : nextGroups[0].id
          : activeGroupIdRef.current;

        if (nextGroups) {
          setGroups(nextGroups);
          setActiveGroupId(nextActive);
        }
        setHistory(nextHistory);
        setRemoveWinner(nextRemove);

        // 记录刚加载的快照，避免加载完成后又把同样的数据写回数据库
        savedSnapshotRef.current = JSON.stringify({
          groups: nextGroups || groupsRef.current,
          activeGroupId: nextActive,
          history: nextHistory,
          removeWinner: nextRemove,
        });
        hydratedRef.current = true;
      })
      .catch((error) => {
        if (cancelled) return;
        toast(error.message || "数据加载失败，请联系管理员。");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#1d1a4a" : "#ffffff");

    if (!writeJSON(KEYS.theme, theme)) {
      toast("主题偏好保存失败，刷新后可能恢复默认。请联系管理员。");
    }
  }, [theme]);

  useEffect(() => {
    // 数据未从数据库加载完成前不保存，避免用默认值覆盖云端数据
    if (!hydratedRef.current) return;

    const payload = { groups, activeGroupId, history, removeWinner };
    const snapshot = JSON.stringify(payload);
    if (snapshot === savedSnapshotRef.current) return;

    const timer = window.setTimeout(() => {
      saveState(payload)
        .then(() => {
          savedSnapshotRef.current = snapshot;
        })
        .catch((error) => {
          if (saveErrorNotified.current) return;
          saveErrorNotified.current = true;
          toast(error.message || "保存失败，请联系管理员。");
          window.setTimeout(() => {
            saveErrorNotified.current = false;
          }, 8000);
        });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [groups, activeGroupId, history, removeWinner]);

  const handleSpin = useCallback(() => {
    if (configOpen || resultPending) return;
    if (itemsRef.current.length < 2) {
      toast("至少需要两个选项才能开转，请先在「管理选项」里添加。");
      return;
    }
    wheelRef.current?.spin();
  }, [configOpen, resultPending]);

  const startPackDraw = useCallback(
    (groupId = activeGroupIdRef.current, groupsSnapshot = groupsRef.current) => {
      const group =
        groupsSnapshot.find((entry) => entry.id === groupId) ?? groupsSnapshot[0];
      const list = group?.items ?? [];

      if (!list.length) {
        toast("当前分组还没有选项，请先在「管理选项」里添加。");
        return false;
      }

      const index = pickWeighted(list);
      setPackCard(buildPackCard(list[index], index, list, group.name));
      setPackRound((value) => value + 1);
      packFlippedRef.current = false;
      setPackFlipped(false);
      return true;
    },
    []
  );

  const handleModeChange = useCallback(
    (next) => {
      if (next === mode) return;

      if (next === "pack") {
        if (spinning) {
          toast("转盘正在转，等它停稳再开卡包。");
          return;
        }
        if (configOpen) {
          configClosingRef.current = false;
          setConfigClosing(false);
          setConfigOpen(false);
          setPreviewItems(null);
          setLiftedIndex(null);
        }
        if (!startPackDraw()) return;
        setMode("pack");
        return;
      }

      setMode("wheel");
    },
    [configOpen, mode, spinning, startPackDraw]
  );

  const handlePackFlip = useCallback(
    (card) => {
      if (packFlippedRef.current) return;
      packFlippedRef.current = true;
      setPackFlipped(true);

      setHistory((prev) =>
        [{ name: card.name, at: Date.now() }, ...prev].slice(0, MAX_HISTORY)
      );

      if (!removeWinner) return;

      const groupId = activeGroupIdRef.current;
      const group = groupsRef.current.find((entry) => entry.id === groupId);
      const index = Number(card.sourceIndex);

      if (!group || group.items.length <= 1) return;
      if (!Number.isInteger(index) || index < 0 || index >= group.items.length) return;

      setGroups((prev) =>
        prev.map((entry) =>
          entry.id === groupId
            ? { ...entry, items: entry.items.filter((_, i) => i !== index) }
            : entry
        )
      );
    },
    [removeWinner]
  );

  const togglePackMute = useCallback(() => {
    setMuteSignal((value) => value + 1);
  }, []);

  const handleFinish = useCallback(
    (winner) => {
      setSpinning(false);
      setResult(winner);
      // 先让冲击特效演一下，再弹出结果卡
      setResultPending(true);
      window.setTimeout(() => {
        setResultOpen(true);
        setResultPending(false);
      }, 520);

      setHistory((prev) =>
        [{ name: winner.name, at: Date.now() }, ...prev].slice(0, MAX_HISTORY)
      );

      if (removeWinner) {
        const groupId = activeGroupIdRef.current;
        const group = groupsRef.current.find((entry) => entry.id === groupId);
        if (group && group.items.length > 1) {
          setGroups((prev) =>
            prev.map((entry) => {
              if (entry.id !== groupId) return entry;
              const next = entry.items.filter((item) => item !== winner);
              return next.length === entry.items.length ? entry : { ...entry, items: next };
            })
          );
        }
      }
    },
    [removeWinner]
  );

  const handleAgain = useCallback(() => {
    setResultOpen(false);
    window.setTimeout(() => {
      if (itemsRef.current.length < 2) {
        toast("至少需要两个选项才能开转，请先在「管理选项」里添加。");
        return;
      }
      wheelRef.current?.spin();
    }, 200);
  }, []);

  // 先播收回动画，再从 DOM 移除面板
  const beginConfigClose = useCallback(() => {
    if (configClosingRef.current) return;
    configClosingRef.current = true;
    setConfigClosing(true);
    playPanelFx(false);

    window.setTimeout(() => {
      configClosingRef.current = false;
      setConfigClosing(false);
      setConfigOpen(false);
      setPreviewItems(null);
      setLiftedIndex(null);
    }, 280);
  }, []);

  const handleConfigSave = useCallback(
    ({ groups: nextGroups, activeGroupId: nextActive, removeWinner: nextRemove }) => {
      setGroups(nextGroups);
      setActiveGroupId(nextActive);
      setRemoveWinner(nextRemove);
      setPreviewItems(null);
      setLiftedIndex(null);
      if (mode === "pack") startPackDraw(nextActive, nextGroups);
      beginConfigClose();
      toast("配置已保存，开转吧！");
    },
    [beginConfigClose, mode, startPackDraw]
  );

  const handleConfigOpenChange = useCallback(
    (next) => {
      if (next) {
        if (configClosingRef.current) return;
        setConfigOpen(true);
        playPanelFx(true);
        return;
      }
      beginConfigClose();
    },
    [beginConfigClose]
  );

  // 管理面板里的草稿直接喂给转盘，做到边调整边看
  const handleConfigPreview = useCallback((draft) => {
    const visible = draft.map((row) => ({
      name: row.name.trim() || "新选项",
      weight: row.weight,
    }));
    setPreviewItems(visible.length >= 2 ? visible : null);
  }, []);

  // 正在编辑的选项在转盘上浮起
  const handleConfigLift = useCallback((index) => {
    setLiftedIndex(index);
  }, []);

  const handleGroupSelect = useCallback((id, el) => {
    setActiveGroupId(id);
    setLiftedIndex(null);

    const fx = getFx();
    if (fx && el) {
      const point = fx.at(el);
      fx.ticks(point.x, point.y - point.h / 2 - 9, {
        n: 3,
        r: 4,
        len: 12,
        dir: -Math.PI / 2,
        fan: 0.5,
        life: 0.4,
      });
      fx.sfx("kachi", point.x, point.y - 38, { size: 56, life: 0.55 });
    }

    // 开卡包页切换分组时，直接用新分组重新发一张
    if (mode === "pack") startPackDraw(id);
  }, [mode, startPackDraw]);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    toast("转动记录已清空");
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (mode === "pack") return;
      if (event.code !== "Space" || event.repeat) return;

      const target = event.target;
      const active = document.activeElement;
      const activeShadow = active?.shadowRoot?.activeElement;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable ||
          target.tagName === "SAKUGA-INPUT" ||
          active?.tagName === "SAKUGA-INPUT" ||
          activeShadow?.tagName === "INPUT" ||
          activeShadow?.tagName === "TEXTAREA");
      // 焦点在按钮/开关上时，让控件自己处理空格键
      const onControl =
        target instanceof HTMLElement &&
        Boolean(
          target.closest("button, a, [role='button'], [role='switch'], sakuga-button, sakuga-toggle")
        );

      if (typing || onControl || configOpen || logOpen || resultOpen || resultPending) return;
      event.preventDefault();
      handleSpin();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [configOpen, logOpen, mode, resultOpen, resultPending, handleSpin]);

  const wheelItems = previewItems ?? items;

  let hint = "点击转盘或中间的开转、拖动甩一下，或者按空格键";
  if (items.length < 2) {
    hint = `「${activeGroup?.name ?? "当前分组"}」至少需要两个选项，点右上角「管理选项」添加`;
  }
  if (spinning) hint = "转盘正在为你挑选今晚的味道…";
  if (configOpen) hint = "正在编辑选项，改动会实时预览在转盘上；保存后即可开转";

  return (
    <div
      className={`relative flex min-h-dvh flex-col overflow-x-hidden ${
        configOpen ? "lg:pr-[390px]" : ""
      }`}
    >
      <main className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pb-8 pt-8 sm:pt-11">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="sk-eyebrow mb-2 text-[11px] font-extrabold uppercase tracking-[0.38em] text-acc-ink">
              Dinner Roulette
            </p>
            <h1 className="sk-display sk-title text-4xl text-ink sm:text-5xl">
              {"今晚吃什么".split("").map((char, index) => (
                <span
                  key={`${char}-${index}`}
                  className="sk-title-char"
                  style={{ "--i": String(index) }}
                >
                  <span>{char}</span>
                </span>
              ))}
            </h1>
            <svg
              className="sk-title-scribble"
              viewBox="0 0 220 18"
              aria-hidden="true"
            >
              <path className="sk-scribble-ink" d="M4 11C52 4 121 15 216 6" />
              <path className="sk-scribble-acc" d="M8 15C72 9 148 18 212 10" />
            </svg>
            <p className="sk-subtitle mt-2 text-sm text-muted">选择困难？交给转盘。</p>
          </div>

          <div className="ml-auto flex items-center gap-2.5">
            {mode === "pack" ? (
              <button
                type="button"
                className="sk-icon-btn"
                aria-label={packMuted ? "打开音效" : "关闭音效"}
                title={packMuted ? "打开音效" : "关闭音效"}
                onClick={togglePackMute}
              >
                {packMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
            ) : null}
            <button
              type="button"
              className="sk-icon-btn"
              aria-label={theme === "dark" ? "切换到浅色" : "切换到深色"}
              title={theme === "dark" ? "切换到浅色" : "切换到深色"}
              onClick={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <button
              type="button"
              className="sk-icon-btn"
              aria-label="转动记录"
              disabled={spinning}
              onClick={() => setLogOpen(true)}
            >
              <History className="size-4" />
            </button>
            <sakuga-button
              variant="secondary"
              disabled={spinning || undefined}
              aria-expanded={configOpen}
              aria-controls="config-panel"
              onClick={() => handleConfigOpenChange(!configOpen)}
            >
              管理选项
            </sakuga-button>
          </div>
        </header>

        <div className="mt-5 flex justify-center">
          <ModeTabs mode={mode} onChange={handleModeChange} disabled={spinning || configOpen} />
        </div>

        {groups.length > 1 ? (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {groups.map((group, index) => (
              <button
                key={group.id}
                type="button"
                disabled={spinning || configOpen}
                aria-pressed={group.id === activeGroupId}
                onClick={(event) => handleGroupSelect(group.id, event.currentTarget)}
                className="sk-chip sk-chip-in"
                style={{ animationDelay: `${Math.min(index, 6) * 30}ms` }}
              >
                {group.name}
              </button>
            ))}
          </div>
        ) : null}

        <section className="relative flex flex-1 flex-col items-center justify-center py-7">
          {mode === "wheel" ? (
            <>
              <div className="w-[min(88vw,600px)] max-w-full">
                <Wheel
                  ref={wheelRef}
                  items={wheelItems}
                  theme={theme}
                  locked={configOpen || resultPending}
                  liftedIndex={previewItems ? liftedIndex : null}
                  onFinish={handleFinish}
                  onSpinStateChange={setSpinning}
                />
              </div>
              <p className="mt-5 min-h-5 text-center text-xs font-bold tracking-[0.04em] text-muted">
                {hint}
              </p>
            </>
          ) : (
            <div className="relative h-[clamp(420px,62dvh,600px)] w-full max-w-[560px] overflow-hidden">
              <PackStage
                card={packCard}
                round={packRound}
                theme={theme}
                mutedSignal={muteSignal}
                onFlip={handlePackFlip}
                onMuted={setPackMuted}
              />

              {packFlipped ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center px-3">
                  <div className="pointer-events-auto">
                    <sakuga-button onClick={() => startPackDraw()}>再来一包</sakuga-button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>

        {history.length > 0 ? (
          <section className="border-t-[3px] border-ink pt-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-[0.2em] text-muted">
                最近转中
              </span>
              <button
                type="button"
                className="-my-3.5 py-3.5 text-xs font-bold text-muted underline-offset-4 transition hover:text-ink hover:underline"
                onClick={() => setLogOpen(true)}
              >
                全部记录 ›
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {history.slice(0, HISTORY_PREVIEW).map((entry, index) => (
                <span
                  key={`${entry.at ?? "old"}-${index}`}
                  className={
                    index === 0
                      ? "rounded-full border-[2.5px] border-ink bg-acc px-3 py-1 text-xs font-extrabold text-ink"
                      : "rounded-full border-[2.5px] border-ink bg-panel px-3 py-1 text-xs font-bold text-muted"
                  }
                >
                  {entry.name}
                </span>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <ConfigPanel
        open={configOpen}
        onOpenChange={handleConfigOpenChange}
        groups={groups}
        activeGroupId={activeGroupId}
        removeWinner={removeWinner}
        onSave={handleConfigSave}
        onPreview={handleConfigPreview}
        onLift={handleConfigLift}
        closing={configClosing}
        theme={theme}
      />
      <HistoryDialog
        open={logOpen}
        onOpenChange={setLogOpen}
        history={history}
        onClear={handleClearHistory}
      />
      <ResultDialog
        open={resultOpen}
        onOpenChange={setResultOpen}
        result={result}
        onAgain={handleAgain}
      />

      <SakugaToast
        style={{
          position: "fixed",
          left: "50%",
          bottom: "24px",
          transform: "translateX(-50%)",
          zIndex: 120,
        }}
      />
    </div>
  );
}