// 宿主页面 <-> 开卡包引擎的桥接层
const RANK = { common: 1, rare: 2, holo: 3, ultra: 4, secret: 5 };

function send(type, payload = {}) {
  try {
    window.parent.postMessage({ source: "prism-pack", type, ...payload }, "*");
  } catch {
    /* 独立打开时忽略 */
  }
}

function toRoll(card) {
  const rank = RANK[card?.rarity] || 1;
  return {
    entries: [{ def: card, foilVariant: null }],
    isGodPack: rank >= 5,
    maxRank: rank,
    topRarity: card?.rarity || "common",
  };
}

window.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || msg.source !== "dinner-wheel") return;

  if (msg.type === "deal" && msg.card) {
    window.__PACK_GLYPH__ = msg.card.glyph;
    window.__PACK_ROLL__ = toRoll(msg.card);
    window.__prism?.next();
    return;
  }

  if (msg.type === "theme") {
    window.__prism?.setTheme(Boolean(msg.dark));
    return;
  }

  if (msg.type === "mute") {
    window.__prism?.toggleMute();
  }
});

// 监听器挂好之后再通知宿主，避免错过第一条发牌消息
send("ready", { muted: Boolean(window.__prism?.getMuted?.()) });