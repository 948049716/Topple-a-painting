import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { CloudSyncService } from '../minigame/src/services/cloud-sync.js';
import { LEVEL_PACK_FILES, SKINS } from '../minigame/src/core/constants.js';
import { GameEngine } from '../minigame/src/core/engine.js';
import { buildLeaderboard } from '../minigame/src/core/leaderboard.js';
import { SaveManager } from '../minigame/src/core/save.js';

const require = createRequire(import.meta.url);
const gameApiCore = require('../cloudfunctions/gameApi/core.js');
const { handleGameApi, getBeijingDateKey, sanitizeDailyRecords, mergeDailyRecords } = gameApiCore;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = LEVEL_PACK_FILES.flatMap(rel =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'minigame', rel), 'utf8'))
);

/** In-memory CloudBase database simulator for deterministic backend testing. */
function createMemoryCloudDB() {
  /** @type {Map<string, any>} */
  const users = new Map();
  /** @type {Map<string, any>} */
  const dynamicCodes = new Map();

  /**
   * @param {string} openid
   * @param {number} [nowMs]
   */
  function makeStore(openid, nowMs = Date.now()) {
    return {
      openid,
      nowMs,
      async getUser(id) {
        const doc = users.get(id);
        return doc ? JSON.parse(JSON.stringify(doc)) : null;
      },
      async putUser(id, doc) {
        users.set(id, JSON.parse(JSON.stringify(doc)));
      },
      async listUsersBy(tab, limit) {
        const all = Array.from(users.values()).map(d => JSON.parse(JSON.stringify(d)));
        all.sort((a, b) => {
          if (tab === 'chain') {
            if ((b.globalBestChain || 0) !== (a.globalBestChain || 0)) return (b.globalBestChain || 0) - (a.globalBestChain || 0);
            if ((b.clearedCount || 0) !== (a.clearedCount || 0)) return (b.clearedCount || 0) - (a.clearedCount || 0);
            return (b.goldFrames || 0) - (a.goldFrames || 0);
          }
          if ((b.clearedCount || 0) !== (a.clearedCount || 0)) return (b.clearedCount || 0) - (a.clearedCount || 0);
          if ((b.goldFrames || 0) !== (a.goldFrames || 0)) return (b.goldFrames || 0) - (a.goldFrames || 0);
          return (b.globalBestChain || 0) - (a.globalBestChain || 0);
        });
        return all.slice(0, limit);
      },
      async countBetterUsers(tab, me) {
        let count = 0;
        for (const u of users.values()) {
          const uc = u.clearedCount || 0;
          const ug = u.goldFrames || 0;
          const ub = u.globalBestChain || 0;
          if (tab === 'chain') {
            if (ub > me.globalBestChain || (ub === me.globalBestChain && (uc > me.clearedCount || (uc === me.clearedCount && ug > me.goldFrames)))) {
              count++;
            }
          } else {
            if (uc > me.clearedCount || (uc === me.clearedCount && (ug > me.goldFrames || (ug === me.goldFrames && ub > me.globalBestChain)))) {
              count++;
            }
          }
        }
        return count;
      },
      async getDynamicCode(code) {
        return dynamicCodes.get(code) || null;
      }
    };
  }

  return { users, dynamicCodes, makeStore };
}

function makeClientEnv(db, openid, clockRef) {
  const storage = new Map();
  const platform = {
    name: /** @type {const} */ ('wx'),
    readStorage(k) { return storage.has(k) ? storage.get(k) : null; },
    writeStorage(k, v) { storage.set(k, v); },
    initCloud() { return true; },
    async callCloudFunction(_name, data) {
      return handleGameApi(db.makeStore(openid, clockRef.now), data);
    },
    async loadImage(_url) { return null; }
  };
  const save = new SaveManager(platform);
  save.load();
  const engine = new GameEngine(LEVELS, save);
  const cloudSync = new CloudSyncService(/** @type {any} */ (platform), engine, save);
  return { platform, save, engine, cloudSync, storage };
}

