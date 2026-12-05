import { useCallback, useEffect, useRef, useState } from "react";

const SRC = `${import.meta.env.BASE_URL}pack/index.html`;
const READY_TIMEOUT = 8000;

export default function PackStage({
  card,
  round,
  theme,
  mutedSignal = 0,
  onFlip,
  onMuted,
}) {
  const frameRef = useRef(null);
  const timerRef = useRef(0);
  const dealtRef = useRef(-1);
  const readyRef = useRef(false);
  const latest = useRef({ card, round, theme, onFlip, onMuted });
  latest.current = { card, round, theme, onFlip, onMuted };

  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);

  const post = useCallback((message) => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    win.postMessage({ source: "dinner-wheel", ...message }, "*");
  }, []);

  const deal = useCallback(
    (nextCard, nextRound) => {
      if (!nextCard) return;
      dealtRef.current = nextRound;
      post({ type: "deal", card: nextCard });
    },
    [post]
  );

  useEffect(() => {
    function handleMessage(event) {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow) return;

      const msg = event.data;
      if (!msg || msg.source !== "prism-pack") return;

      if (msg.type === "ready") {
        readyRef.current = true;
        window.clearTimeout(timerRef.current);
        setFailed(false);
        post({ type: "theme", dark: latest.current.theme === "dark" });
        deal(latest.current.card, latest.current.round);
        latest.current.onMuted?.(Boolean(msg.muted));
        return;
      }

      if (msg.type === "flip") {
        latest.current.onFlip?.(msg);
        return;
      }

      if (msg.type === "mute") {
        latest.current.onMuted?.(Boolean(msg.muted));
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [deal, post]);

  // 新的一包：等引擎就绪后再发牌
  useEffect(() => {
    if (!readyRef.current || round === dealtRef.current) return;
    deal(card, round);
  }, [card, round, deal]);

  // 跟随页面深浅色
  useEffect(() => {
    if (!readyRef.current) return;
    post({ type: "theme", dark: theme === "dark" });
  }, [theme, post]);

  // 音效开关
  useEffect(() => {
    if (!readyRef.current || mutedSignal === 0) return;
    post({ type: "mute" });
  }, [mutedSignal, post]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleLoad = () => {
    // ready 可能在 load 之前就到了（模块脚本先执行），此时不能再重置计时
    if (readyRef.current) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (!readyRef.current) setFailed(true);
    }, READY_TIMEOUT);
  };

  const retry = () => {
    window.clearTimeout(timerRef.current);
    readyRef.current = false;
    dealtRef.current = -1;
    setFailed(false);
    setNonce((value) => value + 1);
  };

  if (failed) {
    return (
      <div className="grid size-full place-items-center p-6">
        <div className="sk-card max-w-sm p-6 text-center">
          <p className="text-sm font-bold leading-relaxed text-ink">
            开卡包组件加载失败，请点重新加载；如果仍然失败，请联系管理员。
          </p>
          <button type="button" className="sk-chip mt-4" onClick={retry}>
            重新加载
          </button>
        </div>
      </div>
    );
  }

  return (
    <iframe
      key={nonce}
      ref={frameRef}
      src={SRC}
      title="开卡包"
      allow="autoplay"
      onLoad={handleLoad}
      className="block size-full border-0"
    />
  );
}