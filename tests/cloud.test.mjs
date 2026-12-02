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
const { handleGameApi, getBeijingDateKey } = gameApiCore;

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


