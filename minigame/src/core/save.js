// @ts-check
import { SAVE_KEY_BAK, SAVE_KEY_MAIN, SAVE_VERSION, SKINS } from './constants.js';

/** @typedef {import('../../../types/domain.d.ts').PlayerSaveV1} PlayerSaveV1 */
/** @typedef {import('../../../types/domain.d.ts').CloudUserRecord} CloudUserRecord */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

/** Precomputed CRC32 lookup table for save integrity verification. */
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

/**
 * Compute unsigned 32-bit CRC32 hex digest of a UTF-8 string.
 * @param {string} str
 * @returns {string}
 */
export function crc32Hex(str) {
  let crc = 0xffffffff;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    crc = CRC_TABLE[(crc ^ (code & 0xff)) & 0xff] ^ (crc >>> 8);
    if (code > 0xff) {
      crc = CRC_TABLE[(crc ^ ((code >>> 8) & 0xff)) & 0xff] ^ (crc >>> 8);
    }
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

/**
 * Format a Date as local calendar date key `YYYY-MM-DD`.
 * @param {Date} [now]
 * @returns {string}
 */
export function getLocalDateKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compute authoritative Beijing time (UTC+8) calendar date key `YYYY-MM-DD`.
 * @param {number} [nowMs]
 * @returns {string}
 */
export function getBeijingDateKey(nowMs = Date.now()) {
  return new Date(nowMs + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * Create a clean default v1 save state (only default warm_wood skin unlocked).
 * @returns {PlayerSaveV1}
 */
export function createDefaultSave() {
  return {
    version: 1,
    updatedAt: Date.now(),
    highestUnlockedLevel: 1,
    currentLevelId: 1,
    clearedLevels: {},
    dailyRecords: {},
    globalBestChain: 0,
    unlockedSkins: ['warm_wood'],
    equippedSkinId: 'warm_wood',
    skinTrial: null,
    skinCheckInDates: [],
    redeemedCodes: [],
    profile: { nickname: '', avatarUrl: '' },
    cloudOpenId: '',
    settings: { muted: false, bgmEnabled: true, haptics: true },
    ftueCompleted: false
  };
}

/**
 * Parse and validate an enveloped JSON save string (`{ crc, payload }`).
 * @param {string | null} raw
 * @returns {PlayerSaveV1 | null}
 */
function parseEnvelope(raw) {
  if (!raw) return null;
  try {
    const env = JSON.parse(raw);
    if (!env || typeof env !== 'object' || typeof env.crc !== 'string' || typeof env.payload !== 'string') {
      return null;
    }
    if (crc32Hex(env.payload) !== env.crc) return null;
    const data = JSON.parse(env.payload);
    if (!data || typeof data !== 'object' || typeof data.version !== 'number') return null;
    if (data.version > SAVE_VERSION) return null;
    return migrateSave(data);
  } catch {
    return null;
  }
}

/**
 * Sanitize a raw dailyRecords map (valid `YYYY-MM-DD` keys with bounded fields).
 * @param {any} raw
 * @returns {Record<string, import('../../../types/domain.d.ts').DailyChallengeRecord>}
 */
function sanitizeDailyRecords(raw) {
  /** @type {Record<string, import('../../../types/domain.d.ts').DailyChallengeRecord>} */
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, rec] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !rec || typeof rec !== 'object') continue;
    const levelId = Math.max(1, Math.floor(Number(rec.levelId) || 1));
    out[k] = {
      levelId,
      bestPushes: Math.max(1, Math.floor(Number(rec.bestPushes) || 1)),
      bestChain: Math.max(0, Math.floor(Number(rec.bestChain) || 0)),
      perfect: Boolean(rec.perfect),
      completedAt: typeof rec.completedAt === 'number' ? rec.completedAt : Date.now()
    };
  }
  return out;
}

/**
 * Pure migration chain ensuring all required fields exist and legacy skin IDs stay clean.
 * @param {any} data
 * @returns {PlayerSaveV1}
 */
