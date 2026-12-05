// 把分组选项转成开卡包引擎需要的卡面数据

const TIERS = [
  { key: "common", label: "COMMON", mark: "◆" },
  { key: "rare", label: "RARE", mark: "◆◆" },
  { key: "holo", label: "HOLO RARE", mark: "◆◆◆" },
  { key: "ultra", label: "ULTRA RARE", mark: "★★★" },
  { key: "secret", label: "SECRET RARE", mark: "✦✦✦" },
];

// Sakuga 配色：每个稀有度一套卡框、铭牌与画窗
const PALETTES = {
  common: {
    frameBg: "linear-gradient(155deg, #f4f3fc 0%, #dcdaf0 46%, #b8b3ff 100%)",
    plaqueBg: "linear-gradient(180deg, rgba(255,255,255,0.97), rgba(244,243,252,0.98))",
    edgeColor: "#1d1a4a",
    textColor: "#1d1a4a",
    windowBg:
      "radial-gradient(80% 60% at 50% 26%, #ffffff 0%, rgba(184,179,255,0.5) 46%, transparent 78%), " +
      "linear-gradient(170deg, #f4f3fc 0%, #c9c4ff 58%, #8f8df7 100%)",
  },
  rare: {
    frameBg: "linear-gradient(155deg, #ffe3f0 0%, #ffb7d5 46%, #ff5fa8 100%)",
    plaqueBg: "linear-gradient(180deg, rgba(255,252,254,0.97), rgba(255,235,244,0.98))",
    edgeColor: "#1d1a4a",
    textColor: "#3a0a24",
    windowBg:
      "radial-gradient(80% 58% at 50% 24%, #ffffff 0%, rgba(255,95,168,0.4) 48%, transparent 78%), " +
      "linear-gradient(170deg, #ffd6e8 0%, #ff9fce 56%, #ff5fa8 100%)",
  },
  holo: {
    frameBg:
      "linear-gradient(135deg, #e2dfff 0%, #b8f0e4 30%, #ffffff 50%, #ffc9e2 72%, #c9c4ff 100%)",
    plaqueBg: "linear-gradient(180deg, rgba(252,251,255,0.97), rgba(236,244,255,0.98))",
    edgeColor: "#1d1a4a",
    textColor: "#141232",
    windowBg:
      "radial-gradient(70% 58% at 50% 44%, #ffffff 0%, rgba(122,215,196,0.5) 40%, rgba(143,141,247,0.45) 70%, transparent 92%), " +
      "linear-gradient(135deg, #8f8df7 0%, #7ad7c4 48%, #ffc0de 100%)",
  },
  ultra: {
    frameBg:
      "linear-gradient(135deg, #fff6d9 0%, #ffd166 30%, #fff7d6 52%, #e6b33f 74%, #ffe9a8 100%)",
    plaqueBg: "linear-gradient(180deg, rgba(255,251,238,0.97), rgba(250,238,205,0.98))",
    edgeColor: "#5a3d00",
    textColor: "#3a2600",
    windowBg:
      "radial-gradient(66% 56% at 50% 46%, #fffbe6 0%, rgba(255,209,102,0.7) 42%, rgba(255,95,168,0.35) 74%, transparent 95%), " +
      "linear-gradient(165deg, #ffd166 0%, #ff9f43 50%, #5a3d00 100%)",
  },
  secret: {
    frameBg:
      "linear-gradient(135deg, #2a2450 0%, #4b4390 28%, #1d1a4a 52%, #5c1030 76%, #141232 100%)",
    plaqueBg: "linear-gradient(180deg, rgba(37,32,82,0.96), rgba(20,18,50,0.97))",
    edgeColor: "#ffd166",
    textColor: "#fff5d6",
    windowBg:
      "radial-gradient(68% 56% at 50% 46%, rgba(255,214,118,0.55) 0%, rgba(255,95,168,0.5) 46%, rgba(143,141,247,0.35) 74%, transparent 92%), " +
      "linear-gradient(165deg, #141232 0%, #2a2450 52%, #090720 100%)",
  },
};

const GLYPHS = [
  ["火锅", "🍲"],
  ["烧烤", "🍖"],
  ["烤肉", "🍖"],
  ["串", "🍢"],
  ["日料", "🍣"],
  ["寿司", "🍣"],
  ["刺身", "🍣"],
  ["拉面", "🍜"],
  ["面", "🍜"],
  ["米线", "🍜"],
  ["粉", "🍜"],
  ["麻辣烫", "🌶️"],
  ["川菜", "🌶️"],
  ["湘菜", "🌶️"],
  ["炸鸡", "🍗"],
  ["汉堡", "🍔"],
  ["披萨", "🍕"],
  ["薯条", "🍟"],
  ["快餐", "🍔"],
  ["煲仔饭", "🍚"],
  ["炒饭", "🍚"],
  ["饭", "🍚"],
  ["饺子", "🥟"],
  ["包子", "🥟"],
  ["粥", "🥣"],
  ["汤", "🍲"],
  ["沙拉", "🥗"],
  ["轻食", "🥗"],
  ["素", "🥬"],
  ["海鲜", "🦞"],
  ["牛排", "🥩"],
  ["早餐", "🥐"],
  ["甜品", "🍰"],
  ["奶茶", "🧋"],
  ["咖啡", "☕"],
  ["茶", "🍵"],
  ["酒", "🍺"],
  ["便利店", "🏪"],
  ["食堂", "🍛"],
];

export function pickGlyph(name = "") {
  for (const [keyword, glyph] of GLYPHS) {
    if (name.includes(keyword)) return glyph;
  }
  return "🍽️";
}

// 权重越高越常见：组内权重的相对排名决定稀有度，全部相同则都是普通卡
export function tierForWeight(weight, items) {
  const weights = [...new Set(items.map((item) => item.weight))].sort((a, b) => b - a);
  const rank = Math.max(0, weights.indexOf(weight));
  const index = Math.min(TIERS.length - 1, Math.floor((rank / weights.length) * TIERS.length));
  return TIERS[index];
}

export function buildPackCard(item, index, items, groupName) {
  const tier = tierForWeight(item.weight, items);
  const palette = PALETTES[tier.key];
  const total = String(items.length).padStart(2, "0");

  return {
    id: `dinner-${index}-${item.name}`,
    name: item.name,
    tag: groupName || "默认分组",
    trait: item.flavor || item.detail || "今晚就决定是你了",
    serial: `${String(index + 1).padStart(2, "0")}/${total}`,
    rarity: tier.key,
    rarityMark: tier.mark,
    rarityLabel: tier.label,
    ...palette,
    glyph: pickGlyph(item.name),
    sourceIndex: index,
  };
}