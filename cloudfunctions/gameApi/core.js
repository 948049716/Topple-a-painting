'use strict';

const crypto = require('node:crypto');

const ALL_SKIN_IDS = ['warm_wood', 'starlight_whale', 'sakura_cat', 'bamboo_panda'];
const VALID_SKIN_SET = new Set(ALL_SKIN_IDS);
const CHECKIN_SKIN_ID = 'sakura_cat';
const CHECKIN_TARGET = 3;
/** 翠竹熊猫院: permanently unlocked once level 30 is cleared (mirrors client `SKINS[].unlockTarget`). */
const LEVEL_CLEAR_SKIN_ID = 'bamboo_panda';
const LEVEL_CLEAR_TARGET = 30;
const FREE_GIFT_SKIN_ID = 'starlight_whale';
/** Authoritative level & chain bounds for v1.0.0 (100 levels, max 244 dominoes in Lv.99 Ocean Sunrise). */
const MAX_LEVEL_ID = 100;
const MAX_SINGLE_PUSH_CHAIN = 244;
const MAX_PUSHES_RECORD = 10;
const MIN_DAILY_DATE_KEY = '2025-01-01';
const MAX_DAILY_RECORDS = 1000;

/*
 * Redeem codes are NEVER hard-coded in source (this repository is public).
 * They live only in the CloudBase `redeem_codes` collection:
 *   { _id: '<CODE>', type: 'unlock_all_skins' | 'unlock_skins', unlockSkins?: string[], rewardDesc?: string, enabled?: boolean, expiresAt?: number | string }
 */

/**
 * Derive a deterministic non-reversible public player ID from a private WeChat OPENID
 * so leaderboards never expose raw OPENIDs to other clients.
 * @param {string} openid
 * @returns {string}
 */
function anonymizeOpenId(openid) {
  return `p_${crypto.createHash('sha256').update(String(openid || '')).digest('hex').slice(0, 12)}`;
}

/**
 * Compute authoritative Beijing time (UTC+8) calendar date key `YYYY-MM-DD`.
 * @param {number} [nowMs]
 * @returns {string}
 */
function getBeijingDateKey(nowMs = Date.now()) {
  const d = new Date(nowMs + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function sanitizeClearedLevels(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, rec] of Object.entries(raw)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > MAX_LEVEL_ID || !rec || typeof rec !== 'object') continue;
    out[id] = {
      bestChain: Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Math.floor(Number(rec.bestChain) || 0))),
      perfect: Boolean(rec.perfect),
      bestPushes: Math.min(MAX_PUSHES_RECORD, Math.max(1, Math.floor(Number(rec.bestPushes) || 1)))
    };
  }
  return out;
}

function mergeClearedLevels(a, b) {
  const left = sanitizeClearedLevels(a);
  const right = sanitizeClearedLevels(b);
  const merged = { ...left };
  for (const [k, rec] of Object.entries(right)) {
    const prev = merged[k];
    if (!prev) {
      merged[k] = { ...rec };
    } else {
      merged[k] = {
        bestChain: Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(prev.bestChain, rec.bestChain)),
        perfect: Boolean(prev.perfect || rec.perfect),
        bestPushes: Math.min(prev.bestPushes, rec.bestPushes)
      };
    }
  }
  return merged;
}

function countStats(clearedLevels) {
  let clearedCount = 0;
  let goldFrames = 0;
  let maxClearedChain = 0;
  for (const rec of Object.values(clearedLevels || {})) {
    if (!rec) continue;
    clearedCount++;
    if (rec.perfect) goldFrames++;
    if (rec.bestChain > maxClearedChain) maxClearedChain = rec.bestChain;
  }
  return { clearedCount, goldFrames, maxClearedChain };
}

function sanitizeDates(raw) {
  const set = new Set();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item)) {
        set.add(item);
      }
    }
  }
  return Array.from(set).sort();
}

function sanitizeCodes(raw) {
  const set = new Set();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item.trim().length > 0 && item.trim().length <= 32) {
        set.add(item.trim().toUpperCase());
      }
    }
  }
  return Array.from(set);
}

function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, 20);
}

function sanitizeAvatarUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return '';
  return trimmed.slice(0, 512);
}

/**
 * Recompute authoritative unlocked skins from server state + eligible client claims.
 * Prevents clients from forging check-in-only or level-clear-only unlocks without server proof.
 */
