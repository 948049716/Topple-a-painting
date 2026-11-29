'use strict';

const ALL_SKIN_IDS = ['warm_wood', 'starlight_whale', 'sakura_cat', 'bamboo_panda'];
const VALID_SKIN_SET = new Set(ALL_SKIN_IDS);
const CHECKIN_SKIN_ID = 'sakura_cat';
const CHECKIN_TARGET = 3;
const INVITE_SKIN_ID = 'bamboo_panda';
const INVITE_TARGET = 1;
const FREE_GIFT_SKIN_ID = 'starlight_whale';

/** Built-in redeem codes (admin test code 888168 unlocks all skins). */
const BUILTIN_REDEEM_CODES = {
  '888168': {
    type: 'unlock_all_skins',
    rewardDesc: '已解锁全部皮肤'
  }
};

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
    if (!Number.isInteger(id) || id < 1 || id > 200 || !rec || typeof rec !== 'object') continue;
    out[id] = {
      bestChain: Math.max(0, Math.floor(Number(rec.bestChain) || 0)),
      perfect: Boolean(rec.perfect),
      bestPushes: Math.max(1, Math.floor(Number(rec.bestPushes) || 1))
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
        bestChain: Math.max(prev.bestChain, rec.bestChain),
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
  for (const rec of Object.values(clearedLevels || {})) {
    if (!rec) continue;
    clearedCount++;
    if (rec.perfect) goldFrames++;
  }
  return { clearedCount, goldFrames };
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
 * Prevents clients from forging invite-only or check-in-only unlocks without server proof.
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
  if (state.invitedNewUsers >= INVITE_TARGET) {
    set.add(INVITE_SKIN_ID);
  }
  if (state.redeemedCodes.includes('888168')) {
    for (const id of ALL_SKIN_IDS) set.add(id);
  }
  return Array.from(set);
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
    clearedCount: 0,
    goldFrames: 0,
    globalBestChain: 0,
    unlockedSkins: ['warm_wood'],
    equippedSkinId: 'warm_wood',
    skinCheckInDates: [],
    invitedNewUsers: 0,
    invitedBy: '',
    redeemedCodes: [],
    ftueCompleted: false
  };
}