test('Cloud C01: bamboo_panda is granted server-side only by clearing Lv.30 — invite params are ignored & never rewarded', async () => {
  const db = createMemoryCloudDB();
  const now = Date.UTC(2026, 10, 29, 8, 0, 0);

  // 1) Player A registers; a legacy `inviterOpenId` param from an old share card must be ignored entirely
  const resA = await handleGameApi(db.makeStore('user_A', now), { action: 'login' });
  assert.equal(resA.ok, true);
  assert.equal(resA.isNewUser, true);
  assert.equal(resA.user.unlockedSkins.includes('bamboo_panda'), false);

  const resC = await handleGameApi(db.makeStore('user_C', now + 1000), { action: 'login', inviterOpenId: 'user_A' });
  assert.equal(resC.ok, true);
  assert.equal('invitedRecorded' in resC, false);
  assert.equal('invitedBy' in resC.user, false);
  const checkA = await handleGameApi(db.makeStore('user_A', now + 2000), { action: 'refreshProfile' });
  assert.equal(checkA.user.unlockedSkins.includes('bamboo_panda'), false, 'Inviting a friend must NEVER unlock any reward');
  assert.equal('invitedNewUsers' in checkA.user, false);

  // 2) Client cannot forge bamboo_panda via unlockedSkins without clearing Lv.30
  const forged = await handleGameApi(db.makeStore('user_A', now + 3000), {
    action: 'syncSave',
    save: { unlockedSkins: ['warm_wood', 'bamboo_panda'], clearedLevels: { 1: { bestChain: 3, perfect: true, bestPushes: 1 } } }
  });
  assert.equal(forged.user.unlockedSkins.includes('bamboo_panda'), false);

  // 3) Clearing Lv.30 grants bamboo_panda authoritatively
  /** @type {Record<number, { bestChain: number; perfect: boolean; bestPushes: number }>} */
  const cleared = {};
  for (let id = 1; id <= 30; id++) cleared[id] = { bestChain: 5, perfect: true, bestPushes: 1 };
  const synced = await handleGameApi(db.makeStore('user_A', now + 4000), { action: 'syncSave', save: { clearedLevels: cleared } });
  assert.equal(synced.user.unlockedSkins.includes('bamboo_panda'), true);
});

test('Cloud C02: cross-device save sync performs monotonic union merge across fresh & returning devices', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 10, 29, 9, 0, 0) };

  // Device 1 plays and clears levels 1 & 2, claims free whale skin, updates WeChat profile
  const dev1 = makeClientEnv(db, 'user_sync', clock);
  assert.equal(await dev1.cloudSync.initAndLogin(), true);
  for (const id of [1, 2]) {
    dev1.engine.loadLevelById(id, false);
    const lv = dev1.engine.currentLevel();
    for (const [y, x, d] of lv.def.sol) {
      dev1.engine.pushCell(y * lv.W + x, d);
      dev1.engine.completeCascade();
    }
  }
  await dev1.cloudSync.claimFreeSkin('starlight_whale');
  await dev1.cloudSync.updateProfile({ nickname: '星海画师', avatarUrl: 'https://thirdwx.qlogo.cn/avatar/1.png' });
  await dev1.cloudSync.syncSaveNow();

  // Brand-new Device 2 (empty local storage) logs in with same openId
  const dev2 = makeClientEnv(db, 'user_sync', clock);
  assert.equal(dev2.save.countCleared(), 0);
  assert.equal(await dev2.cloudSync.initAndLogin(), true);

  assert.equal(dev2.save.countCleared(), 2, 'Device 2 must restore cleared levels 1 & 2');
  assert.equal(dev2.save.data.highestUnlockedLevel, 3);
  assert.equal(dev2.save.isSkinUnlocked('starlight_whale'), true);
  assert.equal(dev2.save.data.equippedSkinId, 'starlight_whale');
  assert.equal(dev2.save.data.profile.nickname, '星海画师');
  assert.equal(dev2.save.data.profile.avatarUrl, 'https://thirdwx.qlogo.cn/avatar/1.png');

  // Device 2 clears level 3 -> syncs back -> Device 1 pulls level 3 cleanly without losing anything
  dev2.engine.loadLevelById(3, false);
  const lv3 = dev2.engine.currentLevel();
  for (const [y, x, d] of lv3.def.sol) {
    dev2.engine.pushCell(y * lv3.W + x, d);
    dev2.engine.completeCascade();
  }
  await dev2.cloudSync.syncSaveNow();

  await dev1.cloudSync.refreshProfile(true);
  assert.equal(dev1.save.countCleared(), 3);
  assert.equal(dev1.save.data.highestUnlockedLevel, 4);
});

test('Cloud C03: server-authoritative Beijing-time check-in prevents same-day duplicates and unlocks sakura_cat on day 3', async () => {
  const db = createMemoryCloudDB();
  // 2026-11-29 17:00 UTC === 2026-11-30 01:00 Beijing Time (UTC+8)
  const day1Ms = Date.UTC(2026, 10, 29, 17, 0, 0);
  assert.equal(getBeijingDateKey(day1Ms), '2026-11-30');

  const clock = { now: day1Ms };
  const client = makeClientEnv(db, 'user_checkin', clock);
  await client.cloudSync.initAndLogin();

  const c1 = await client.cloudSync.checkIn();
  assert.equal(c1.ok, true);
  assert.equal(c1.count, 1);
  assert.equal(c1.unlocked, false);

  // Same Beijing day 5 hours later -> rejected
  clock.now = day1Ms + 5 * 3600 * 1000;
  const c1Dup = await client.cloudSync.checkIn();
  assert.equal(c1Dup.ok, false);
  assert.equal(c1Dup.reason, 'ALREADY_CHECKED_TODAY');
  assert.equal(client.save.getCheckInCount(), 1);

  // Day 2 & Day 3
  clock.now = day1Ms + 24 * 3600 * 1000;
  const c2 = await client.cloudSync.checkIn();
  assert.equal(c2.ok, true);
  assert.equal(c2.count, 2);
  assert.equal(client.save.isSkinUnlocked('sakura_cat'), false);

  clock.now = day1Ms + 48 * 3600 * 1000;
  const c3 = await client.cloudSync.checkIn();
  assert.equal(c3.ok, true);
  assert.equal(c3.count, 3);
  assert.equal(c3.unlocked, true);
  assert.equal(client.save.isSkinUnlocked('sakura_cat'), true);
  assert.equal(client.save.data.equippedSkinId, 'sakura_cat');
});