function computeAuthoritativeSkins(baseUnlocked, incomingUnlocked, state) {
  const set = new Set(['warm_wood']);
  if (Array.isArray(baseUnlocked)) {
    for (const id of baseUnlocked) {
      if (VALID_SKIN_SET.has(id)) set.add(id);
    }
  }
  // Allow client to carry over free-gift claim cleanly during offline->online sync
  if (Array.isArray(incomingUnlocked) && incomingUnlocked.includes(FREE_GIFT_SKIN_ID)) {
    set.add(FREE_GIFT_SKIN_ID);
  }
  if (state.skinCheckInDates.length >= CHECKIN_TARGET) {
    set.add(CHECKIN_SKIN_ID);
  }
  if (state.clearedLevels && state.clearedLevels[LEVEL_CLEAR_TARGET]) {
    set.add(LEVEL_CLEAR_SKIN_ID);
  }
  return Array.from(set);
}

function sanitizeDailyRecords(raw, maxDateKey = getBeijingDateKey(Date.now() + 86400000)) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  const upper = typeof maxDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(maxDateKey)
    ? maxDateKey
    : getBeijingDateKey(Date.now() + 86400000);
  const entries = [];
  for (const [k, rec] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !rec || typeof rec !== 'object') continue;
    if (k < MIN_DAILY_DATE_KEY || k > upper) continue;
    const levelId = Math.floor(Number(rec.levelId) || 0);
    if (levelId < 1 || levelId > MAX_LEVEL_ID) continue;
    entries.push([k, {
      levelId,
      bestPushes: Math.min(MAX_PUSHES_RECORD, Math.max(1, Math.floor(Number(rec.bestPushes) || 1))),
      bestChain: Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Math.floor(Number(rec.bestChain) || 0))),
      perfect: Boolean(rec.perfect),
      completedAt: typeof rec.completedAt === 'number' && Number.isFinite(rec.completedAt) ? rec.completedAt : Date.now()
    }]);
  }
  if (entries.length > MAX_DAILY_RECORDS) {
    entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    entries.splice(0, entries.length - MAX_DAILY_RECORDS);
  }
  for (const [k, v] of entries) {
    out[k] = v;
  }
  return out;
}

function mergeDailyRecords(a, b, maxDateKey = getBeijingDateKey(Date.now() + 86400000)) {
  const left = sanitizeDailyRecords(a, maxDateKey);
  const right = sanitizeDailyRecords(b, maxDateKey);
  const merged = { ...left };
  for (const [k, rec] of Object.entries(right)) {
    const prev = merged[k];
    if (!prev) {
      merged[k] = { ...rec };
    } else {
      merged[k] = {
        levelId: prev.levelId || rec.levelId,
        bestPushes: Math.min(prev.bestPushes, rec.bestPushes),
        bestChain: Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(prev.bestChain, rec.bestChain)),
        perfect: Boolean(prev.perfect || rec.perfect),
        completedAt: Math.min(prev.completedAt, rec.completedAt)
      };
    }
  }
  const keys = Object.keys(merged);
  if (keys.length > MAX_DAILY_RECORDS) {
    keys.sort();
    const trimmed = {};
    for (let i = keys.length - MAX_DAILY_RECORDS; i < keys.length; i++) {
      trimmed[keys[i]] = merged[keys[i]];
    }
    return trimmed;
  }
  return merged;
}

function makeDefaultUser(openid, nowMs) {
  return {
    _id: openid,
    createdAt: nowMs,
    updatedAt: nowMs,
    nickname: '',
    avatarUrl: '',
    highestUnlockedLevel: 1,
    currentLevelId: 1,
    clearedLevels: {},
    dailyRecords: {},
    clearedCount: 0,
    goldFrames: 0,
    globalBestChain: 0,
    unlockedSkins: ['warm_wood'],
    equippedSkinId: 'warm_wood',
    skinCheckInDates: [],
    redeemedCodes: [],
    ftueCompleted: false
  };
}