function mergeIntoUser(baseUser, incomingSave, nowMs, opts = {}) {
  const next = { ...baseUser };
  if (incomingSave && typeof incomingSave === 'object') {
    next.clearedLevels = mergeClearedLevels(baseUser.clearedLevels, incomingSave.clearedLevels);
    const stats = countStats(next.clearedLevels);
    next.clearedCount = stats.clearedCount;
    next.goldFrames = stats.goldFrames;
    const maxKnownLevel = Math.max(
      50,
      Number(baseUser.highestUnlockedLevel) || 1,
      Number(incomingSave.highestUnlockedLevel) || 1
    );
    next.highestUnlockedLevel = Math.max(
      1,
      Number(baseUser.highestUnlockedLevel) || 1,
      Number(incomingSave.highestUnlockedLevel) || 1,
      Math.min(maxKnownLevel, stats.clearedCount + 1)
    );
    const inCur = Number(incomingSave.currentLevelId);
    if (Number.isInteger(inCur) && inCur >= 1 && inCur <= 200) {
      next.currentLevelId = inCur;
    }
    next.globalBestChain = Math.max(
      Number(baseUser.globalBestChain) || 0,
      Number(incomingSave.globalBestChain) || 0
    );
    next.ftueCompleted = Boolean(baseUser.ftueCompleted || incomingSave.ftueCompleted);

    // Keep server-authoritative invitedNewUsers & skinCheckInDates; merge offline redeemed 888168 safely
    const inCodes = sanitizeCodes(incomingSave.redeemedCodes);
    const mergedCodes = new Set(sanitizeCodes(baseUser.redeemedCodes));
    for (const c of inCodes) {
      if (BUILTIN_REDEEM_CODES[c]) mergedCodes.add(c);
    }
    next.redeemedCodes = Array.from(mergedCodes);

    // Offline check-ins made before cloud existed (capped to <= today in Beijing time)
    const todayKey = getBeijingDateKey(nowMs);
    const mergedDates = new Set(sanitizeDates(baseUser.skinCheckInDates));
    for (const d of sanitizeDates(incomingSave.skinCheckInDates)) {
      if (d <= todayKey) mergedDates.add(d);
    }
    next.skinCheckInDates = Array.from(mergedDates).sort();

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
    const stats = countStats(next.clearedLevels);
    next.clearedCount = stats.clearedCount;
    next.goldFrames = stats.goldFrames;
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
 *   getInvite(inviteeId: string): Promise<any | null>;
 *   putInvite(inviteeId: string, doc: any): Promise<void>;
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

  // 1) LOGIN + CROSS-DEVICE MERGE + STRICT NEW-USER INVITE ATTRIBUTION
  if (action === 'login') {
    const existing = await store.getUser(openid);
    const isNewUser = !existing;
    let user = existing ? { ...existing } : makeDefaultUser(openid, nowMs);
    user = mergeIntoUser(user, event.localSave, nowMs, { preferServerEquipped: !isNewUser });

    let invitedRecorded = false;
    const rawInviter = typeof event.inviterOpenId === 'string' ? event.inviterOpenId.trim() : '';
    // STRICT RULE: Only a brand-new user (never existed in users DB before) with a valid different inviter counts!
    if (isNewUser && rawInviter && rawInviter !== openid) {
      const inviterDoc = await store.getUser(rawInviter);
      const alreadyInvited = await store.getInvite(openid);
      if (inviterDoc && !alreadyInvited) {
        await store.putInvite(openid, {
          _id: openid,
          inviterOpenId: rawInviter,
          skinId: INVITE_SKIN_ID,
          createdAt: nowMs
        });
        const nextInviter = { ...inviterDoc };
        nextInviter.invitedNewUsers = (Number(nextInviter.invitedNewUsers) || 0) + 1;
        nextInviter.unlockedSkins = computeAuthoritativeSkins(nextInviter.unlockedSkins, null, nextInviter);
        nextInviter.updatedAt = nowMs;
        await store.putUser(rawInviter, nextInviter);

        user.invitedBy = rawInviter;
        invitedRecorded = true;
      }
    }

    await store.putUser(openid, user);
    return {
      ok: true,
      openId: openid,
      isNewUser,
      invitedRecorded,
      serverDateKey,
      user
    };
  }

  // Ensure user record exists for all subsequent actions
  let user = await store.getUser(openid);
  if (!user) {
    user = makeDefaultUser(openid, nowMs);
  }

  // 2) REFRESH PROFILE (e.g., check if an invited new friend has joined!)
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

  // 7) REDEEM CODE (Admin test code "888168" unlocks ALL skins + optional DB codes)
  if (action === 'redeemCode') {
    const code = String(event.code || '').trim().toUpperCase();
    if (!code) {
      return { ok: false, reason: 'EMPTY_CODE', message: '请输入兑换码' };
    }
    let reward = BUILTIN_REDEEM_CODES[code] || null;
    if (!reward && store.getDynamicCode) {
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

    const codes = sanitizeCodes(user.redeemedCodes);
    const alreadyRedeemed = codes.includes(code);
    if (!alreadyRedeemed) codes.push(code);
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
      alreadyRedeemed,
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
      const nick = sanitizeNickname(u.nickname) || (isMe ? '我（当前画师）' : `画师${uid.slice(-4)}`);
      return {
        id: uid,
        name: nick,
        avatarColor: isMe ? '#e67e22' : palette[idx % palette.length],
        avatarLabel: nick.slice(0, 1) || '画',
        avatarUrl: sanitizeAvatarUrl(u.avatarUrl),
        clearedCount: Number(u.clearedCount) || 0,
        goldFrames: Number(u.goldFrames) || 0,
        bestChain: Number(u.globalBestChain) || 0,
        isMe,
        rank: idx + 1
      };
    });

    let myEntry = entries.find(e => e.isMe) || null;
    if (!myEntry) {
      const stats = countStats(user.clearedLevels);
      const myNick = sanitizeNickname(user.nickname) || '我（当前画师）';
      myEntry = {
        id: openid,
        name: myNick,
        avatarColor: '#e67e22',
        avatarLabel: myNick.slice(0, 1) || '我',
        avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
        clearedCount: stats.clearedCount,
        goldFrames: stats.goldFrames,
        bestChain: Number(user.globalBestChain) || 0,
        isMe: true,
        rank: entries.length + 1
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
  BUILTIN_REDEEM_CODES,
  getBeijingDateKey,
  mergeClearedLevels,
  handleGameApi
};