test('Cloud C04: redeem codes are verified ONLY server-side via `redeem_codes`; no hard-coded or offline codes exist', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 10, 29, 12, 0, 0) };
  const online = makeClientEnv(db, 'admin_tester', clock);
  await online.cloudSync.initAndLogin();
  assert.deepEqual(online.save.data.unlockedSkins, ['warm_wood']);

  // The formerly leaked built-in code must be dead, and the engine must expose no local redeem path
  const leaked = await online.cloudSync.redeemCode('888168');
  assert.equal(leaked.ok, false);
  assert.equal(typeof (/** @type {any} */ (online.engine)).redeemCode, 'undefined');
  assert.deepEqual(online.save.data.unlockedSkins, ['warm_wood']);

  // Codes configured in the `redeem_codes` collection work (case/whitespace-insensitive)
  db.dynamicCodes.set('SPRING2027', { _id: 'SPRING2027', type: 'unlock_all_skins', rewardDesc: '已解锁全部皮肤' });
  db.dynamicCodes.set('OFF2027', { _id: 'OFF2027', type: 'unlock_all_skins', enabled: false });
  const disabled = await online.cloudSync.redeemCode('off2027');
  assert.equal(disabled.ok, false);
  const good = await online.cloudSync.redeemCode(' spring2027 ');
  assert.equal(good.ok, true);
  for (const s of SKINS) {
    assert.equal(online.save.isSkinUnlocked(s.id), true, `Server redeem must unlock ${s.id}`);
  }
  assert.equal(online.save.data.redeemedCodes.includes('SPRING2027'), true);

  // Clients cannot inject redeemed codes through syncSave
  const other = await handleGameApi(db.makeStore('cheater', clock.now), {
    action: 'login',
    localSave: { redeemedCodes: ['SPRING2027', '888168'], unlockedSkins: ['warm_wood', 'starlight_whale', 'sakura_cat', 'bamboo_panda'] }
  });
  assert.deepEqual(other.user.redeemedCodes, []);
  assert.equal(other.user.unlockedSkins.includes('sakura_cat'), false);
  assert.equal(other.user.unlockedSkins.includes('bamboo_panda'), false);

  // Offline: redeeming is refused (no local fallback)
  const offlineStorage = new Map();
  const offlinePlatform = {
    name: /** @type {const} */ ('web'),
    readStorage(k) { return offlineStorage.has(k) ? offlineStorage.get(k) : null; },
    writeStorage(k, v) { offlineStorage.set(k, v); }
  };
  const sm = new SaveManager(offlinePlatform);
  sm.load();
  const eng = new GameEngine(LEVELS, sm);
  const cs = new CloudSyncService(/** @type {any} */ (offlinePlatform), eng, sm);
  assert.equal(await cs.initAndLogin(), false);
  const off = await cs.redeemCode('SPRING2027');
  assert.equal(off.ok, false);
  assert.deepEqual(sm.data.unlockedSkins, ['warm_wood']);
});