function mergeIntoUser(baseUser, incomingSave, nowMs, opts = {}) {
  const next = { ...baseUser };
  const maxDateKey = getBeijingDateKey(nowMs + 86400000);
  // Both redeemed codes and daily check-in dates are strictly server-authoritative:
  // clients may NEVER inject or backfill check-in dates via login / syncSave.
  next.redeemedCodes = sanitizeCodes(baseUser.redeemedCodes);
  next.skinCheckInDates = sanitizeDates(baseUser.skinCheckInDates);

  if (incomingSave && typeof incomingSave === 'object') {
    next.clearedLevels = mergeClearedLevels(baseUser.clearedLevels, incomingSave.clearedLevels);
    next.dailyRecords = mergeDailyRecords(baseUser.dailyRecords, incomingSave.dailyRecords, maxDateKey);
    const stats = countStats(next.clearedLevels);
    next.clearedCount = stats.clearedCount;
    next.goldFrames = stats.goldFrames;

    const baseHighest = Math.min(MAX_LEVEL_ID, Math.max(1, Math.floor(Number(baseUser.highestUnlockedLevel) || 1)));
    const incomingHighest = Math.min(MAX_LEVEL_ID, Math.max(1, Math.floor(Number(incomingSave.highestUnlockedLevel) || 1)));
    const earnedUnlock = Math.min(MAX_LEVEL_ID, stats.clearedCount + 1);
    next.highestUnlockedLevel = Math.min(
      MAX_LEVEL_ID,
      Math.max(1, baseHighest, Math.min(incomingHighest, earnedUnlock), earnedUnlock)
    );

    const inCur = Number(incomingSave.currentLevelId);
    if (Number.isInteger(inCur) && inCur >= 1 && inCur <= MAX_LEVEL_ID) {
      next.currentLevelId = inCur;
    }

    const baseChain = Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Math.floor(Number(baseUser.globalBestChain) || 0)));
    const inChain = Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Math.floor(Number(incomingSave.globalBestChain) || 0)));
    next.globalBestChain = Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(baseChain, inChain, stats.maxClearedChain));
    next.ftueCompleted = Boolean(baseUser.ftueCompleted || incomingSave.ftueCompleted);

    // Profile: preserve non-empty nickname/avatar
    const inNick = sanitizeNickname(incomingSave.profile && incomingSave.profile.nickname);
    const inAva = sanitizeAvatarUrl(incomingSave.profile && incomingSave.profile.avatarUrl);
    if (!next.nickname && inNick) next.nickname = inNick;
    if (!next.avatarUrl && inAva) next.avatarUrl = inAva;

    next.unlockedSkins = computeAuthoritativeSkins(baseUser.unlockedSkins, incomingSave.unlockedSkins, next);
    const incomingEq = typeof incomingSave.equippedSkinId === 'string' ? incomingSave.equippedSkinId : '';
    const keepServerEq = Boolean(opts.preferServerEquipped) && incomingEq === 'warm_wood' && next.equippedSkinId && next.equippedSkinId !== 'warm_wood';
    const desiredEq = keepServerEq ? next.equippedSkinId : (incomingEq || next.equippedSkinId);
    next.equippedSkinId = next.unlockedSkins.includes(desiredEq)
      ? desiredEq
      : (next.unlockedSkins.includes(next.equippedSkinId) ? next.equippedSkinId : 'warm_wood');
  } else {
    next.clearedLevels = sanitizeClearedLevels(next.clearedLevels);
    next.dailyRecords = sanitizeDailyRecords(next.dailyRecords, maxDateKey);
    const stats = countStats(next.clearedLevels);
    next.clearedCount = stats.clearedCount;
    next.goldFrames = stats.goldFrames;
    next.globalBestChain = Math.min(
      MAX_SINGLE_PUSH_CHAIN,
      Math.max(Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Math.floor(Number(next.globalBestChain) || 0))), stats.maxClearedChain)
    );
    next.unlockedSkins = computeAuthoritativeSkins(next.unlockedSkins, null, next);
    if (!next.unlockedSkins.includes(next.equippedSkinId)) next.equippedSkinId = 'warm_wood';
  }
  next.updatedAt = nowMs;
  return next;
}

/**
 * Pure adapter-injected handler for all gameApi actions.
 * @param {{
 *   openid: string;
 *   nowMs?: number;
 *   getUser(id: string): Promise<any | null>;
 *   putUser(id: string, doc: any): Promise<void>;
 *   listUsersBy(tab: 'progress' | 'chain', limit: number): Promise<any[]>;
 *   getDynamicCode?(code: string): Promise<any | null>;
 * }} store
 * @param {Record<string, any>} event
 */