function migrateSave(data) {
  const base = createDefaultSave();
  const validSkinIds = new Set(SKINS.map(s => s.id));
  /** @type {string[]} */
  const unlocked = ['warm_wood'];
  if (Array.isArray(data.unlockedSkins)) {
    for (const id of data.unlockedSkins) {
      if (typeof id === 'string' && validSkinIds.has(id) && !unlocked.includes(id)) {
        unlocked.push(id);
      }
    }
  }
  const rawEquipped = typeof data.equippedSkinId === 'string' ? data.equippedSkinId : 'warm_wood';
  const equippedSkinId = unlocked.includes(rawEquipped) ? rawEquipped : 'warm_wood';
  const rawTrial = data.skinTrial && typeof data.skinTrial.skinId === 'string' && typeof data.skinTrial.remainingLevels === 'number'
    ? data.skinTrial
    : null;
  const skinTrial = rawTrial && validSkinIds.has(rawTrial.skinId) && rawTrial.remainingLevels > 0
    ? { skinId: rawTrial.skinId, remainingLevels: rawTrial.remainingLevels }
    : null;

  /** @type {string[]} */
  const checkInDates = [];
  if (Array.isArray(data.skinCheckInDates)) {
    for (const d of data.skinCheckInDates) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !checkInDates.includes(d)) {
        checkInDates.push(d);
      }
    }
  }
  /** @type {string[]} */
  const redeemedCodes = [];
  if (Array.isArray(data.redeemedCodes)) {
    for (const c of data.redeemedCodes) {
      if (typeof c === 'string') {
        const clean = c.trim().toUpperCase();
        if (clean && !redeemedCodes.includes(clean)) redeemedCodes.push(clean);
      }
    }
  }

  const rawNick = data.profile && typeof data.profile.nickname === 'string' ? data.profile.nickname.trim().slice(0, 20) : '';
  const rawAva = data.profile && typeof data.profile.avatarUrl === 'string' ? data.profile.avatarUrl.trim().slice(0, 512) : '';
  const cloudOpenId = typeof data.cloudOpenId === 'string' ? data.cloudOpenId.trim() : '';

  return {
    version: 1,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : base.updatedAt,
    highestUnlockedLevel: typeof data.highestUnlockedLevel === 'number' ? Math.max(1, data.highestUnlockedLevel) : 1,
    currentLevelId: typeof data.currentLevelId === 'number' ? Math.max(1, data.currentLevelId) : 1,
    clearedLevels: (data.clearedLevels && typeof data.clearedLevels === 'object') ? data.clearedLevels : {},
    dailyRecords: sanitizeDailyRecords(data.dailyRecords),
    globalBestChain: typeof data.globalBestChain === 'number' ? data.globalBestChain : 0,
    unlockedSkins: unlocked,
    equippedSkinId,
    skinTrial,
    skinCheckInDates: checkInDates,
    redeemedCodes,
    profile: { nickname: rawNick, avatarUrl: rawAva },
    cloudOpenId,
    settings: {
      muted: Boolean(data.settings?.muted),
      bgmEnabled: data.settings?.bgmEnabled !== false,
      haptics: data.settings?.haptics !== false
    },
    ftueCompleted: Boolean(data.ftueCompleted)
  };
}

/**
 * Serialize a save object into its CRC32-protected envelope.
 * @param {PlayerSaveV1} data
 * @returns {string}
 */
function encodeEnvelope(data) {
  const payload = JSON.stringify(data);
  return JSON.stringify({ crc: crc32Hex(payload), payload });
}

export class SaveManager {
  /**
   * @param {{ readStorage(k: string): string | null; writeStorage(k: string, v: string): void }} storage
   */
  constructor(storage) {
    this.storage = storage;
    /** @type {PlayerSaveV1} */
    this.data = createDefaultSave();
    this.recoveredFromBackup = false;
  }