test('Cloud C05: global cloud leaderboard sorts real players with avatars & nicknames across progress and chain tabs', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 10, 29, 14, 0, 0) };

  const p1 = makeClientEnv(db, 'player_1', clock);
  const p2 = makeClientEnv(db, 'player_2', clock);

  await p1.cloudSync.initAndLogin();
  await p2.cloudSync.initAndLogin();

  await p1.cloudSync.updateProfile({ nickname: '樱花猫猫', avatarUrl: 'https://thirdwx.qlogo.cn/cat.png' });
  await p2.cloudSync.updateProfile({ nickname: '竹林大侠', avatarUrl: 'https://thirdwx.qlogo.cn/panda.png' });

  // Player 1 clears 3 levels, max chain 20
  p1.save.data.clearedLevels = {
    1: { bestChain: 18, perfect: true, bestPushes: 1 },
    2: { bestChain: 20, perfect: true, bestPushes: 1 },
    3: { bestChain: 19, perfect: true, bestPushes: 2 }
  };
  p1.save.data.globalBestChain = 20;
  await p1.cloudSync.syncSaveNow();

  // Player 2 clears 1 level, huge chain 74
  p2.save.data.clearedLevels = {
    15: { bestChain: 74, perfect: true, bestPushes: 1 }
  };
  p2.save.data.globalBestChain = 74;
  await p2.cloudSync.syncSaveNow();

  const progCloud = await p2.cloudSync.fetchLeaderboard('progress', true);
  assert.ok(progCloud);
  assert.equal(progCloud.entries[0].name, '樱花猫猫');
  assert.equal(progCloud.entries[0].avatarUrl, 'https://thirdwx.qlogo.cn/cat.png');
  assert.equal(progCloud.entries[1].name, '竹林大侠');
  assert.equal(progCloud.entries[1].isMe, true);
  // Privacy: raw WeChat OPENIDs must NEVER appear in public leaderboard entries
  for (const e of progCloud.entries) {
    assert.notEqual(e.id, 'player_1');
    assert.notEqual(e.id, 'player_2');
    assert.match(e.id, /^p_[0-9a-f]{12}$/);
  }

  const builtProg = buildLeaderboard(p2.save, 'progress', progCloud);
  assert.equal(builtProg.isCloud, true);
  assert.equal(builtProg.myEntry.rank, 2);
  assert.match(builtProg.nextTargetHint, /樱花猫猫/);

  const chainCloud = await p2.cloudSync.fetchLeaderboard('chain', true);
  assert.ok(chainCloud);
  assert.equal(chainCloud.entries[0].name, '竹林大侠');
  assert.equal(chainCloud.entries[0].bestChain, 74);
  assert.equal(chainCloud.entries[0].isMe, true);

  const builtChain = buildLeaderboard(p2.save, 'chain', chainCloud);
  assert.equal(builtChain.isCloud, true);
  assert.equal(builtChain.myEntry.rank, 1);
});

test('Cloud C06: leaderboard loading state suppresses fake benchmark flash before first cloud fetch and preserves stale data across profile/save sync', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 10, 29, 15, 0, 0) };
  const client = makeClientEnv(db, 'player_loading', clock);

  await client.cloudSync.initAndLogin();
  // Before fetchLeaderboard has resolved, cloud is connected so UI must show loading instead of flashing bots
  assert.equal(client.cloudSync.getLeaderboardData('progress'), null);
  assert.equal(client.cloudSync.isLeaderboardLoading('progress'), true);
  assert.equal(client.cloudSync.isLeaderboardLoading('chain'), true);

  await client.cloudSync.fetchLeaderboard('progress');
  assert.equal(client.cloudSync.isLeaderboardLoading('progress'), false);
  assert.ok(client.cloudSync.getLeaderboardData('progress'));
  // Chain tab still not fetched yet -> stays in loading state until fetched (zero bot flash!)
  assert.equal(client.cloudSync.isLeaderboardLoading('chain'), true);

  // Updating profile marks cached leaderboard stale (fetchedAt = 0) WITHOUT clearing entries to null
  await client.cloudSync.updateProfile({ nickname: '治愈画师' });
  const cachedAfterProfile = client.cloudSync.getLeaderboardData('progress');
  assert.ok(cachedAfterProfile, 'Profile update must preserve cached entries (stale-while-revalidate)');
  assert.equal(cachedAfterProfile.fetchedAt, 0);
  assert.equal(client.cloudSync.isLeaderboardLoading('progress'), false);

  // Offline environment immediately reports not-loading so local benchmarks remain available
  const offStorage = new Map();
  const offPlatform = {
    name: /** @type {const} */ ('web'),
    readStorage(k) { return offStorage.has(k) ? offStorage.get(k) : null; },
    writeStorage(k, v) { offStorage.set(k, v); }
  };
  const sm = new SaveManager(offPlatform);
  sm.load();
  const eng = new GameEngine(LEVELS, sm);
  const offCloud = new CloudSyncService(/** @type {any} */ (offPlatform), eng, sm);
  await offCloud.initAndLogin();
  assert.equal(offCloud.isLeaderboardLoading('progress'), false);
});