async function handleGameApi(store, event) {
  const openid = typeof store.openid === 'string' ? store.openid.trim() : '';
  if (!openid) {
    return { ok: false, error: 'MISSING_OPENID', message: '无法获取微信用户身份' };
  }
  const nowMs = typeof store.nowMs === 'number' ? store.nowMs : Date.now();
  const action = String((event && event.action) || 'login');
  const serverDateKey = getBeijingDateKey(nowMs);

  // 1) LOGIN + CROSS-DEVICE MERGE
  if (action === 'login') {
    const existing = await store.getUser(openid);
    const isNewUser = !existing;
    let user = existing ? { ...existing } : makeDefaultUser(openid, nowMs);
    user = mergeIntoUser(user, event.localSave, nowMs, { preferServerEquipped: !isNewUser });
    await store.putUser(openid, user);
    return {
      ok: true,
      openId: openid,
      isNewUser,
      serverDateKey,
      user
    };
  }

  // Ensure user record exists for all subsequent actions
  let user = await store.getUser(openid);
  if (!user) {
    user = makeDefaultUser(openid, nowMs);
  }

  // 2) REFRESH PROFILE (pull latest server state, e.g. progress from another device)
  if (action === 'refreshProfile') {
    user = mergeIntoUser(user, null, nowMs);
    return { ok: true, openId: openid, serverDateKey, user };
  }

  // 3) CROSS-DEVICE SAVE SYNC
  if (action === 'syncSave') {
    user = mergeIntoUser(user, event.save, nowMs);
    await store.putUser(openid, user);
    return { ok: true, openId: openid, serverDateKey, user };
  }

  // 4) FREE GIFT SKIN CLAIM (星海小鲸鱼)
  if (action === 'claimFreeSkin') {
    const skinId = String(event.skinId || '');
    if (skinId !== FREE_GIFT_SKIN_ID) {
      return { ok: false, error: 'INVALID_FREE_SKIN', message: '该皮肤不支持直接领取' };
    }
    if (!user.unlockedSkins.includes(skinId)) {
      user.unlockedSkins = [...user.unlockedSkins, skinId];
    }
    user.equippedSkinId = skinId;
    user.updatedAt = nowMs;
    await store.putUser(openid, user);
    return { ok: true, openId: openid, serverDateKey, user };
  }

  // 5) SERVER-AUTHORITATIVE DAILY CHECK-IN (粉樱猫猫屋 · 签到 3 天)
  if (action === 'checkIn') {
    const dates = sanitizeDates(user.skinCheckInDates);
    if (user.unlockedSkins.includes(CHECKIN_SKIN_ID) && dates.length >= CHECKIN_TARGET) {
      return {
        ok: false,
        reason: 'ALREADY_UNLOCKED',
        unlocked: true,
        count: dates.length,
        target: CHECKIN_TARGET,
        serverDateKey,
        user
      };
    }
    if (dates.includes(serverDateKey)) {
      return {
        ok: false,
        reason: 'ALREADY_CHECKED_TODAY',
        unlocked: user.unlockedSkins.includes(CHECKIN_SKIN_ID),
        count: dates.length,
        target: CHECKIN_TARGET,
        serverDateKey,
        user
      };
    }
    dates.push(serverDateKey);
    user.skinCheckInDates = dates.sort();
    const unlockedNow = user.skinCheckInDates.length >= CHECKIN_TARGET;
    user.unlockedSkins = computeAuthoritativeSkins(user.unlockedSkins, null, user);
    if (unlockedNow) {
      user.equippedSkinId = CHECKIN_SKIN_ID;
    }
    user.updatedAt = nowMs;
    await store.putUser(openid, user);
    return {
      ok: true,
      unlocked: unlockedNow,
      count: user.skinCheckInDates.length,
      target: CHECKIN_TARGET,
      serverDateKey,
      user
    };
  }

  // 6) UPDATE PROFILE (WeChat Avatar & Nickname)
  if (action === 'updateProfile') {
    const nick = sanitizeNickname(event.nickname);
    const ava = sanitizeAvatarUrl(event.avatarUrl);
    if (nick) user.nickname = nick;
    if (ava) user.avatarUrl = ava;
    user.updatedAt = nowMs;
    await store.putUser(openid, user);
    return { ok: true, openId: openid, serverDateKey, user };
  }

  // 7) REDEEM CODE (verified exclusively against the `redeem_codes` collection)
  if (action === 'redeemCode') {
    const code = String(event.code || '').trim().toUpperCase();
    if (!code) {
      return { ok: false, reason: 'EMPTY_CODE', message: '请输入兑换码' };
    }
    let reward = null;
    if (store.getDynamicCode) {
      try {
        const dbCode = await store.getDynamicCode(code);
        if (dbCode && dbCode.enabled !== false) {
          reward = dbCode;
        }
      } catch {
        reward = null;
      }
    }
    if (!reward) {
      return { ok: false, reason: 'INVALID_CODE', message: '兑换码无效，请检查后重试' };
    }
    const exp = reward.expiresAt;
    const isExpired =
      (typeof exp === 'number' && Number.isFinite(exp) && nowMs > exp) ||
      (typeof exp === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(exp.trim()) && serverDateKey > exp.trim());
    if (isExpired) {
      return { ok: false, reason: 'EXPIRED_CODE', message: '该兑换码已过期' };
    }

    const codes = sanitizeCodes(user.redeemedCodes);
    if (codes.includes(code)) {
      return {
        ok: false,
        reason: 'ALREADY_REDEEMED',
        alreadyRedeemed: true,
        message: '你已兑换过该礼包码',
        serverDateKey,
        user
      };
    }
    codes.push(code);
    user.redeemedCodes = codes;

    if (reward.type === 'unlock_all_skins') {
      user.unlockedSkins = [...ALL_SKIN_IDS];
    } else if (Array.isArray(reward.unlockSkins)) {
      const set = new Set(user.unlockedSkins);
      for (const sid of reward.unlockSkins) {
        if (VALID_SKIN_SET.has(sid)) set.add(sid);
      }
      user.unlockedSkins = Array.from(set);
    }
    user.updatedAt = nowMs;
    await store.putUser(openid, user);
    return {
      ok: true,
      code,
      alreadyRedeemed: false,
      rewardDesc: reward.rewardDesc || '已解锁全部皮肤',
      unlockedSkins: user.unlockedSkins,
      serverDateKey,
      user
    };
  }

  // 8) REAL GLOBAL CLOUD LEADERBOARD (全服通关榜 / 全服连锁榜)
  if (action === 'getLeaderboard') {
    const tab = event.tab === 'chain' ? 'chain' : 'progress';
    const limit = Math.max(10, Math.min(50, Number(event.limit) || 50));
    const rows = await store.listUsersBy(tab, limit);

    const palette = ['#e67e22', '#4ea3f5', '#42b874', '#a663cc', '#f082b4', '#3db8a5', '#ef5b5b', '#f2b705'];
    const entries = rows.map((u, idx) => {
      const uid = String(u._id || `u_${idx}`);
      const isMe = uid === openid;
      const publicId = anonymizeOpenId(uid);
      const nick = sanitizeNickname(u.nickname) || (isMe ? '我（当前画师）' : `画师${publicId.slice(-4)}`);
      return {
        id: publicId,
        name: nick,
        avatarColor: isMe ? '#e67e22' : palette[idx % palette.length],
        avatarLabel: nick.slice(0, 1) || '画',
        avatarUrl: sanitizeAvatarUrl(u.avatarUrl),
        clearedCount: Math.min(MAX_LEVEL_ID, Math.max(0, Number(u.clearedCount) || 0)),
        goldFrames: Math.min(MAX_LEVEL_ID, Math.max(0, Number(u.goldFrames) || 0)),
        bestChain: Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Number(u.globalBestChain) || 0)),
        isMe,
        rank: idx + 1
      };
    });

    let myEntry = entries.find(e => e.isMe) || null;
    if (!myEntry) {
      const stats = countStats(sanitizeClearedLevels(user.clearedLevels));
      const myChain = Math.min(MAX_SINGLE_PUSH_CHAIN, Math.max(0, Number(user.globalBestChain) || 0, stats.maxClearedChain));
      const myNick = sanitizeNickname(user.nickname) || '我（当前画师）';
      let myRank = entries.length + 1;
      if (typeof store.countBetterUsers === 'function') {
        const better = await store.countBetterUsers(tab, {
          clearedCount: stats.clearedCount,
          goldFrames: stats.goldFrames,
          globalBestChain: myChain
        });
        if (typeof better === 'number' && Number.isFinite(better) && better >= 0) {
          myRank = Math.max(entries.length + 1, better + 1);
        }
      }
      myEntry = {
        id: anonymizeOpenId(openid),
        name: myNick,
        avatarColor: '#e67e22',
        avatarLabel: myNick.slice(0, 1) || '我',
        avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
        clearedCount: stats.clearedCount,
        goldFrames: stats.goldFrames,
        bestChain: myChain,
        isMe: true,
        rank: myRank
      };
    }

    return {
      ok: true,
      tab,
      source: 'cloud',
      entries,
      myEntry,
      serverDateKey
    };
  }

  return { ok: false, error: 'UNKNOWN_ACTION', message: `未知接口动作: ${action}` };
}

module.exports = {
  ALL_SKIN_IDS,
  CHECKIN_SKIN_ID,
  CHECKIN_TARGET,
  FREE_GIFT_SKIN_ID,
  LEVEL_CLEAR_SKIN_ID,
  LEVEL_CLEAR_TARGET,
  MAX_LEVEL_ID,
  MAX_SINGLE_PUSH_CHAIN,
  MIN_DAILY_DATE_KEY,
  MAX_DAILY_RECORDS,
  anonymizeOpenId,
  getBeijingDateKey,
  mergeClearedLevels,
  sanitizeDailyRecords,
  mergeDailyRecords,
  handleGameApi
};