  /**
   * Load main save; if corrupted or missing, transparently fall back to backup.
   * @returns {PlayerSaveV1}
   */
  load() {
    const mainRaw = this.storage.readStorage(SAVE_KEY_MAIN);
    const parsedMain = parseEnvelope(mainRaw);
    if (parsedMain) {
      this.data = parsedMain;
      this.recoveredFromBackup = false;
      return this.data;
    }
    const bakRaw = this.storage.readStorage(SAVE_KEY_BAK);
    const parsedBak = parseEnvelope(bakRaw);
    if (parsedBak) {
      this.data = parsedBak;
      this.recoveredFromBackup = true;
      this.storage.writeStorage(SAVE_KEY_MAIN, encodeEnvelope(this.data));
      return this.data;
    }
    this.data = createDefaultSave();
    this.recoveredFromBackup = false;
    return this.data;
  }

  /**
   * Dual-backup write: back up current valid main before overwriting main with new CRC envelope.
   */
  save() {
    const prevMain = this.storage.readStorage(SAVE_KEY_MAIN);
    if (prevMain && parseEnvelope(prevMain)) {
      this.storage.writeStorage(SAVE_KEY_BAK, prevMain);
    }
    this.data.updatedAt = Date.now();
    this.storage.writeStorage(SAVE_KEY_MAIN, encodeEnvelope(this.data));
  }

  /**
   * Count total perfect gold-frame levels earned.
   * @returns {number}
   */
  countGoldFrames() {
    let n = 0;
    for (const rec of Object.values(this.data.clearedLevels)) {
      if (rec && rec.perfect) n++;
    }
    return n;
  }

  /**
   * Count total distinct levels cleared.
   * @returns {number}
   */
  countCleared() {
    return Object.keys(this.data.clearedLevels).length;
  }

  /**
   * Whether a skin is permanently unlocked.
   * @param {string} skinId
   * @returns {boolean}
   */
  isSkinUnlocked(skinId) {
    return this.data.unlockedSkins.includes(skinId);
  }

  /**
   * Total unique calendar days checked in toward the check-in skin.
   * @returns {number}
   */
  getCheckInCount() {
    return this.data.skinCheckInDates.length;
  }

  /**
   * Whether the player has already checked in on `dateKey`.
   * @param {string} [dateKey]
   * @returns {boolean}
   */
  hasCheckedInToday(dateKey = getBeijingDateKey()) {
    return this.data.skinCheckInDates.includes(dateKey);
  }

  /**
   * Whether the skin palette button should display a subtle red notification dot
   * (either the free gift skin is unclaimed, or today's check-in is still available).
   * @param {string} [dateKey]
   * @returns {boolean}
   */
  hasSkinRedDot(dateKey = getBeijingDateKey()) {
    for (const skin of SKINS) {
      if (this.isSkinUnlocked(skin.id)) continue;
      if (skin.unlockType === 'free_gift') return true;
      if (skin.unlockType === 'checkin' && !this.hasCheckedInToday(dateKey)) return true;
    }
    return false;
  }

  /**
   * Sync threshold-based skin unlocks (check-in days & cleared milestone level).
   * Free-gift skins require explicit claim so non-default skins start strictly locked.
   * @returns {string[]} newly unlocked skin ids
   */
  syncSkinUnlocks() {
    /** @type {string[]} */
    const newly = [];
    for (const skin of SKINS) {
      if (this.data.unlockedSkins.includes(skin.id)) continue;
      if (skin.unlockType === 'default') {
        this.data.unlockedSkins.push(skin.id);
        newly.push(skin.id);
      } else if (skin.unlockType === 'checkin' && this.getCheckInCount() >= skin.unlockTarget) {
        this.data.unlockedSkins.push(skin.id);
        newly.push(skin.id);
      } else if (skin.unlockType === 'level_clear' && this.data.clearedLevels[skin.unlockTarget]) {
        this.data.unlockedSkins.push(skin.id);
        newly.push(skin.id);
      }
    }
    return newly;
  }

  /**
   * Active visual/audio skin ID (trial overrides equipped until trial levels expire).
   * @returns {string}
   */
  getActiveSkinId() {
    if (this.data.skinTrial && this.data.skinTrial.remainingLevels > 0) {
      return this.data.skinTrial.skinId;
    }
    return this.data.equippedSkinId;
  }