test('Cloud C07: server-only check-in rejects offline/forged dates, clamps leaderboard anti-cheat bounds, computes exact rank > 50, and matches client constants', async () => {
  const db = createMemoryCloudDB();
  const now = Date.UTC(2026, 10, 29, 16, 0, 0);

  // 1) Client <-> Server constants strictly match
  assert.deepEqual(gameApiCore.ALL_SKIN_IDS, SKINS.map(s => s.id));
  const checkinSkin = SKINS.find(s => s.unlockType === 'checkin');
  const levelSkin = SKINS.find(s => s.unlockType === 'level_clear');
  const freeSkin = SKINS.find(s => s.unlockType === 'free_gift');
  assert.equal(gameApiCore.CHECKIN_SKIN_ID, checkinSkin?.id);
  assert.equal(gameApiCore.CHECKIN_TARGET, checkinSkin?.unlockTarget);
  assert.equal(gameApiCore.LEVEL_CLEAR_SKIN_ID, levelSkin?.id);
  assert.equal(gameApiCore.LEVEL_CLEAR_TARGET, levelSkin?.unlockTarget);
  assert.equal(gameApiCore.FREE_GIFT_SKIN_ID, freeSkin?.id);
  assert.equal(gameApiCore.MAX_LEVEL_ID, LEVELS.length);
  const maxTiles = Math.max(...LEVELS.map(lv => lv.art.join('').replace(/\./g, '').length));
  assert.equal(gameApiCore.MAX_SINGLE_PUSH_CHAIN, maxTiles);

  // 2) Offline check-in is refused and GameEngine exposes no local check-in method
  const offStorage = new Map();
  const offPlatform = {
    name: /** @type {const} */ ('web'),
    readStorage(k) { return offStorage.has(k) ? offStorage.get(k) : null; },
    writeStorage(k, v) { offStorage.set(k, v); }
  };
  const sm = new SaveManager(offPlatform);
  sm.load();
  const eng = new GameEngine(LEVELS, sm);
  assert.equal(typeof (/** @type {any} */ (eng)).checkInForSkin, 'undefined', 'Offline check-in method must not exist');
  const offCloud = new CloudSyncService(/** @type {any} */ (offPlatform), eng, sm);
  const offCheck = await offCloud.checkIn();
  assert.equal(offCheck.ok, false);
  assert.equal(offCheck.reason, 'OFFLINE');
  assert.equal(sm.getCheckInCount(), 0);
  assert.equal(sm.isSkinUnlocked('sakura_cat'), false);

  // 3) Forged check-in dates, out-of-range level IDs (>100), and absurd chains (>112) are rejected/clamped
  const forged = await handleGameApi(db.makeStore('cheater_99', now), {
    action: 'login',
    localSave: {
      skinCheckInDates: ['2026-11-27', '2026-11-28', '2026-11-29'],
      highestUnlockedLevel: 199,
      globalBestChain: 999999,
      clearedLevels: {
        1: { bestChain: 5000, perfect: true, bestPushes: 1 },
        101: { bestChain: 50, perfect: true, bestPushes: 1 },
        180: { bestChain: 80, perfect: true, bestPushes: 1 }
      }
    }
  });
  assert.deepEqual(forged.user.skinCheckInDates, [], 'Server must ignore client-supplied skinCheckInDates');
  assert.equal(forged.user.unlockedSkins.includes('sakura_cat'), false);
  assert.equal(forged.user.clearedCount, 1, 'Levels beyond MAX_LEVEL_ID (100) must be dropped');
  assert.equal(forged.user.clearedLevels[1].bestChain, gameApiCore.MAX_SINGLE_PUSH_CHAIN);
  assert.equal(forged.user.globalBestChain, gameApiCore.MAX_SINGLE_PUSH_CHAIN);
  assert.equal(forged.user.highestUnlockedLevel, 2);

  // 4) Exact rank outside Top 50 (e.g. 15 better users when querying limit=10)
  for (let i = 1; i <= 15; i++) {
    await handleGameApi(db.makeStore(`top_user_${i}`, now + i), {
      action: 'syncSave',
      save: {
        clearedLevels: {
          1: { bestChain: 22, perfect: true, bestPushes: 1 },
          2: { bestChain: 27, perfect: true, bestPushes: 2 }
        },
        globalBestChain: 27
      }
    });
  }
  await handleGameApi(db.makeStore('rookie_user', now + 100), { action: 'login' });
  const lb = await handleGameApi(db.makeStore('rookie_user', now + 101), { action: 'getLeaderboard', tab: 'progress', limit: 10 });
  assert.equal(lb.entries.length, 10);
  assert.equal(lb.myEntry.isMe, true);
  assert.equal(lb.myEntry.rank, 17, 'Exact rank must count all better users (15 + cheater_99 + 1 = 17), not entries.length + 1');
  assert.notEqual(lb.myEntry.id, 'rookie_user');
});

test('Cloud C07: Daily Challenge records merge monotonically across devices and sanitize forged payloads', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 11, 2, 6, 0, 0) }; // 2026-12-02 Beijing

  const devA = makeClientEnv(db, 'daily_painter', clock);
  devA.save.recordDailyClear('2026-12-01', 42, 2, 60, false);
  await devA.cloudSync.initAndLogin();

  const devB = makeClientEnv(db, 'daily_painter', clock);
  devB.save.recordDailyClear('2026-12-01', 42, 1, 88, true);
  devB.save.recordDailyClear('2026-12-02', 75, 1, 120, true);
  await devB.cloudSync.initAndLogin();

  // Device B has merged best of 2026-12-01 + 2026-12-02
  assert.equal(devB.save.data.dailyRecords['2026-12-01'].perfect, true);
  assert.equal(devB.save.data.dailyRecords['2026-12-01'].bestPushes, 1);
  assert.equal(devB.save.data.dailyRecords['2026-12-01'].bestChain, 88);
  assert.equal(devB.save.data.dailyRecords['2026-12-02'].levelId, 75);

  // Device A refreshes and receives union from cloud
  await devA.cloudSync.refreshProfile(true);
  assert.equal(devA.save.hasCompletedDaily('2026-12-02'), true);
  assert.equal(devA.save.data.dailyRecords['2026-12-01'].perfect, true);
  assert.equal(devA.save.data.dailyRecords['2026-12-01'].bestPushes, 1);

  // Server sanitizes forged date keys and absurd chains in dailyRecords
  const forged = await handleGameApi(db.makeStore('daily_cheater', clock.now), {
    action: 'login',
    localSave: {
      dailyRecords: {
        'bad-date': { levelId: 5, bestPushes: 1, bestChain: 10, perfect: true },
        '2026-12-02': { levelId: 500, bestPushes: 0, bestChain: 99999, perfect: true },
        '2026-12-01': { levelId: 12, bestPushes: 0, bestChain: 99999, perfect: true }
      }
    }
  });
  assert.equal(forged.user.dailyRecords['bad-date'], undefined);
  assert.equal(forged.user.dailyRecords['2026-12-02'], undefined, 'Out-of-range levelId must be dropped');
  assert.equal(forged.user.dailyRecords['2026-12-01'].bestPushes, 1);
  assert.equal(forged.user.dailyRecords['2026-12-01'].bestChain, gameApiCore.MAX_SINGLE_PUSH_CHAIN);
});

