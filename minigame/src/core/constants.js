// @ts-check
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */

export const GAME_TITLE = '推倒一幅画';
export const GAME_VERSION = '1.1.0';
export const SAVE_VERSION = 1;
export const SAVE_KEY_MAIN = 'tdyfh_save_v1_main';
export const SAVE_KEY_BAK = 'tdyfh_save_v1_bak';

/** Ordered level pack JSON files loaded sequentially at boot. */
export const LEVEL_PACK_FILES = [
  'levels/levels_001_020.json',
  'levels/levels_021_050.json'
];

/** Paintings per graduation collage milestone poster (docs/02 §7.2: every 20 levels). */
export const COLLAGE_MILESTONE_STEP = 20;

/** @type {readonly Dir[]} */
export const DIRS = ['^', '>', 'v', '<'];

/** @type {Record<Dir, readonly [number, number]>} */
export const DV = {
  '^': [-1, 0],
  '>': [0, 1],
  'v': [1, 0],
  '<': [0, -1]
};

/** @type {Record<Dir, number>} */
export const DIR_RAD = {
  '>': 0,
  'v': Math.PI / 2,
  '<': Math.PI,
  '^': -Math.PI / 2
};

/** 24-color Master Art Palette (original 11 uppercase codes + rich shade/highlight pairs) */
/** @type {Record<string, string>} */
export const ART_PALETTE = {
  // Original 11 core colors (preserved 1:1)
  R: '#ef5a5f', // 鲜红 / 高光红
  O: '#f59d45', // 暖橙
  Y: '#ffd23f', // 明黄
  G: '#5bbf6e', // 翠绿
  S: '#4ea3f5', // 天蓝
  P: '#ff8fb0', // 樱花粉
  C: '#f6dfb3', // 奶油米
  T: '#e8c48a', // 浅麦色
  B: '#9a6440', // 暖木棕
  K: '#3d3530', // 深炭黑
  W: '#ffffff', // 纯白高光
  // Expanded shading, highlight & accent tones (Scheme C)
  c: '#e03444', // 莓果正红
  r: '#b82234', // 深莓暗红
  d: '#8a1627', // 深酒红阴影
  h: '#ffccd4', // 柔粉高光
  p: '#dc5b87', // 深玫粉
  o: '#d67422', // 深焦橙
  y: '#e6a322', // 金琥珀
  l: '#8fe36a', // 嫩叶亮绿
  g: '#318a49', // 深叶绿
  s: '#2b6ec7', // 深海蓝
  b: '#693e22', // 深咖棕
  V: '#9b6be8', // 薰衣草紫
  N: '#8c96a8'  // 银灰
};

/** Gameplay feel & rhythm constants (docs/01 §6.4 & docs/02 §7.1) */
export const SWIPE_THRESHOLD_PX = 12;
export const MAX_HINTS_PER_LEVEL = 3;
export const AD_BONUS_HINTS = 2;
export const MAX_EXTRA_HINTS_PER_LEVEL = 2;
export const MAX_EXTRA_PUSH_PER_LEVEL = 2;
export const AD_PROTECT_MAX_LEVEL = 3;
export const SKIN_TRIAL_LEVELS = 3;
export const CELL_GAP_PX = 3;
export const MIN_CELL_PX = 24;
export const MAX_CELL_PX = 58;
export const FALL_DOMINO_MS = 150;
export const FALL_TILE_MS = 230;
export const CASCADE_TAIL_MS = 380;
export const VIBRATE_THROTTLE_MS = 45;
export const SAME_LAYER_MAX_VOICES = 2;

/**
 * Cascade layer interval in milliseconds (docs/01 §6.1).
 * @param {number} layer
 * @returns {number}
 */
export function stepDelayMs(layer) {
  return Math.max(42, 130 * Math.pow(0.9, layer));
}

/**
 * Feature flags (docs/05 §2.3): adEnabled defaults to false pre-traffic-master
 * so review builds run with zero dead buttons or ad errors.
 */
export const FeatureFlags = {
  adEnabled: false,
  isPremiumDesktop: false,
  showBanner: false
};

