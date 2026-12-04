// @ts-check
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */

export const GAME_TITLE = '推出一幅画';
export const GAME_VERSION = '1.0.0';
export const SAVE_VERSION = 1;
export const SAVE_KEY_MAIN = 'tdyfh_save_v1_main';
export const SAVE_KEY_BAK = 'tdyfh_save_v1_bak';

/** Ordered level pack JSON files loaded sequentially at boot. */
export const LEVEL_PACK_FILES = [
  'levels/levels_001_020.json',
  'levels/levels_021_050.json',
  'levels/levels_051_100.json'
];

/** Independent WeChat Mini-Game subpackage holding the 186.7s BGM MP3 (~1.09 MB outside 4 MB main package). */
export const BGM_SUBPACKAGE_NAME = 'audio_bgm';
export const BGM_ASSET_PATH = 'subpackages/audio_bgm/bgm_sunny_atelier.mp3';

/** Paintings per graduation collage milestone poster (docs/02 §7.2: every 20 levels). */
export const COLLAGE_MILESTONE_STEP = 20;

/**
 * WeChat CloudBase environment ID.
 * Leave empty `''` to automatically use the Mini-Game's default CloudBase environment;
 * if you have multiple CloudBase environments, fill in your `cloud1-xxxx` ID here.
 */
export const CLOUD_ENV_ID = '';
export const CLOUD_FUNCTION_NAME = 'gameApi';

/**
 * Redeem codes are verified ONLY by the CloudBase `gameApi` function against the `redeem_codes`
 * collection. Never hard-code any redeem code into the client package or the repository.
 */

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

/** 34-color Master Art Palette (original 11 uppercase codes + rich storybook shade/highlight ramps) */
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
  N: '#8c96a8', // 银灰
  // Extended storybook highlight / shadow / contour ramps (v1.0.0 Scheme C HD art)
  z: '#fff099', // 晨光浅黄
  a: '#8fd4ff', // 冰川浅蓝
  e: '#1f4e94', // 深靛海蓝
  v: '#c8a6ff', // 浅丁香紫
  u: '#6d42b8', // 深紫罗兰
  m: '#47237a', // 暗浆果紫
  n: '#bcc5d4', // 浅云银灰
  k: '#5c6373', // 深石板灰
  f: '#fff4de', // 暖纸奶白
  t: '#c69760'  // 深麦褐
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
export const MAX_GRID_DIM = 16;
export const MIN_CELL_PX = 18;
export const MAX_CELL_PX = 58;
export const FALL_DOMINO_MS = 150;
export const FALL_TILE_MS = 230;
export const CASCADE_TAIL_MS = 380;
export const VIBRATE_THROTTLE_MS = 45;
export const SAME_LAYER_MAX_VOICES = 2;

/**
 * Adaptive cascade layer interval in milliseconds.
 * Keeps classic chunky rhythm on compact boards while pacing 14x14-16x16 (100-244 tile) waves briskly (~2.3s).
 * @param {number} layer
 * @param {number} [maxLayer=0]
 * @returns {number}
 */
