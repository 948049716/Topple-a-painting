import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { CloudSyncService } from '../minigame/src/core/cloud-sync.js';
import { LEVEL_PACK_FILES, SKINS } from '../minigame/src/core/constants.js';
import { GameEngine } from '../minigame/src/core/engine.js';
import { buildLeaderboard } from '../minigame/src/core/leaderboard.js';
import { SaveManager } from '../minigame/src/core/save.js';

const require = createRequire(import.meta.url);
const { handleGameApi, getBeijingDateKey } = require('../cloudfunctions/gameApi/core.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = LEVEL_PACK_FILES.flatMap(rel =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'minigame', rel), 'utf8'))
);

/** In-memory CloudBase database simulator for deterministic backend testing. */
function createMemoryCloudDB() {
  /** @type {Map<string, any>} */
  const users = new Map();
  /** @type {Map<string, any>} */
  const invites = new Map();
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
      async getInvite(inviteeId) {
        const doc = invites.get(inviteeId);
        return doc ? JSON.parse(JSON.stringify(doc)) : null;
      },
      async putInvite(inviteeId, doc) {
        invites.set(inviteeId, JSON.parse(JSON.stringify(doc)));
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
      async getDynamicCode(code) {
        return dynamicCodes.get(code) || null;
      }
    };
  }

  return { users, invites, dynamicCodes, makeStore };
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

test('Cloud C01: strict new-user invite rejects existing users & self-invites, unlocks bamboo_panda only for brand-new user', async () => {
  const db = createMemoryCloudDB();
  const now = Date.UTC(2026, 10, 29, 8, 0, 0);

  // 1) Player A registers
  const resA = await handleGameApi(db.makeStore('user_A', now), { action: 'login' });
  assert.equal(resA.ok, true);
  assert.equal(resA.isNewUser, true);
  assert.equal(resA.user.invitedNewUsers, 0);
  assert.equal(resA.user.unlockedSkins.includes('bamboo_panda'), false);

  // 2) Player A attempts self-invite -> MUST NOT credit
  const selfRes = await handleGameApi(db.makeStore('user_A', now + 1000), {
    action: 'login',
    inviterOpenId: 'user_A'
  });
  assert.equal(selfRes.invitedRecorded, false);
  assert.equal(selfRes.user.invitedNewUsers, 0);
  assert.equal(selfRes.user.unlockedSkins.includes('bamboo_panda'), false);

  // 3) Player B is ALREADY an existing user before clicking A's invite card
  const regB = await handleGameApi(db.makeStore('user_B', now + 2000), { action: 'login' });
  assert.equal(regB.isNewUser, true);
  const existingClick = await handleGameApi(db.makeStore('user_B', now + 3000), {
    action: 'login',
    inviterOpenId: 'user_A'
  });
  assert.equal(existingClick.isNewUser, false);
  assert.equal(existingClick.invitedRecorded, false);

  const checkA1 = await handleGameApi(db.makeStore('user_A', now + 4000), { action: 'refreshProfile' });
  assert.equal(checkA1.user.invitedNewUsers, 0, 'Existing user clicking invite card must NOT credit inviter');
  assert.equal(checkA1.user.unlockedSkins.includes('bamboo_panda'), false);

  // 4) Brand-new Player C enters for the very first time via A's invite card -> MUST credit A!
  const newClick = await handleGameApi(db.makeStore('user_C', now + 5000), {
    action: 'login',
    inviterOpenId: 'user_A'
  });
  assert.equal(newClick.ok, true);
  assert.equal(newClick.isNewUser, true);
  assert.equal(newClick.invitedRecorded, true);
  assert.equal(newClick.user.invitedBy, 'user_A');

  // 5) Player C re-opening with A's link again must NOT double-credit A
  const replayC = await handleGameApi(db.makeStore('user_C', now + 6000), {
    action: 'login',
    inviterOpenId: 'user_A'
  });
  assert.equal(replayC.isNewUser, false);
  assert.equal(replayC.invitedRecorded, false);

  // 6) Player A refreshes profile -> sees invitedNewUsers === 1 and bamboo_panda unlocked!
  const checkA2 = await handleGameApi(db.makeStore('user_A', now + 7000), { action: 'refreshProfile' });
  assert.equal(checkA2.user.invitedNewUsers, 1);
  assert.equal(checkA2.user.unlockedSkins.includes('bamboo_panda'), true);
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

test('Cloud C04: admin test redeem code "888168" unlocks ALL skins both via CloudBase and offline fallback', async () => {
  const db = createMemoryCloudDB();
  const clock = { now: Date.UTC(2026, 10, 29, 12, 0, 0) };
  const online = makeClientEnv(db, 'admin_tester', clock);
  await online.cloudSync.initAndLogin();

  // Only warm_wood unlocked initially
  assert.deepEqual(online.save.data.unlockedSkins, ['warm_wood']);

  // Invalid code must fail without unlocking anything
  const bad = await online.cloudSync.redeemCode('INVALID000');
  assert.equal(bad.ok, false);
  assert.deepEqual(online.save.data.unlockedSkins, ['warm_wood']);

  // Admin code "888168" (even with whitespace) unlocks ALL skins
  const good = await online.cloudSync.redeemCode(' 888168 ');
  assert.equal(good.ok, true);
  for (const s of SKINS) {
    assert.equal(online.save.isSkinUnlocked(s.id), true, `Online redeem 888168 must unlock ${s.id}`);
    assert.equal(online.engine.equipSkin(s.id), true, `Must be able to equip ${s.id}`);
  }
  assert.equal(online.save.data.redeemedCodes.includes('888168'), true);

  // Offline fallback (no cloud available) must ALSO unlock all skins cleanly and persist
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

  const offBad = await cs.redeemCode('123456');
  assert.equal(offBad.ok, false);

  const offGood = await cs.redeemCode('888168');
  assert.equal(offGood.ok, true);
  for (const s of SKINS) {
    assert.equal(sm.isSkinUnlocked(s.id), true, `Offline redeem 888168 must unlock ${s.id}`);
  }

  // Reload from storage to confirm persistence
  const smReload = new SaveManager(offlinePlatform);
  smReload.load();
  assert.equal(smReload.data.unlockedSkins.length, SKINS.length);
  assert.equal(smReload.data.redeemedCodes.includes('888168'), true);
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