  /**
   * Whether the player has completed the Daily Challenge on `dateKey`.
   * @param {string} [dateKey]
   * @returns {boolean}
   */
  hasCompletedDaily(dateKey = getBeijingDateKey()) {
    return Boolean(this.data.dailyRecords && this.data.dailyRecords[dateKey]);
  }

  /**
   * Total distinct days on which the player completed the Daily Challenge.
   * @returns {number}
   */
  countDailyCompleted() {
    return Object.keys(this.data.dailyRecords || {}).length;
  }

  /**
   * Record (or monotonically improve) a Daily Challenge clear for `dateKey`.
   * @param {string} dateKey
   * @param {number} levelId
   * @param {number} pushesUsed
   * @param {number} bestChain
   * @param {boolean} perfect
   */
  recordDailyClear(dateKey, levelId, pushesUsed, bestChain, perfect) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
    if (!this.data.dailyRecords) this.data.dailyRecords = {};
    const prev = this.data.dailyRecords[dateKey];
    this.data.dailyRecords[dateKey] = prev
      ? {
          levelId: prev.levelId || levelId,
          bestPushes: Math.min(prev.bestPushes, pushesUsed),
          bestChain: Math.max(prev.bestChain, bestChain),
          perfect: Boolean(prev.perfect || perfect),
          completedAt: prev.completedAt || Date.now()
        }
      : { levelId, bestPushes: pushesUsed, bestChain, perfect, completedAt: Date.now() };
  }

  /**
   * Extract a clean JSON-safe snapshot of progress, skins, daily records, and profile for CloudBase sync.
   * @returns {Record<string, unknown>}
   */
  toCloudSavePayload() {
    return {
      highestUnlockedLevel: this.data.highestUnlockedLevel,
      currentLevelId: this.data.currentLevelId,
      clearedLevels: this.data.clearedLevels,
      dailyRecords: this.data.dailyRecords || {},
      globalBestChain: this.data.globalBestChain,
      unlockedSkins: this.data.unlockedSkins,
      equippedSkinId: this.data.equippedSkinId,
      profile: { nickname: this.data.profile.nickname, avatarUrl: this.data.profile.avatarUrl },
      ftueCompleted: this.data.ftueCompleted
    };
  }

  /**
   * Monotonic cross-device merge from a CloudBase user record into local save data.
   * Always keeps higher cleared counts, better gold frames, larger bestChain, daily records union,
   * and server-authoritative check-in dates / redeemed codes.
   * @param {CloudUserRecord | null | undefined} cloudUser
   * @param {string} [openId]
   * @param {number} [maxLevelCount=100]
   * @returns {{ newlyUnlocked: string[]; changed: boolean }}
   */
  mergeCloudUser(cloudUser, openId, maxLevelCount = 100) {
    const prevSnapshot = JSON.stringify(this.data);
    const prevUnlocked = new Set(this.data.unlockedSkins);
    const validSkinIds = new Set(SKINS.map(s => s.id));
    const wasFreshDevice = this.countCleared() === 0 && this.data.unlockedSkins.length <= 1;

    if (openId && openId.trim()) {
      this.data.cloudOpenId = openId.trim();
    } else if (cloudUser && typeof cloudUser._id === 'string' && cloudUser._id.trim()) {
      this.data.cloudOpenId = cloudUser._id.trim();
    }

    if (cloudUser && typeof cloudUser === 'object') {
      // 1) Cleared levels union (keep bestChain max, perfect OR, bestPushes min)
      if (cloudUser.clearedLevels && typeof cloudUser.clearedLevels === 'object') {
        for (const [k, rec] of Object.entries(cloudUser.clearedLevels)) {
          const id = Number(k);
          if (!Number.isInteger(id) || id < 1 || id > maxLevelCount || !rec) continue;
          const prev = this.data.clearedLevels[id];
          if (!prev) {
            this.data.clearedLevels[id] = {
              bestChain: Math.max(0, Math.floor(Number(rec.bestChain) || 0)),
              perfect: Boolean(rec.perfect),
              bestPushes: Math.max(1, Math.floor(Number(rec.bestPushes) || 1))
            };
          } else {
            this.data.clearedLevels[id] = {
              bestChain: Math.max(prev.bestChain, Math.floor(Number(rec.bestChain) || 0)),
              perfect: Boolean(prev.perfect || rec.perfect),
              bestPushes: Math.min(prev.bestPushes, Math.max(1, Math.floor(Number(rec.bestPushes) || prev.bestPushes)))
            };
          }
        }
      }

      // 1b) Daily Challenge records union
      if (cloudUser.dailyRecords && typeof cloudUser.dailyRecords === 'object') {
        for (const [dk, rec] of Object.entries(cloudUser.dailyRecords)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !rec) continue;
          const lid = Math.max(1, Math.min(maxLevelCount, Math.floor(Number(rec.levelId) || 1)));
          this.recordDailyClear(
            dk, lid, Math.max(1, Math.floor(Number(rec.bestPushes) || 1)),
            Math.max(0, Math.floor(Number(rec.bestChain) || 0)), Boolean(rec.perfect)
          );
        }
      }

      const clearedCount = this.countCleared();
      this.data.highestUnlockedLevel = Math.min(
        maxLevelCount,
        Math.max(this.data.highestUnlockedLevel, Number(cloudUser.highestUnlockedLevel) || 1, Math.min(maxLevelCount, clearedCount + 1))
      );
      this.data.globalBestChain = Math.max(this.data.globalBestChain, Number(cloudUser.globalBestChain) || 0);
      this.data.ftueCompleted = Boolean(this.data.ftueCompleted || cloudUser.ftueCompleted);

      // 2) Server-authoritative check-in dates (replace local with verified server dates)
      if (Array.isArray(cloudUser.skinCheckInDates)) {
        const dateSet = new Set();
        for (const d of cloudUser.skinCheckInDates) {
          if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) dateSet.add(d);
        }
        this.data.skinCheckInDates = Array.from(dateSet).sort();
      }

      // 3) Server-authoritative redeemed codes
      if (Array.isArray(cloudUser.redeemedCodes)) {
        const codeSet = new Set();
        for (const c of cloudUser.redeemedCodes) {
          if (typeof c === 'string' && c.trim()) codeSet.add(c.trim().toUpperCase());
        }
        this.data.redeemedCodes = Array.from(codeSet);
      }

      // 4) Unlocked skins union + threshold recomputation
      const skinSet = new Set(this.data.unlockedSkins);
      if (Array.isArray(cloudUser.unlockedSkins)) {
        for (const sid of cloudUser.unlockedSkins) {
          if (typeof sid === 'string' && validSkinIds.has(sid)) skinSet.add(sid);
        }
      }
      this.data.unlockedSkins = Array.from(skinSet);
      this.syncSkinUnlocks();

      // Adopt cloud equipped skin when restoring onto a fresh device
      if (wasFreshDevice && typeof cloudUser.equippedSkinId === 'string' && this.data.unlockedSkins.includes(cloudUser.equippedSkinId)) {
        this.data.equippedSkinId = cloudUser.equippedSkinId;
      }

      // 5) Profile nickname & avatar sync (adopt when local is empty or cloud record is newer)
      const cloudNewer = typeof cloudUser.updatedAt === 'number' && cloudUser.updatedAt > this.data.updatedAt;
      if ((!this.data.profile.nickname || cloudNewer) && typeof cloudUser.nickname === 'string' && cloudUser.nickname.trim()) {
        this.data.profile.nickname = cloudUser.nickname.trim().slice(0, 20);
      }
      if ((!this.data.profile.avatarUrl || cloudNewer) && typeof cloudUser.avatarUrl === 'string' && cloudUser.avatarUrl.trim()) {
        this.data.profile.avatarUrl = cloudUser.avatarUrl.trim().slice(0, 512);
      }
    }

    /** @type {string[]} */
    const newlyUnlocked = [];
    for (const sid of this.data.unlockedSkins) {
      if (!prevUnlocked.has(sid)) newlyUnlocked.push(sid);
    }
    const changed = JSON.stringify(this.data) !== prevSnapshot;
    return { newlyUnlocked, changed };
  }
}
