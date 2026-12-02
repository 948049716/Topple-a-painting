// @ts-check

/** @typedef {import('../../../types/domain.d.ts').DailyChallengeRecord} DailyChallengeRecord */

/**
 * Compute deterministic 32-bit FNV-1a hash for a calendar date string (`YYYY-MM-DD`).
 * Ensures all players worldwide receive the exact same Daily Painting on any given Beijing date.
 * @param {string} dateKey
 * @returns {number}
 */
function hashDateKey(dateKey) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Extra avalanche mixing so consecutive calendar days spread evenly across all 100 levels
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Shift a `YYYY-MM-DD` date string by `deltaDays` calendar days (UTC safe, DST-free).
 * @param {string} dateKey
 * @param {number} deltaDays
 * @returns {string}
 */
export function shiftDateKey(dateKey, deltaDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return dateKey;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + deltaDays * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Deterministically select today's Daily Painting level ID (1..totalLevels).
 * Skips tutorial Lv.1-2 so daily puzzles always feel rich and rewarding, and guarantees
 * consecutive days never pick the exact same painting.
 * @param {string} dateKey
 * @param {number} totalLevels
 * @returns {number}
 */
export function pickDailyLevelId(dateKey, totalLevels) {
  if (totalLevels <= 1) return 1;
  const minId = totalLevels >= 10 ? 3 : 1;
  const poolSize = Math.max(1, totalLevels - minId + 1);
  const raw = minId + (hashDateKey(dateKey) % poolSize);
  const prevKey = shiftDateKey(dateKey, -1);
  if (prevKey !== dateKey && poolSize > 1) {
    const prevRaw = minId + (hashDateKey(prevKey) % poolSize);
    if (raw === prevRaw) {
      return minId + ((raw - minId + 7) % poolSize);
    }
  }
  return raw;
}

/**
 * Compute the player's current consecutive Daily Challenge streak (in days).
 * Counts backward starting from `todayKey` (or `todayKey - 1` if today isn't finished yet).
 * @param {Record<string, DailyChallengeRecord>} dailyRecords
 * @param {string} todayKey
 * @returns {number}
 */
export function computeDailyStreak(dailyRecords, todayKey) {
  if (!dailyRecords || !todayKey) return 0;
  let cursor = dailyRecords[todayKey] ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;
  while (dailyRecords[cursor] && streak < 3650) {
    streak++;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

/**
 * Format `YYYY-MM-DD` as compact `MM.DD` label for HUD sign display.
 * @param {string} dateKey
 * @returns {string}
 */
export function formatShortDateKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  return m ? `${m[2]}.${m[3]}` : dateKey;
}