test('Cloud C08: redeemCode enforces expiresAt (timestamp & YYYY-MM-DD) and rejects duplicate redemptions without DB writes', async () => {
  const db = createMemoryCloudDB();
  // 2026-12-02 14:00:00 Beijing Time
  const now = Date.UTC(2026, 11, 2, 6, 0, 0);
  assert.equal(getBeijingDateKey(now), '2026-12-02');

  let putUserCalls = 0;
  function makeTrackedStore(openid, nowMs = now) {
    const base = db.makeStore(openid, nowMs);
    return {
      ...base,
      async putUser(id, doc) {
        putUserCalls++;
        return base.putUser(id, doc);
      }
    };
  }

  db.dynamicCodes.set('EXP_TS_PAST', { _id: 'EXP_TS_PAST', type: 'unlock_all_skins', expiresAt: now - 1 });
  db.dynamicCodes.set('EXP_TS_EDGE', { _id: 'EXP_TS_EDGE', type: 'unlock_skins', unlockSkins: ['starlight_whale'], expiresAt: now });
  db.dynamicCodes.set('EXP_DATE_PAST', { _id: 'EXP_DATE_PAST', type: 'unlock_all_skins', expiresAt: '2026-12-01' });
  db.dynamicCodes.set('EXP_DATE_TODAY', { _id: 'EXP_DATE_TODAY', type: 'unlock_skins', unlockSkins: ['sakura_cat'], expiresAt: '2026-12-02' });

  await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'login' });
  putUserCalls = 0;

  // 1) Expired numeric timestamp -> EXPIRED_CODE, zero DB writes
  const expTs = await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'redeemCode', code: 'EXP_TS_PAST' });
  assert.equal(expTs.ok, false);
  assert.equal(expTs.reason, 'EXPIRED_CODE');
  assert.equal(expTs.message, '该兑换码已过期');
  assert.equal(putUserCalls, 0);

  // 2) Expired YYYY-MM-DD date string -> EXPIRED_CODE, zero DB writes
  const expDate = await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'redeemCode', code: 'EXP_DATE_PAST' });
  assert.equal(expDate.ok, false);
  assert.equal(expDate.reason, 'EXPIRED_CODE');
  assert.equal(expDate.message, '该兑换码已过期');
  assert.equal(putUserCalls, 0);

  // 3) Valid exact-boundary numeric expiresAt (nowMs === expiresAt) succeeds
  const okTs = await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'redeemCode', code: 'EXP_TS_EDGE' });
  assert.equal(okTs.ok, true);
  assert.equal(okTs.alreadyRedeemed, false);
  assert.equal(okTs.unlockedSkins.includes('starlight_whale'), true);
  assert.equal(putUserCalls, 1);

  // 4) Valid exact-boundary YYYY-MM-DD expiresAt (serverDateKey === expiresAt) succeeds
  const okDate = await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'redeemCode', code: 'EXP_DATE_TODAY' });
  assert.equal(okDate.ok, true);
  assert.equal(okDate.unlockedSkins.includes('sakura_cat'), true);
  assert.equal(putUserCalls, 2);

  // 5) Duplicate redemption returns ok: false, ALREADY_REDEEMED and does NOT invoke putUser
  putUserCalls = 0;
  const dup = await handleGameApi(makeTrackedStore('redeemer_1', now), { action: 'redeemCode', code: 'exp_date_today' });
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'ALREADY_REDEEMED');
  assert.equal(dup.alreadyRedeemed, true);
  assert.equal(dup.message, '你已兑换过该礼包码');
  assert.equal(dup.serverDateKey, '2026-12-02');
  assert.ok(dup.user);
  assert.equal(putUserCalls, 0, 'Duplicate redeemCode must NOT call store.putUser()');

  // 6) Client CloudSyncService surfaces backend error messages cleanly
  const clock = { now };
  const client = makeClientEnv(db, 'redeemer_1', clock);
  await client.cloudSync.initAndLogin();
  const cExp = await client.cloudSync.redeemCode('EXP_DATE_PAST');
  assert.equal(cExp.ok, false);
  assert.equal(cExp.message, '该兑换码已过期');
  const cDup = await client.cloudSync.redeemCode('EXP_DATE_TODAY');
  assert.equal(cDup.ok, false);
  assert.equal(cDup.message, '你已兑换过该礼包码');
});