export function stepDelayMs(layer, maxLayer = 0) {
  if (maxLayer > 85) {
    return Math.max(19, 44 * Math.pow(0.92, layer));
  }
  if (maxLayer > 45) {
    return Math.max(24, 62 * Math.pow(0.91, layer));
  }
  if (maxLayer > 24) {
    return Math.max(32, 92 * Math.pow(0.9, layer));
  }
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
 * 4 skins & sound packs:
 * - Default: 暖木绿呢 (unlocked)
 * - 星海小鲸鱼: free gift (claim directly)
 * - 粉樱猫猫屋: 3-day check-in
 * - 翠竹熊猫院: clear level 30 (`level_clear`, no sharing/inviting required)
 * @type {readonly SkinDef[]}
 */
export const SKINS = [
  {
    id: 'warm_wood',
    name: '暖木绿呢',
    soundName: '清脆木牌',
    unlockType: 'default',
    unlockTarget: 0,
    unlockDesc: '默认已拥有',
    bgTop: '#fff9f0',
    bgBottom: '#f3e6d0',
    frameOuter: '#96593e',
    frameShadow: '#5e2e1e',
    feltBg: '#a6b788',
    feltBgBot: '#8ea370',
    feltDot: 'rgba(255,255,255,0.14)',
    slotFill: 'rgba(36, 56, 26, 0.10)',
    slotMotif: 'dot',
    frameSprite: 'frame_board_wood',
    awningSprite: 'skin_awning_warm_wood',
    normalTop: '#faf4e8',
    normalBot: '#efe4ce',
    normalEdge: '#cab694',
    pipColor: '#b58a62',
    turnTop: '#def0ff',
    turnBot: '#c4e3fc',
    turnEdge: '#7eaed6',
    turnIcon: '#1a5fa3',
    splitTop: '#ffe3ad',
    splitBot: '#f8c878',
    splitEdge: '#d08838',
    splitIcon: '#9e4704',
    particleColors: ['#fff4e0', '#f5d9a8', '#ffd27a', '#dce8c5'],
    soundStyle: 'wood'
  },
  {
    id: 'starlight_whale',
    name: '星海小鲸鱼',
    soundName: '清澈八音盒',
    unlockType: 'free_gift',
    unlockTarget: 1,
    unlockDesc: '限时福利 · 直接免费送',
    bgTop: '#eef4ff',
    bgBottom: '#d8e4fa',
    frameOuter: '#273f73',
    frameShadow: '#152245',
    feltBg: '#7080b0',
    feltBgBot: '#5b6a99',
    feltDot: 'rgba(255,244,210,0.22)',
    slotFill: 'rgba(24, 34, 72, 0.165)',
    slotMotif: 'star',
    frameSprite: 'frame_board_starlight_whale',
    awningSprite: 'skin_awning_starlight_whale',
    normalEmblem: 'domino_whale_normal',
    splitEmblem: 'domino_whale_split',
    normalTop: '#fffdf7',
    normalBot: '#f0e7d8',
    normalEdge: '#bfb29c',
    pipColor: '#d4a348',
    turnTop: '#c6f1f3',
    turnBot: '#8ed9e0',
    turnEdge: '#569cb0',
    turnIcon: '#1f5ec2',
    splitTop: '#f6d5b2',
    splitBot: '#dfa87a',
    splitEdge: '#ac7449',
    splitIcon: '#874824',
    particleColors: ['#fff4cc', '#9ce6ff', '#f7cf78', '#d6e4ff'],
    soundStyle: 'musicbox'
  },
  {
    id: 'sakura_cat',
    name: '粉樱猫猫屋',
    soundName: '温润木琴',
    unlockType: 'checkin',
    unlockTarget: 3,
    unlockDesc: '累计签到 3 天解锁',
    bgTop: '#fff4f6',
    bgBottom: '#f7e0e5',
    frameOuter: '#dea358',
    frameShadow: '#995e25',
    feltBg: '#ba8f96',
    feltBgBot: '#a37881',
    feltDot: 'rgba(255,236,242,0.20)',
    slotFill: 'rgba(74, 36, 48, 0.14)',
    slotMotif: 'paw',
    frameSprite: 'frame_board_sakura_cat',
    awningSprite: 'skin_awning_sakura_cat',
    normalEmblem: 'domino_sakura_normal',
    splitEmblem: 'domino_sakura_split',
    normalTop: '#fff9ee',
    normalBot: '#f4e0c2',
    normalEdge: '#c7a47b',
    pipColor: '#e88aa0',
    turnTop: '#cbe9ff',
    turnBot: '#9fd1fa',
    turnEdge: '#689dd1',
    turnIcon: '#1b60b0',
    splitTop: '#ffd68c',
    splitBot: '#f6ab50',
    splitEdge: '#c87725',
    splitIcon: '#9a4306',
    particleColors: ['#ffd1dc', '#fff4e0', '#ffb3c6', '#ffe0a3'],
    soundStyle: 'marimba'
  },
  {
    id: 'bamboo_panda',
    name: '翠竹熊猫院',
    soundName: '空灵竹韵',
    unlockType: 'level_clear',
    unlockTarget: 30,
    unlockDesc: '通关第 30 关解锁',
    bgTop: '#f3faee',
    bgBottom: '#dcecd3',
    frameOuter: '#78b84c',
    frameShadow: '#3f6b24',
    feltBg: '#89b3a7',
    feltBgBot: '#749e92',
    feltDot: 'rgba(240,255,232,0.18)',
    slotFill: 'rgba(26, 62, 54, 0.13)',
    slotMotif: 'bamboo',
    frameSprite: 'frame_board_bamboo_panda',
    awningSprite: 'skin_awning_bamboo_panda',
    normalEmblem: 'domino_panda_normal',
    splitEmblem: 'domino_panda_split',
    normalTop: '#fdf3dc',
    normalBot: '#eed9b5',
    normalEdge: '#bd9d70',
    pipColor: '#5c4230',
    turnTop: '#ccf0ff',
    turnBot: '#98d7f5',
    turnEdge: '#5fa1c7',
    turnIcon: '#1766a8',
    splitTop: '#ffda6e',
    splitBot: '#f2ac34',
    splitEdge: '#bc7816',
    splitIcon: '#8f4c08',
    particleColors: ['#c8eb98', '#fff5d6', '#95d46c', '#ffe28a'],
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