/**
 * 4 v1.0.0 skins & sound packs (default + 5/12/18 gold-frame unlockables, docs/02 §7.2).
 * @type {readonly SkinDef[]}
 */
export const SKINS = [
  {
    id: 'warm_wood',
    name: '暖木绿呢',
    soundName: '清脆木牌',
    unlockGoldFrames: 0,
    bgTop: '#fff9f0',
    bgBottom: '#f3e6d0',
    frameOuter: '#b58456',
    frameShadow: '#8e623a',
    feltBg: '#8fc7a5',
    feltDot: 'rgba(255,255,255,0.14)',
    normalTop: '#faf4e8',
    normalBot: '#efe4ce',
    normalEdge: '#cab694',
    pipColor: '#c4af8c',
    turnTop: '#def0ff',
    turnBot: '#c4e3fc',
    turnEdge: '#7eaed6',
    turnIcon: '#1a5fa3',
    splitTop: '#ffe3ad',
    splitBot: '#f8c878',
    splitEdge: '#d08838',
    splitIcon: '#9e4704',
    soundStyle: 'wood'
  },
  {
    id: 'oak_marimba',
    name: '原木马林巴',
    soundName: '温润木琴',
    unlockGoldFrames: 5,
    bgTop: '#fdf5e6',
    bgBottom: '#ecd9bc',
    frameOuter: '#8d5b34',
    frameShadow: '#643c1f',
    feltBg: '#c9a67a',
    feltDot: 'rgba(255,248,230,0.16)',
    normalTop: '#fcf4e6',
    normalBot: '#ebd5b3',
    normalEdge: '#be9a68',
    pipColor: '#b38d5b',
    turnTop: '#dff1ff',
    turnBot: '#c2e2fa',
    turnEdge: '#7aa7cc',
    turnIcon: '#1b60a3',
    splitTop: '#ffe1ad',
    splitBot: '#f7c171',
    splitEdge: '#c98033',
    splitIcon: '#9a4303',
    soundStyle: 'marimba'
  },
  {
    id: 'crystal_box',
    name: '八音盒水晶',
    soundName: '清澈八音盒',
    unlockGoldFrames: 12,
    bgTop: '#f2f8ff',
    bgBottom: '#dfecfa',
    frameOuter: '#6b8eb8',
    frameShadow: '#496a91',
    feltBg: '#9dc0e6',
    feltDot: 'rgba(255,255,255,0.2)',
    normalTop: '#f9fcff',
    normalBot: '#e5effa',
    normalEdge: '#a9c1de',
    pipColor: '#9db6d4',
    turnTop: '#d9efff',
    turnBot: '#b6dcfa',
    turnEdge: '#6ca4d6',
    turnIcon: '#145aa8',
    splitTop: '#ffe6ef',
    splitBot: '#f9c8da',
    splitEdge: '#d482a0',
    splitIcon: '#a82d5b',
    soundStyle: 'musicbox'
  },
  {
    id: 'bamboo_chime',
    name: '竹筒风铃',
    soundName: '空灵竹韵',
    unlockGoldFrames: 18,
    bgTop: '#f5faee',
    bgBottom: '#e1ecd5',
    frameOuter: '#6e8c54',
    frameShadow: '#4c6638',
    feltBg: '#a6c98e',
    feltDot: 'rgba(255,255,255,0.16)',
    normalTop: '#f8fcf1',
    normalBot: '#e5efd5',
    normalEdge: '#acc08e',
    pipColor: '#9fb580',
    turnTop: '#dcf5ff',
    turnBot: '#bde7f7',
    turnEdge: '#72b0c7',
    turnIcon: '#166a88',
    splitTop: '#ffebb3',
    splitBot: '#f9d478',
    splitEdge: '#cca044',
    splitIcon: '#995705',
    soundStyle: 'bamboo'
  }
];

/**
 * Look up a skin definition by id, falling back to default warm_wood.
 * @param {string} id
 * @returns {SkinDef}
 */
export function getSkinById(id) {
  return SKINS.find(s => s.id === id) || SKINS[0];
}