test('Cloud C09: sanitizeDailyRecords rejects pre-2025 / far-future dates and caps retained entries at 1000 most recent keys', async () => {
  const sample = { levelId: 10, bestPushes: 1, bestChain: 24, perfect: true, completedAt: 1700000000000 };

  // 1) Lower (< 2025-01-01) and upper (> maxDateKey) date bounds
  const bounded = sanitizeDailyRecords({
    '1999-12-31': sample,
    '2024-12-31': sample,
    '2025-01-01': sample,
    '2026-12-02': sample,
    '2026-12-03': sample,
    '2026-12-04': sample,
    '2099-01-01': sample
  }, '2026-12-03');
  assert.deepEqual(Object.keys(bounded).sort(), ['2025-01-01', '2026-12-02', '2026-12-03']);

  // 2) Cap at 1000 keys, keeping the most recent 1000 dates
  /** @type {Record<string, any>} */
  const bloated = {};
  const startUtc = Date.UTC(2025, 0, 1, 0, 0, 0);
  /** @type {string[]} */
  const allKeys = [];
  for (let i = 0; i < 1200; i++) {
    const key = getBeijingDateKey(startUtc + i * 86400000);
    allKeys.push(key);
    bloated[key] = { ...sample, levelId: (i % 100) + 1 };
  }
  const capped = sanitizeDailyRecords(bloated, '2028-12-31');
  const keptKeys = Object.keys(capped).sort();
  assert.equal(keptKeys.length, 1000);
  assert.equal(keptKeys[0], allKeys[200], 'Oldest 200 entries must be evicted');
  assert.equal(keptKeys[999], allKeys[1199], 'Newest entry must be preserved');

  // 3) mergeDailyRecords also enforces 1000-key cap across disjoint sets
  /** @type {Record<string, any>} */
  const partA = {};
  /** @type {Record<string, any>} */
  const partB = {};
  for (let i = 0; i < 600; i++) partA[allKeys[i]] = sample;
  for (let i = 600; i < 1200; i++) partB[allKeys[i]] = sample;
  const merged = mergeDailyRecords(partA, partB, '2028-12-31');
  assert.equal(Object.keys(merged).length, 1000);
  assert.equal(merged[allKeys[0]], undefined);
  assert.ok(merged[allKeys[1199]]);

  // 4) End-to-end syncSave passes maxDateKey = getBeijingDateKey(nowMs + 86400000)
  const db = createMemoryCloudDB();
  const nowMs = Date.UTC(2028, 5, 1, 6, 0, 0); // 2028-06-01 Beijing -> maxDateKey = 2028-06-02
  const payload = {
    ...bloated,
    '2024-12-31': sample,
    '2028-06-02': sample, // +1 day margin allowed
    '2028-06-03': sample  // +2 days future rejected
  };
  const synced = await handleGameApi(db.makeStore('daily_cap_user', nowMs), {
    action: 'syncSave',
    save: { dailyRecords: payload }
  });
  assert.equal(synced.ok, true);
  assert.equal(synced.user.dailyRecords['2024-12-31'], undefined);
  assert.equal(synced.user.dailyRecords['2028-06-03'], undefined);
  assert.ok(synced.user.dailyRecords['2028-06-02'], 'Tomorrow (+1d) margin should be permitted');
  assert.equal(Object.keys(synced.user.dailyRecords).length, 1000);
});

