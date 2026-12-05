/**
 * 开卡包的品牌文案、卡包配色与稀有度配置。
 * 卡面数据由宿主页面通过 postMessage 传入，这里只保留一份占位卡池。
 */

export const PACK_BRAND = {
  logo: '开饭',
  seriesCode: 'DINNER · S01',
  tearHint: '◀ 撕开封条 ⟶',
  footerLeft: '今晚吃什么 // 转盘',
  footerRight: '1 CARD INSIDE',
  microSpec: 'SAKUGA EDITION · 全息典藏',
  backHeadline: '今晚吃什么\n一包一张',
  backSpec: 'DINNER WHEEL · PACK 01',
};

export const PACK_THEMES = [
  { name: 'LAVENDER', code: 'LAV-01', color: '#8f8df7', highlight: '#c9c4ff', shadow: '#2b2560' },
  { name: 'ROSE', code: 'RSE-02', color: '#ff5fa8', highlight: '#ffc0de', shadow: '#5c1030' },
  { name: 'VIOLET', code: 'VLT-03', color: '#b8b3ff', highlight: '#e9e7ff', shadow: '#3b3578' },
  { name: 'MINT', code: 'MNT-04', color: '#7ad7c4', highlight: '#c6f4ea', shadow: '#1d4a42' },
  { name: 'INK', code: 'INK-05', color: '#1d1a4a', highlight: '#8f8df7', shadow: '#090720' },
  { name: 'GOLD', code: 'GLD-06', color: '#ffd166', highlight: '#fff0bb', shadow: '#5a3d00' },
];

export const RARITY_META = {
  common: { rank: 1, aura: 'rgba(180, 195, 220, 0)', shockColor: '#b8b3ff', autoFlip: false },
  rare: { rank: 2, aura: '#8f8df7', shockColor: '#b8b3ff', autoFlip: false },
  holo: { rank: 3, aura: '#7ad7c4', shockColor: '#b8f0e4', autoFlip: false },
  ultra: { rank: 4, aura: '#ffd166', shockColor: '#ffe9a8', autoFlip: false },
  secret: { rank: 5, aura: '#ff5fa8', shockColor: '#ff9fce', autoFlip: false },
};

// 宿主第一次传来卡牌前显示的占位卡
export const CARD_POOL = [
  {
    id: 'placeholder',
    name: '准备中',
    tag: 'DINNER',
    trait: '正在装填今晚的选项',
    serial: '00/00',
    rarity: 'common',
    rarityMark: '◆',
    rarityLabel: 'COMMON',
    frameBg: 'linear-gradient(155deg, #f4f3fc 0%, #dcdaf0 48%, #b8b3ff 100%)',
    plaqueBg: 'linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(244, 243, 252, 0.98))',
    edgeColor: '#1d1a4a',
    textColor: '#1d1a4a',
    windowBg:
      'radial-gradient(80% 60% at 50% 26%, rgba(255, 255, 255, 0.95) 0%, rgba(143, 141, 247, 0.35) 48%, transparent 78%), ' +
      'linear-gradient(170deg, #f4f3fc 0%, #c9c4ff 58%, #8f8df7 100%)',
    glyph: '🍽️',
  },
];