test('Cloud C10: CloudSyncService dirty sync flushes offline progress on refreshProfile, retries login, and retries failed avatars after 60s cooldown', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 11, 2, 8, 0, 0) };
  let networkOnline = false;
  /** @type {string[]} */
  const actionsCalled = [];
  let avatarAttempts = 0;
  let avatarMode = 'reject';
  const mockAvatarImg = /** @type {any} */ ({ width: 64, height: 64, tag: 'avatar' });

  const storage = new Map();
  const platform = {
    name: /** @type {const} */ ('wx'),
    readStorage(k) { return storage.has(k) ? storage.get(k) : null; },
    writeStorage(k, v) { storage.set(k, v); },
    initCloud() { return true; },
    async callCloudFunction(_name, data) {
      actionsCalled.push(String(data.action));
      if (!networkOnline) throw new Error('network offline');
      return handleGameApi(db.makeStore('offline_resilient', clock.now), data);
    },
    async loadImage(_url) {
      avatarAttempts++;
      if (avatarMode === 'reject') throw new Error('img timeout');
      if (avatarMode === 'null') return null;
      return mockAvatarImg;
    }
  };
  const save = new SaveManager(platform);
  save.load();
  const engine = new GameEngine(LEVELS, save);
  const cloudSync = new CloudSyncService(/** @type {any} */ (platform), engine, save);

  // 1) Initial boot fails offline -> ready=false, syncing=false, Beijing date fallback works
  assert.equal(await cloudSync.initAndLogin(), false);
  assert.equal(cloudSync.ready, false);
  assert.equal(cloudSync.syncing, false);
  assert.equal(cloudSync.getTodayDateKey(), getBeijingDateKey());

  // Clear level 1 offline -> scheduleSyncSave marks hasPendingSync=true; syncSaveNow fails offline
  engine.loadLevelById(1, false);
  const lv1 = engine.currentLevel();
  for (const [y, x, d] of lv1.def.sol) {
    engine.pushCell(y * lv1.W + x, d);
    engine.completeCascade();
  }
  cloudSync.scheduleSyncSave(5000);
  assert.equal(cloudSync.hasPendingSync, true);
  assert.equal(await cloudSync.syncSaveNow(), false);
  assert.equal(cloudSync.hasPendingSync, true);

  // 2) Network recovers -> refreshProfile() detects !ready && !syncing, retries initAndLogin(), uploads level 1
  networkOnline = true;
  actionsCalled.length = 0;
  assert.equal(await cloudSync.refreshProfile(), true);
  assert.equal(cloudSync.ready, true);
  assert.equal(cloudSync.hasPendingSync, false);
  assert.deepEqual(actionsCalled, ['login']);
  assert.equal(db.users.get('offline_resilient').clearedCount, 1);

  // 3) Network drops mid-session after ready=true; another device clears level 3 in cloud
  await handleGameApi(db.makeStore('offline_resilient', clock.now + 1000), {
    action: 'syncSave',
    save: { clearedLevels: { 3: { bestChain: 12, perfect: true, bestPushes: 1 } } }
  });
  networkOnline = false;
  engine.loadLevelById(2, false);
  const lv2 = engine.currentLevel();
  for (const [y, x, d] of lv2.def.sol) {
    engine.pushCell(y * lv2.W + x, d);
    engine.completeCascade();
  }
  cloudSync.scheduleSyncSave(5000);
  assert.equal(await cloudSync.syncSaveNow(), false);
  assert.equal(cloudSync.hasPendingSync, true);

  // Network recovers -> refreshProfile() flushes dirty local progress via syncSave (uploading lv2 & pulling lv3!)
  networkOnline = true;
  actionsCalled.length = 0;
  assert.equal(await cloudSync.refreshProfile(), true);
  assert.deepEqual(actionsCalled, ['syncSave']);
  assert.equal(cloudSync.hasPendingSync, false);
  assert.equal(save.countCleared(), 3, 'Local save must contain lv1, lv2 (uploaded) and lv3 (merged from cloud)');
  assert.equal(db.users.get('offline_resilient').clearedCount, 3, 'Cloud must contain offline lv2 clear');

  // flushPendingSync when clean is an immediate no-op returning true
  actionsCalled.length = 0;
  assert.equal(await cloudSync.flushPendingSync(), true);
  assert.deepEqual(actionsCalled, []);

  // 4) Failed avatar loads are tracked in avatarFailedAt and retried after 60,000 ms cooldown
  const realDateNow = Date.now;
  let mockNow = 1_000_000;
  Date.now = () => mockNow;
  try {
    const avatarUrl = 'https://thirdwx.qlogo.cn/retry-avatar.png';
    // Attempt 1: rejects
    assert.equal(cloudSync.getAvatarImage(avatarUrl), null);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(avatarAttempts, 1);
    assert.equal(cloudSync.avatarCache.has(avatarUrl), false, 'Failed load must not poison avatarCache with null');
    assert.equal(cloudSync.avatarFailedAt.get(avatarUrl), 1_000_000);

    // Within 60s cooldown -> skipped
    mockNow = 1_059_999;
    assert.equal(cloudSync.getAvatarImage(avatarUrl), null);
    assert.equal(avatarAttempts, 1, 'Must not retry avatar before 60,000 ms cooldown');

    // After 60s cooldown -> Attempt 2 resolves null -> records new failure timestamp
    mockNow = 1_060_000;
    avatarMode = 'null';
    assert.equal(cloudSync.getAvatarImage(avatarUrl), null);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(avatarAttempts, 2);
    assert.equal(cloudSync.avatarFailedAt.get(avatarUrl), 1_060_000);

    // After another 60s cooldown -> Attempt 3 succeeds and caches image
    mockNow = 1_120_000;
    avatarMode = 'ok';
    assert.equal(cloudSync.getAvatarImage(avatarUrl), null);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(avatarAttempts, 3);
    assert.equal(cloudSync.avatarFailedAt.has(avatarUrl), false);
    assert.equal(cloudSync.getAvatarImage(avatarUrl), mockAvatarImg);
  } finally {
    Date.now = realDateNow;
  }
});
