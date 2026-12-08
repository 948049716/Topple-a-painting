import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CELL_GAP_PX,
  LEVEL_PACK_FILES,
  MAX_CELL_PX,
  MIN_CELL_PX,
  SAVE_KEY_BAK,
  SAVE_KEY_MAIN
} from '../minigame/src/core/constants.js';
import { GameEngine } from '../minigame/src/core/engine.js';
import { evaluateHint } from '../minigame/src/core/hint.js';
import { buildCloudKVData, buildLeaderboard, computeProgressScore } from '../minigame/src/core/leaderboard.js';
import { SaveManager } from '../minigame/src/core/save.js';
import { compileLevel, countStanding, simulatePush } from '../minigame/src/core/simulator.js';
import { applyD4, auditLevelPackDedup, checkCandidateAgainstCorpus, computeLevelFingerprint } from '../tools/lib/level-dedup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = LEVEL_PACK_FILES.flatMap(rel =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'minigame', rel), 'utf8'))
);

function memStorage() {
  const map = new Map();
  return {
    map,
    readStorage(k) { return map.has(k) ? map.get(k) : null; },
    writeStorage(k, v) { map.set(k, v); }
  };
}

function makeEngine() {
  const st = memStorage();
  const sm = new SaveManager(st);
  sm.load();
  return { engine: new GameEngine(LEVELS, sm), save: sm, storage: st };
}

test('E01: tapping normal/split domino does not push or spend push budget', () => {
  const { engine } = makeEngine();
  const lv = engine.currentLevel();
  const normalIdx = lv.types.findIndex((t, i) => lv.present[i] && t === '.');
  assert.ok(normalIdx >= 0);

  let wiggled = false;
  engine.onEvent(e => { if (e.type === 'TAP_NEED_SWIPE') wiggled = true; });

  const pushed = engine.tapCell(normalIdx);
  assert.equal(pushed, false);
  assert.equal(wiggled, true);
  assert.equal(engine.used, 0);
  assert.equal(engine.busy, false);
});

test('E02: turn domino locks direction to its own arrow regardless of swipe direction', () => {
  const { engine } = makeEngine();
  const lv = engine.currentLevel();
  const turnIdx = lv.types.findIndex((t, i) => lv.present[i] && t && t !== '.' && t !== '+');
  assert.ok(turnIdx >= 0);
  const turnDir = lv.types[turnIdx];
  const wrongDir = turnDir === '>' ? '<' : '>';

  let recordedDir = null;
  engine.onEvent(e => {
    if (e.type === 'CASCADE_STARTED') recordedDir = e.events[0].fallDir;
  });

  assert.equal(engine.pushCell(turnIdx, wrongDir), true);
  assert.equal(recordedDir, turnDir);
  assert.equal(engine.used, 1);
});

test('E03: inputs, undo, hint and reset are strictly ignored while busy in cascade', () => {
  const { engine } = makeEngine();
  const [y, x, d] = engine.currentLevel().def.sol[0];
  const idx = y * engine.currentLevel().W + x;

  assert.equal(engine.pushCell(idx, d), true);
  assert.equal(engine.busy, true);

  assert.equal(engine.undo(), false);
  assert.equal(engine.requestHint(), 'IGNORED');
  assert.equal(engine.resetLevel(), false);
  assert.equal(engine.pushCell(idx, d), false);

  engine.completeCascade();
  assert.equal(engine.busy, false);
});

test('E04 & E05: split domino handles boundary voids safely and simultaneous hits resolve deterministically', () => {
  // Synthetic 3x3 cross with 2 paths colliding on center (1,1)
  const def = {
    schemaVersion: 1, levelId: 99, tier: '易', name: '测试', theme: '符号', emoji: '🧪', limit: 1,
    art: ['RRR', 'RRR', 'RRR'],
    types: ['+.>', '...', '...'],
    sol: [[0, 0, '>']]
  };
  const lv = compileLevel(def);
  const r1 = simulatePush(lv.H, lv.W, lv.present, lv.types, new Uint8Array(9), 0, 0, '>');
  const r2 = simulatePush(lv.H, lv.W, lv.present, lv.types, new Uint8Array(9), 0, 0, '>');
  assert.deepEqual(r1.events, r2.events);
  // Splitter at (0,0) emits '>', '^' (out of bounds), 'v' cleanly without error
  assert.equal(r1.events[0].cellIndex, 0);
  assert.ok(r1.events.length >= 4);
});

test('E06: clearing last domino on final push (used === limit) wins instead of failing', () => {
  const { engine } = makeEngine();
  const lv = engine.currentLevel();
  const [y, x, d] = lv.def.sol[0];
  let won = false;
  let failed = false;
  engine.onEvent(e => {
    if (e.type === 'LEVEL_WON') won = true;
    if (e.type === 'LEVEL_FAILED') failed = true;
  });

  engine.pushCell(y * lv.W + x, d);
  engine.completeCascade();
  assert.equal(engine.used, engine.limit);
  assert.equal(won, true);
  assert.equal(failed, false);
  assert.equal(engine.ended, 'won');
});

test('E07: hint on diverged path returns OFF_PATH without deducting hint count; reset preserves remaining hints', () => {
  const { engine } = makeEngine();
  engine.loadLevelById(2);
  // Valid hint at start deducts 1 (3 -> 2)
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.equal(engine.hintsLeft, 2);

  // Make a deliberately bad move (push bottom tip (6,3) downward -> falls only 1 tile)
  const lv = engine.currentLevel();
  engine.pushCell(6 * lv.W + 3, 'v');
  engine.completeCascade();

  assert.equal(engine.requestHint(), 'OFF_PATH');
  assert.equal(engine.hintsLeft, 2); // NOT deducted!

  // Undo back onto standard path -> hint works again
  assert.equal(engine.undo(), true);
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.equal(engine.hintsLeft, 1);

  // Reset level preserves remaining hint count (1), preventing hint farming
  assert.equal(engine.resetLevel(), true);
  assert.equal(engine.hintsLeft, 1);
});

test('E08: undo from fail panel restores state, returns push, and resumes playing', () => {
  const { engine } = makeEngine();
  engine.loadLevelById(2); // limit = 2
  const lv = engine.currentLevel();

  // Spend both pushes on tiny dead-end moves so level fails
  engine.pushCell(6 * lv.W + 3, 'v');
  engine.completeCascade();
  engine.pushCell(0 * lv.W + 1, '^');
  engine.completeCascade();
  assert.equal(engine.ended, 'failed');

  assert.equal(engine.undo(), true);
  assert.equal(engine.ended, 'playing');
  assert.equal(engine.used, 1);
});

test('E09: FTUE guide hand disappears immediately after first push on Level 1', () => {
  const { engine } = makeEngine();
  assert.equal(engine.showFtueHand, true);
  const lv = engine.currentLevel();
  const [y, x, d] = lv.def.sol[0];
  engine.pushCell(y * lv.W + x, d);
  assert.equal(engine.showFtueHand, false);
});

test('E10: 16x16 grid fits 360px logical width with cellSize >= MIN_CELL_PX (18px) and no horizontal overflow', () => {
  const tableInnerWidth = 360 - (6 + 10) * 2; // 328px (adaptive sideInset=10 for 14x14-16x16)
  const gap = 1.5;
  const cellSize = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, Math.floor(((tableInnerWidth - 15 * gap) / 16) * 2) / 2));
  assert.ok(cellSize >= 18);
  assert.ok(16 * cellSize + 15 * gap <= tableInnerWidth);
});

test('SaveManager: dual-backup CRC32 recovers seamlessly when main save is corrupted', () => {
  const st = memStorage();
  const sm1 = new SaveManager(st);
  sm1.load();
  sm1.data.highestUnlockedLevel = 7;
  sm1.save(); // writes main
  sm1.data.highestUnlockedLevel = 9;
  sm1.save(); // copies v7 to bak, writes v9 to main

  // Corrupt main storage
  st.writeStorage(SAVE_KEY_MAIN, '{broken_json');
  const sm2 = new SaveManager(st);
  sm2.load();
  assert.equal(sm2.recoveredFromBackup, true);
  assert.equal(sm2.data.highestUnlockedLevel, 7);
  assert.ok(st.readStorage(SAVE_KEY_BAK));
});

test('Full 100-level playthrough earns 100 gold frames, triggers collage flag, respects ad protection, and only auto-unlocks the Lv.30 level-clear skin', () => {
  const { engine, save } = makeEngine();
  assert.equal(LEVELS.length, 100);
  // Ad rescue strictly blocked on Lv.1-3
  assert.equal(engine.canOfferExtraPush(), false);

  let allClearedFired = false;
  engine.onEvent(e => { if (e.type === 'LEVEL_WON' && e.isAllCleared) allClearedFired = true; });

  for (let id = 1; id <= LEVELS.length; id++) {
    assert.equal(engine.loadLevelById(id), true);
    assert.equal(engine.canOfferExtraPush(), id > 3);
    const lv = engine.currentLevel();
    for (const [y, x, d] of lv.def.sol) {
      assert.equal(engine.pushCell(y * lv.W + x, d), true);
      engine.completeCascade();
    }
    assert.equal(engine.ended, 'won');
    assert.equal(countStanding(lv.present, engine.fallen, lv.types), 0);
  }

  assert.equal(save.countCleared(), 100);
  assert.equal(save.countGoldFrames(), 100);
  // Only 翠竹熊猫院 (level_clear @ Lv.30) unlocks via progress; free-gift & check-in skins stay locked until claimed
  assert.deepEqual(save.data.unlockedSkins, ['warm_wood', 'bamboo_panda']);
  assert.equal(allClearedFired, true);
});

test('Skins: default locked, Starlight Whale free gift, Sakura Cat 3-day check-in, Bamboo Panda clear Lv.30 (no invite) & legacy migration', () => {
  const { engine, save, storage } = makeEngine();

  // 1) Initially only default warm_wood is unlocked; red dot alerts player to free gift & check-in
  assert.deepEqual(save.data.unlockedSkins, ['warm_wood']);
  assert.equal(save.getActiveSkinId(), 'warm_wood');
  assert.equal(save.hasSkinRedDot('2026-11-29'), true);
  assert.equal(engine.equipSkin('starlight_whale'), false);

  // 2) Starlight Whale: direct free gift claim
  assert.equal(engine.claimFreeSkin('starlight_whale'), true);
  assert.equal(save.isSkinUnlocked('starlight_whale'), true);
  assert.equal(save.getActiveSkinId(), 'starlight_whale');
  assert.equal(engine.claimFreeSkin('sakura_cat'), false); // non-free skin rejected

  // 3) Sakura Cat: 3 unique calendar days check-in (server-authoritative only; no offline check-in API)
  assert.equal(typeof (/** @type {any} */ (engine)).checkInForSkin, 'undefined', 'Offline checkInForSkin API must not exist');
  engine.applyCloudUser({ skinCheckInDates: ['2026-11-29'] }, 'openid_test', { silent: true });
  assert.equal(save.getCheckInCount(), 1);
  assert.equal(save.isSkinUnlocked('sakura_cat'), false);
  assert.equal(save.hasSkinRedDot('2026-11-29'), false); // free gift claimed + today checked in
  assert.equal(save.hasSkinRedDot('2026-11-30'), true);  // next day available again

  engine.applyCloudUser({ skinCheckInDates: ['2026-11-29', '2026-11-30'] }, 'openid_test', { silent: true });
  assert.equal(save.getCheckInCount(), 2);
  assert.equal(save.isSkinUnlocked('sakura_cat'), false);

  engine.applyCloudUser({ skinCheckInDates: ['2026-11-29', '2026-11-30', '2026-12-01'] }, 'openid_test', { silent: true });
  assert.equal(save.getCheckInCount(), 3);
  assert.equal(save.isSkinUnlocked('sakura_cat'), true);
  assert.equal(engine.equipSkin('sakura_cat'), true);
  assert.equal(save.getActiveSkinId(), 'sakura_cat');
  assert.equal(save.hasSkinRedDot('2026-12-02'), false);

  // 4) Bamboo Panda: unlocks exactly when level 30 is cleared (no sharing / inviting involved)
  assert.equal(typeof (/** @type {any} */ (engine)).recordFriendInvite, 'undefined', 'Invite-for-reward API must not exist');
  assert.equal(save.isSkinUnlocked('bamboo_panda'), false);
  /** @type {number[]} */
  const unlockWins = [];
  engine.onEvent(e => {
    if (e.type === 'LEVEL_WON' && e.newlyUnlockedSkins.includes('bamboo_panda')) unlockWins.push(e.levelId);
  });
  for (let id = 1; id <= 30; id++) {
    engine.loadLevelById(id, false);
    const lv = engine.currentLevel();
    for (const [y, x, d] of lv.def.sol) {
      engine.pushCell(y * lv.W + x, d);
      engine.completeCascade();
    }
    assert.equal(save.isSkinUnlocked('bamboo_panda'), id >= 30, `bamboo_panda unlock state after Lv.${id}`);
  }
  assert.deepEqual(unlockWins, [30]);
  assert.equal(save.getActiveSkinId(), 'sakura_cat', 'Level-clear unlock must not force-switch the equipped skin mid-celebration');
  assert.equal(engine.equipSkin('bamboo_panda'), true);
  assert.equal(save.data.unlockedSkins.length, 4);

  // 5) Save persistence across reload
  const reloaded = new SaveManager(storage);
  reloaded.load();
  assert.equal(reloaded.data.unlockedSkins.length, 4);
  assert.equal(reloaded.getCheckInCount(), 3);
  assert.equal(reloaded.isSkinUnlocked('bamboo_panda'), true);
  assert.equal(reloaded.getActiveSkinId(), 'bamboo_panda');

  // 6) Legacy skin IDs do NOT auto-unlock the 3 redesigned skins
  const legacySt = memStorage();
  const legacySm = new SaveManager(legacySt);
  legacySm.data.unlockedSkins = ['warm_wood', 'oak_marimba', 'crystal_box', 'bamboo_chime'];
  legacySm.data.equippedSkinId = 'crystal_box';
  legacySm.save();
  const migrated = new SaveManager(legacySt);
  migrated.load();
  assert.deepEqual(migrated.data.unlockedSkins, ['warm_wood']);
  assert.equal(migrated.getActiveSkinId(), 'warm_wood');
});

test('Leaderboard: climbs rank live on level clears and sorts both progress and chain tabs deterministically', () => {
  const { engine, save } = makeEngine();
  const initialProg = buildLeaderboard(save, 'progress');
  assert.equal(initialProg.myEntry.rank, 11);
  assert.equal(initialProg.entries.length, 11);
  assert.match(initialProg.nextTargetHint, /再通关 1 关/);

  // Clear Level 1 (22 chain, 1 gold frame) -> overtakes bottom benchmark (1 cleared, 0 gold, 18 chain)
  const lv1 = engine.currentLevel();
  const [y1, x1, d1] = lv1.def.sol[0];
  engine.pushCell(y1 * lv1.W + x1, d1);
  engine.completeCascade();

  const afterLv1Prog = buildLeaderboard(save, 'progress');
  assert.equal(afterLv1Prog.myEntry.clearedCount, 1);
  assert.equal(afterLv1Prog.myEntry.goldFrames, 1);
  assert.equal(afterLv1Prog.myEntry.rank, 10);

  const afterLv1Chain = buildLeaderboard(save, 'chain');
  assert.equal(afterLv1Chain.myEntry.bestChain, 22);
  assert.equal(afterLv1Chain.myEntry.rank, 10);

  // Clear all 100 levels perfectly -> reaches #1 on both tabs
  for (let id = 2; id <= LEVELS.length; id++) {
    engine.loadLevelById(id);
    const lv = engine.currentLevel();
    for (const [y, x, d] of lv.def.sol) {
      engine.pushCell(y * lv.W + x, d);
      engine.completeCascade();
    }
  }
  const topProg = buildLeaderboard(save, 'progress');
  assert.equal(topProg.myEntry.rank, 1);
  assert.match(topProg.nextTargetHint, /登顶/);

  const topChain = buildLeaderboard(save, 'chain');
  assert.equal(topChain.myEntry.rank, 1);
  assert.equal(topChain.myEntry.bestChain, 202);
});

test('Leaderboard: buildCloudKVData outputs valid WeChat setUserCloudStorage KVDataList', () => {
  const { engine, save } = makeEngine();
  const lv1 = engine.currentLevel();
  const [y1, x1, d1] = lv1.def.sol[0];
  engine.pushCell(y1 * lv1.W + x1, d1);
  engine.completeCascade();

  const kv = buildCloudKVData(save);
  const byKey = Object.fromEntries(kv.map(item => [item.key, item.value]));
  assert.equal(byKey.cleared_count, '1');
  assert.equal(byKey.gold_frames, '1');
  assert.equal(byKey.best_chain, '22');

  const wxPayload = JSON.parse(byKey.wxgame_score);
  assert.equal(wxPayload.wxgame.score, computeProgressScore(1, 1, 22));
  assert.equal(typeof wxPayload.wxgame.update_time, 'number');
});

test('Settings: toggleMute, toggleBgm and toggleHaptics persist cleanly in SaveManager', () => {
  const { engine, save, storage } = makeEngine();
  assert.equal(save.data.settings.muted, false);
  assert.equal(save.data.settings.bgmEnabled, true);
  assert.equal(save.data.settings.haptics, true);

  assert.equal(engine.toggleMute(), true);
  assert.equal(engine.toggleBgm(), false);
  assert.equal(engine.toggleHaptics(), false);

  const reloaded = new SaveManager(storage);
  reloaded.load();
  assert.equal(reloaded.data.settings.muted, true);
  assert.equal(reloaded.data.settings.bgmEnabled, false);
  assert.equal(reloaded.data.settings.haptics, false);
});

test('iOS WeChat Mini-Game runtime smoke: boots, renders all screens, and plays audio with strict Mini-Game wx APIs', async () => {
  const { bootstrap } = await import('../minigame/src/main.js');
  const { WxMiniGameAdapter } = await import('../minigame/src/platform/wx-adapter.js');

  let canvasCreateCalls = 0;
  let mainCanvasDrawOps = 0;

  function makeMockCtx(isMain) {
    const grad = { addColorStop() {} };
    return {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      lineJoin: 'miter',
      lineCap: 'butt',
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      globalAlpha: 1,
      setTransform() {},
      save() {},
      restore() {},
      translate() {},
      scale() {},
      rotate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      arcTo() {},
      clip() {},
      clearRect() {},
      fillRect() { if (isMain) mainCanvasDrawOps++; },
      fill() { if (isMain) mainCanvasDrawOps++; },
      stroke() { if (isMain) mainCanvasDrawOps++; },
      fillText() { if (isMain) mainCanvasDrawOps++; },
      strokeText() { if (isMain) mainCanvasDrawOps++; },
      drawImage(img, ...args) {
        assert.ok(img, 'drawImage source must be truthy');
        // Validate positive width/height arguments (iOS CoreGraphics strict check)
        if (args.length === 8) {
          assert.ok(args[2] > 0 && args[3] > 0, `sw/sh must be > 0, got ${args[2]},${args[3]}`);
          assert.ok(args[6] > 0 && args[7] > 0, `dw/dh must be > 0, got ${args[6]},${args[7]}`);
        }
        if (isMain) mainCanvasDrawOps++;
      },
      measureText(txt) { return { width: String(txt).length * 8 }; },
      createLinearGradient() { return grad; }
      // Deliberately omit setLineDash to test guard
    };
  }

  const prevWx = globalThis.wx;
  const prevRaf = globalThis.requestAnimationFrame;
  const storage = new Map();
  /** @type {Array<(ts?: number) => void>} */
  const rafQueue = [];
  /** @type {Array<() => void>} */
  const hideCbs = [];
  /** @type {Array<() => void>} */
  const showCbs = [];
  /** @type {any[]} */
  const bgmOptionCalls = [];
  /** @type {string[]} */
  const subpackageCalls = [];
  /** @type {any} */
  let bgmCtx = null;
  let bgmPlays = 0;
  let bgmPauses = 0;

  globalThis.requestAnimationFrame = cb => {
    rafQueue.push(cb);
    return rafQueue.length;
  };

  let userInfoBtnShows = 0;
  let userInfoBtnHides = 0;
  /** @type {((res: any) => void) | null} */
  let userInfoTapCb = null;
  let cloudInitCalls = 0;

  // Strict WeChat Mini-Game wx mock: NO createOffscreenCanvas, AudioNode.connect() returns undefined
  globalThis.wx = {
    cloud: {
      init() { cloudInitCalls++; },
      async callFunction({ data }) {
        if (data && data.action === 'login') {
          return {
            result: {
              ok: true,
              openId: 'wx_smoke_openid',
              serverDateKey: '2026-11-29',
              user: { _id: 'wx_smoke_openid', unlockedSkins: ['warm_wood'] }
            }
          };
        }
        return { result: { ok: true, openId: 'wx_smoke_openid', serverDateKey: '2026-11-29', user: { _id: 'wx_smoke_openid' } } };
      }
    },
    createUserInfoButton(opts) {
      return {
        style: { ...opts.style },
        show() { userInfoBtnShows++; },
        hide() { userInfoBtnHides++; },
        destroy() {},
        onTap(cb) { userInfoTapCb = cb; }
      };
    },
    showModal(opts) {
      if (opts && opts.editable && opts.success) {
        opts.success({ confirm: true, cancel: false, content: 'TESTCODE' });
      }
    },
    createCanvas() {
      canvasCreateCalls++;
      const isMain = canvasCreateCalls === 1;
      const ctx = makeMockCtx(isMain);
      return { width: 390, height: 844, getContext: () => ctx };
    },
    // createOffscreenCanvas intentionally undefined (does not exist in WeChat Mini-Game!)
    createImage() {
      const img = { width: 1600, height: 1360, onload: null, onerror: null, _src: '' };
      Object.defineProperty(img, 'src', {
        set(v) {
          img._src = v;
          queueMicrotask(() => { if (img.onload) img.onload(); });
        },
        get() { return img._src; }
      });
      return img;
    },
    getWindowInfo() {
      return { windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 } };
    },
    getSystemInfoSync() {
      return { windowWidth: 390, windowHeight: 844, pixelRatio: 3 };
    },
    getMenuButtonBoundingClientRect() {
      return { left: 296, top: 51, right: 383, bottom: 83, width: 87, height: 32 };
    },
    getFileSystemManager() {
      return {
        readFileSync(relPath, enc) {
          const clean = relPath.replace(/^\.?\//, '');
          return fs.readFileSync(path.join(ROOT, 'minigame', clean), enc);
        }
      };
    },
    getStorageSync(k) { return storage.get(k) || ''; },
    setStorageSync(k, v) { storage.set(k, v); },
    onTouchStart() {},
    onTouchMove() {},
    onTouchEnd() {},
    onTouchCancel() {},
    onHide(cb) { hideCbs.push(cb); },
    onShow(cb) { showCbs.push(cb); },
    showShareMenu() {},
    onShareAppMessage() {},
    onShareTimeline() {},
    vibrateShort() {},
    setInnerAudioOption(opts) { bgmOptionCalls.push(opts); },
    loadSubpackage(opts) {
      subpackageCalls.push(opts.name);
      if (opts.success) opts.success({ errMsg: 'loadSubpackage:ok' });
    },
    createInnerAudioContext() {
      const ctx = {
        src: '',
        loop: false,
        volume: 1,
        obeyMuteSwitch: true,
        paused: true,
        play() { ctx.paused = false; bgmPlays++; },
        pause() { ctx.paused = true; bgmPauses++; },
        stop() { ctx.paused = true; },
        destroy() { ctx.paused = true; },
        onError() {}
      };
      bgmCtx = ctx;
      return ctx;
    },
    createWebAudioContext() {
      const makeParam = () => ({
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {}
      });
      const makeNode = () => ({
        connect() { return undefined; }, // Real iOS WeChat returns undefined!
        start() {},
        stop() {},
        gain: makeParam(),
        frequency: makeParam(),
        Q: makeParam(),
        type: 'sine',
        buffer: null
      });
      return {
        sampleRate: 44100,
        currentTime: 0,
        state: 'running',
        destination: {},
        createBuffer(_ch, len) { return { getChannelData: () => new Float32Array(len) }; },
        createBufferSource: makeNode,
        createBiquadFilter: makeNode,
        createGain: makeNode,
        createOscillator: makeNode,
        resume() {},
        suspend() {}
      };
    }
  };

  try {
    const adapter = new WxMiniGameAdapter();
    assert.equal(canvasCreateCalls, 1, 'First wx.createCanvas() must run synchronously in constructor');
    const app = await bootstrap(adapter);
    if (app.sound.bgmLoadPromise) await app.sound.bgmLoadPromise;
    assert.equal(cloudInitCalls, 1, 'wx.cloud.init must run at boot when available');
    assert.equal(app.atlas.loaded, true, 'UIAtlas must load cleanly via wx.getFileSystemManager + wx.createImage');
    assert.equal(fs.existsSync(path.join(ROOT, 'minigame', 'src', 'renderer', 'level-art-atlas.js')), false, 'Retired Scheme B level-art-atlas.js must be removed');
    assert.ok(fs.existsSync(path.join(ROOT, 'minigame', 'assets', 'game_font.ttf')), 'Subset rounded font must exist in minigame/assets/');
    assert.ok(canvasCreateCalls >= 2, 'Offscreen caches should use secondary wx.createCanvas() calls');
    assert.ok(mainCanvasDrawOps > 10, 'Initial splash screen must draw to main canvas');

    // Verify WeChat audio_bgm subpackage loaded lazily, loops, points to real MP3 asset, and handles lifecycle/ducking
    assert.deepEqual(subpackageCalls, ['audio_bgm'], 'wx.loadSubpackage must be called once for audio_bgm');
    assert.ok(bgmCtx, 'BGM InnerAudioContext must be created after audio_bgm subpackage loads');
    assert.equal(bgmCtx.loop, true);
    assert.equal(bgmCtx.src, 'subpackages/audio_bgm/bgm_sunny_atelier.mp3');
    assert.ok(fs.existsSync(path.join(ROOT, 'minigame', bgmCtx.src)), 'BGM MP3 asset must exist in minigame/subpackages/audio_bgm/');
    assert.ok(bgmPlays >= 1 && !bgmCtx.paused, 'BGM should auto-start when unmuted');
    assert.ok(bgmOptionCalls.length >= 1, 'wx.setInnerAudioOption should configure iOS audio mixing');

    // Background hide pauses BGM; foreground show resumes BGM
    hideCbs.forEach(fn => fn());
    assert.equal(bgmCtx.paused, true, 'BGM must pause on wx.onHide');
    showCbs.forEach(fn => fn());
    assert.equal(bgmCtx.paused, false, 'BGM must resume on wx.onShow');

    // Simulate iOS rAF passing undefined timestamp across all screens + native UserInfoButton lifecycle
    const rafCb = rafQueue.shift();
    assert.ok(rafCb);
    app.renderer.screen = 'select';
    rafCb(undefined);
    app.renderer.screen = 'play';
    app.renderer.render(100, 0.016);
    app.renderer.overlay = 'leaderboard';
    app.renderer.render(120, 0.016);
    app.renderer.overlay = 'skins';
    app.renderer.render(140, 0.016);
    app.renderer.overlay = 'info';
    const rafInfo = rafQueue.shift();
    assert.ok(rafInfo);
    rafInfo(undefined);
    assert.ok(app.renderer.userInfoRect, 'Settings modal must anchor native UserInfoButton');
    assert.ok(userInfoBtnShows >= 1, 'Native UserInfoButton must show when Settings opens');

    // Simulate user tapping transparent UserInfoButton -> updates profile & draws circular avatar cleanly
    assert.ok(userInfoTapCb);
    userInfoTapCb({ userInfo: { nickName: '微信画师', avatarUrl: 'https://thirdwx.qlogo.cn/test.png' } });
    await new Promise(r => setTimeout(r, 10));
    assert.equal(app.save.data.profile.nickname, '微信画师');
    app.renderer.render(165, 0.016);
    app.renderer.overlay = 'leaderboard';
    app.renderer.render(168, 0.016);

    // Closing settings hides native UserInfoButton
    app.renderer.overlay = 'none';
    const rafClose = rafQueue.shift();
    assert.ok(rafClose);
    rafClose(undefined);
    assert.ok(userInfoBtnHides >= 1, 'Native UserInfoButton must hide when Settings closes');

    // Verify native editable showModal prompt returns the typed redeem code
    const prompted = await adapter.promptTextInput({ title: '礼包兑换码', placeholder: '请输入兑换码' });
    assert.equal(prompted, 'TESTCODE');

    // Verify AI domino emblems, gallery gold frame, locked-card padlock, all 4 skin awnings, and all 48 dynamic mascot keyframes (16 per animal, 1:1 aspect)
    const expectedSprites = [
      'domino_emblem_up', 'domino_emblem_right', 'domino_emblem_down', 'domino_emblem_left', 'domino_emblem_split',
      'card_level_gold', 'card_level_locked', 'icon_lock_wood',
      'skin_awning_warm_wood', 'skin_awning_sakura_cat', 'skin_awning_starlight_whale', 'skin_awning_bamboo_panda',
      'domino_sakura_normal', 'domino_sakura_split',
      'domino_whale_normal', 'domino_whale_split',
      'domino_panda_normal', 'domino_panda_split',
      'ornament_sakura_flower', 'ornament_sakura_petal', 'ornament_whale_corner', 'ornament_panda_knot'
    ];
    for (const sk of ['sakura_cat', 'starlight_whale', 'bamboo_panda']) {
      for (const pose of ['idle', 'watch', 'combo', 'pet']) {
        for (const fIdx of [0, 1, 2, 3]) {
          expectedSprites.push(`mascot_${sk}_${pose}_${fIdx}`);
        }
      }
    }
    for (const sp of expectedSprites) {
      assert.equal(app.atlas.has(sp), true, `UIAtlas must include ${sp}`);
      if (sp.startsWith('mascot_')) {
        const f = app.atlas.frames[sp];
        assert.equal(f.w, f.h, `Mascot sprite ${sp} must preserve strict 1:1 square aspect ratio`);
      }
    }

    // Unlock and render all 3 redesigned skins + dynamic mascot interactions cleanly under strict iOS CoreGraphics & WebAudio checks
    app.engine.claimFreeSkin('starlight_whale');
    app.renderer.overlay = 'none';
    app.renderer.screen = 'play';
    app.renderer.render(170, 0.016);
    assert.ok(app.renderer.hitBoxes.some(h => h.id === 'pet_mascot'), 'Starlight Whale mascot must expose pet_mascot hitbox');
    app.renderer.triggerMascotPet(172);
    assert.equal(app.renderer.mascot.pose, 'pet');
    app.sound.playMascotSound('starlight_whale', 'pet');
    app.renderer.onMascotPushStart(0, 174);
    assert.equal(app.renderer.mascot.pose, 'watch');
    app.sound.playMascotSound('starlight_whale', 'push');
    assert.equal(app.renderer.onMascotCascadeStep(5, 6, 176), true, 'Combo milestone 6 should trigger mascot voice');
    assert.equal(app.renderer.mascot.pose, 'combo');
    app.sound.playMascotSound('starlight_whale', 'combo');
    app.renderer.render(178, 0.016);

    app.engine.applyCloudUser(
      { skinCheckInDates: ['2026-11-29', '2026-11-30', '2026-12-01'], unlockedSkins: ['warm_wood', 'starlight_whale', 'sakura_cat'] },
      'wx_smoke_openid',
      { silent: true }
    );
    app.engine.equipSkin('sakura_cat');
    app.renderer.onMascotWin(180);
    app.sound.playMascotSound('sakura_cat', 'win');
    app.sound.playMascotSound('sakura_cat', 'pet');
    app.renderer.render(182, 0.016);

    app.engine.save.data.clearedLevels[30] = { bestChain: 1, perfect: true, bestPushes: 1 };
    app.engine.save.syncSkinUnlocks();
    app.engine.equipSkin('bamboo_panda');
    app.renderer.onMascotFail(188);
    app.sound.playMascotSound('bamboo_panda', 'push');
    app.sound.playMascotSound('bamboo_panda', 'combo');
    app.sound.playMascotSound('bamboo_panda', 'pet');
    app.renderer.render(190, 0.016);
    app.renderer.overlay = 'skins';
    app.renderer.render(195, 0.016);
    app.engine.equipSkin('warm_wood');

    // Verify all 100 levels compile as pure 1-domino=1-pixel grids (<=16x16) with zero retired hdArt fields
    for (const lv of app.engine.levels) {
      assert.equal('hdArt' in lv.def, false, `Lv.${lv.def.levelId} must not ship retired hdArt`);
      assert.ok(lv.W <= 16 && lv.H <= 16, `Lv.${lv.def.levelId} dimensions must be <= 16x16`);
      assert.equal(lv.colors.length, lv.W * lv.H);
    }
    app.engine.loadLevelById(7, false);
    const lv7 = app.engine.currentLevel();

    // Verify bottom progress grows synchronously with falling dominoes (and animates smoothly) instead of jumping immediately
    app.renderer.overlay = 'none';
    app.renderer.screen = 'play';
    let firstEvents = [];
    const offCap = app.engine.onEvent(ev => {
      if (ev.type === 'CASCADE_STARTED' && firstEvents.length === 0) firstEvents = ev.events;
    });
    const [sy0, sx0, sd0] = lv7.def.sol[0];
    app.engine.pushCell(sy0 * lv7.W + sx0, sd0);
    offCap();
    assert.ok(app.sound.bgmBaseVolume <= 0.28, 'Soft healing BGM base volume should stay gentle');
    assert.ok(bgmCtx.volume < app.sound.bgmBaseVolume, 'BGM should gently duck during active cascade');
    assert.equal(app.renderer.visualFallenCount, 0, 'Visual progress must stay 0 before first domino falls');
    for (let k = 0; k < Math.min(5, firstEvents.length); k++) {
      const ev = firstEvents[k];
      app.renderer.triggerFall(ev.cellIndex, ev.fallDir, k + 1, 200 + k * 50);
      app.renderer.render(200 + k * 50, 0.05);
    }
    assert.equal(app.renderer.visualFallenCount, 5, 'Visual progress must match dominoes fallen so far');
    assert.ok(
      app.renderer.progressAnimCount > 0 && app.renderer.progressAnimCount < firstEvents.length,
      'Animated progress must glide smoothly with falling dominoes instead of jumping to engine total'
    );
    const duckedVol = bgmCtx.volume;
    app.engine.completeCascade();
    assert.ok(bgmCtx.volume > duckedVol && bgmCtx.volume <= app.sound.bgmBaseVolume, 'BGM should begin smooth recovery immediately after cascade');
    for (let s = 0; s < 40; s++) app.sound.stepBgmFade(0.05);
    assert.equal(bgmCtx.volume, app.sound.bgmBaseVolume, 'BGM should smoothly restore base volume via stepBgmFade after cascade');
    assert.equal(app.renderer.visualFallenCount, firstEvents.length, 'Visual progress must match total after cascade ends');

    for (let si = 1; si < lv7.def.sol.length; si++) {
      const [y, x, d] = lv7.def.sol[si];
      app.engine.pushCell(y * lv7.W + x, d);
      app.engine.completeCascade();
    }
    app.renderer.screen = 'play';
    app.renderer.winWaveStartMs = 1000;
    app.renderer.render(1400, 0.016); // mid-fusion wave
    app.renderer.render(3600, 0.016); // settled fused masterpiece (wave + 460ms gold-frame settle)
    assert.equal(app.renderer.winFusionComplete, true);
    app.renderer.screen = 'select';
    app.renderer.render(2500, 0.016); // HD mini-art cards in gallery
    app.renderer.overlay = 'collage';
    app.renderer.render(2600, 0.016); // HD 20-art graduation collage poster
    app.renderer.renderCollageExportCanvas();

    // Verify iOS WebAudio non-chainable connect() does not throw across all healing SFX & skin sound styles
    app.sound.ensureReady();
    for (const style of ['wood', 'marimba', 'musicbox', 'bamboo']) {
      app.sound.soundStyle = /** @type {any} */ (style);
      app.sound.playClack(0, 1);
      app.sound.playClack(5, 1);
    }
    app.sound.playTap();
    app.sound.playUndo();
    app.sound.playHint();
    app.sound.playFail();
    app.sound.playWin();
  } finally {
    globalThis.wx = prevWx;
    globalThis.requestAnimationFrame = prevRaf;
  }
});

test('Hint: turn domino hint direction always matches the arrow tile direction across all 100 levels and mismatched sol entries', () => {
  const { engine } = makeEngine();

  // 1) Every level's sol & live hint must match turn domino fixed arrow directions
  for (const def of LEVELS) {
    assert.equal(engine.loadLevelById(def.levelId, false), true);
    const lv = engine.currentLevel();
    for (let step = 0; step < def.sol.length; step++) {
      const [y, x, dir] = def.sol[step];
      const cellIdx = y * lv.W + x;
      const tp = lv.types[cellIdx];
      if (tp && tp !== '.' && tp !== '+') {
        assert.equal(dir, tp, `Lv.${def.levelId} sol[${step}] dir must match turn domino "${tp}"`);
      }
      if (engine.hintsLeft <= 0) engine.grantExtraHints();
      assert.equal(engine.requestHint(), 'SHOWN');
      assert.deepEqual(engine.activeHint, { y, x, dir });
      assert.equal(engine.pushCell(cellIdx, dir), true);
      engine.completeCascade();
    }
  }

  // Explicitly verify Lv.5 & Lv.13 first-step hints align with their standard solution and turn-tile arrows
  for (const id of [5, 13]) {
    engine.loadLevelById(id, false);
    const lv = engine.currentLevel();
    const [sy, sx, sdir] = lv.def.sol[0];
    assert.equal(engine.requestHint(), 'SHOWN');
    assert.deepEqual(engine.activeHint, { y: sy, x: sx, dir: sdir });
    const tp = lv.types[sy * lv.W + sx];
    if (tp && tp !== '.' && tp !== '+') {
      assert.equal(engine.activeHint?.dir, tp);
    }
  }

  // 2) Defensive check: evaluateHint resolves to turn domino arrow even if raw sol has a mismatched dir
  const synthetic = compileLevel({
    schemaVersion: 1,
    levelId: 100,
    tier: '易',
    name: '转向提示校验',
    theme: '符号',
    emoji: '🧪',
    limit: 1,
    art: ['RRR', 'RRR', 'RRR'],
    types: ['...', '.^.', '...'],
    sol: [[1, 1, '>']]
  });
  const hint = evaluateHint(synthetic, new Uint8Array(9), 0, 3);
  assert.deepEqual(hint, { ok: true, y: 1, x: 1, dir: '^' });
});

test('Upgrade save reconciliation: clearing Lv.20 or Lv.50 automatically unlocks next level on 100-level boot', () => {
  for (const prevMax of [20, 50]) {
    const st = memStorage();
    const sm = new SaveManager(st);
    sm.load();
    for (let id = 1; id <= prevMax; id++) {
      sm.data.clearedLevels[id] = { bestChain: 20, perfect: true, bestPushes: 2 };
    }
    sm.data.highestUnlockedLevel = prevMax;
    sm.data.currentLevelId = prevMax;
    sm.save();

    const smReload = new SaveManager(st);
    smReload.load();
    const engine = new GameEngine(LEVELS, smReload);
    assert.equal(engine.save.data.highestUnlockedLevel, prevMax + 1);
    assert.equal(engine.isLevelUnlocked(prevMax + 1), true);
    assert.equal(engine.isLevelUnlocked(prevMax + 2), false);
  }
});

test('Gallery vertical scroll: auto-scrolls to current uncleared progress and 回到进度 snaps back after scrolling away', async () => {
  const prevWx = globalThis.wx;
  const prevRaf = globalThis.requestAnimationFrame;
  const storage = new Map();

  // Pre-seed save at Lv.35 progress so auto-scroll must scroll past top viewport
  const seedSave = new SaveManager({
    readStorage: k => storage.get(k) || null,
    writeStorage: (k, v) => storage.set(k, v)
  });
  seedSave.load();
  for (let id = 1; id <= 34; id++) {
    seedSave.data.clearedLevels[id] = { bestChain: 30, perfect: true, bestPushes: 2 };
  }
  seedSave.data.highestUnlockedLevel = 35;
  seedSave.data.currentLevelId = 35;
  seedSave.save();

  const makeNoopCtx = () => ({
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, ellipse() {},
    fill() {}, stroke() {}, clip() {}, fillRect() {}, strokeRect() {}, fillText() {}, strokeText() {},
    drawImage() {}, setLineDash() {}, measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter'
  });

  try {
    globalThis.requestAnimationFrame = () => 1;
    globalThis.wx = {
      createCanvas: () => ({ width: 390, height: 844, getContext: () => makeNoopCtx() }),
      createImage: () => ({ width: 1600, height: 1360, src: '' }),
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 } }),
      getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
      getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, right: 383, bottom: 83, width: 87, height: 32 }),
      getFileSystemManager: () => ({
        readFileSync: (relPath, enc) => fs.readFileSync(path.join(ROOT, 'minigame', relPath.replace(/^\.?\//, '')), enc)
      }),
      getStorageSync: k => storage.get(k) || '',
      setStorageSync: (k, v) => storage.set(k, v),
      onTouchStart() {}, onTouchMove() {}, onTouchEnd() {}, onTouchCancel() {},
      onHide() {}, onShow() {}, showShareMenu() {}, onShareAppMessage() {}, onShareTimeline() {},
      vibrateShort() {}, setInnerAudioOption() {}, createInnerAudioContext: () => ({ play() {}, pause() {}, destroy() {}, onError() {} }),
      createWebAudioContext: () => null, reportEvent() {}
    };

    const { WxMiniGameAdapter } = await import('../minigame/src/platform/wx-adapter.js');
    const { bootstrap } = await import('../minigame/src/main.js');
    const app = await bootstrap(new WxMiniGameAdapter());

    assert.equal(app.engine.levels.length, 100);
    app.renderer.screen = 'select';
    app.renderer.render(100, 0.016);

    // Must auto-scroll down to Lv.35 progress and expose 回到进度 button
    assert.ok(app.renderer.galleryMaxScrollY > 200, '100-level gallery must be vertically scrollable');
    assert.ok(app.renderer.galleryScrollY > 100, 'Gallery must auto-scroll to Lv.35 progress on boot');
    assert.equal(app.renderer.isGalleryProgressVisible(), true);
    const backBtn = app.renderer.hitBoxes.find(b => b.id === 'scroll_to_progress');
    assert.ok(backBtn, 'Gallery must render a clickable 回到进度 button');

    // Scroll back to top (Lv.1), verify progress is out of view, then snap back via scrollGalleryToProgress
    app.renderer.scrollGallery(-9999);
    assert.equal(app.renderer.galleryScrollY, 0);
    assert.equal(app.renderer.isGalleryProgressVisible(), false);

    app.renderer.scrollGalleryToProgress();
    assert.equal(app.renderer.isGalleryProgressVisible(), true);
    assert.ok(app.renderer.galleryScrollY > 100);

    // Verify 5 collage sets (1~20 unlocked, 21~40..81~100 locked at Lv.35)
    const sets = app.renderer.getCollageSets();
    assert.equal(sets.length, 5);
    assert.equal(sets[0].unlocked, true);
    assert.equal(sets[1].unlocked, false);
    assert.equal(sets[2].unlocked, false);
    assert.equal(sets[3].unlocked, false);
    assert.equal(sets[4].unlocked, false);
    app.renderer.openCollage();
    assert.equal(app.renderer.collagePageIndex, 0);
    app.renderer.render(200, 0.016);
    app.renderer.renderCollageExportCanvas();
  } finally {
    globalThis.wx = prevWx;
    globalThis.requestAnimationFrame = prevRaf;
  }
});

test('Level deduplication & rotation gate catches name, D4 art/layout/sol duplicates, fuzzy similarity, and theme/color repeats', () => {
  // 1) All 100 production levels pass cleanly
  const prod = auditLevelPackDedup(LEVELS, { rotationEnforceFromId: 21 });
  assert.equal(prod.ok, true, `Production pack failed dedup: ${prod.errors.join('; ')}`);

  const baseCorpus = LEVELS.slice(0, 20).map(computeLevelFingerprint);

  // 2) Duplicate name rejected
  const dupName = checkCandidateAgainstCorpus({ ...LEVELS[20], name: '小花' }, baseCorpus);
  assert.equal(dupName.ok, false);
  assert.ok(dupName.errors.some(e => e.includes('画名重复')));

  // 3) Rotated + mirrored + translated art rejected (D4 + translation invariance)
  const lv2 = LEVELS[1];
  const rotMirror = applyD4(lv2.art.length, lv2.art[0].length, lv2.art, lv2.types, lv2.sol, true, 1);
  const paddedArt = ['.' + '.'.repeat(rotMirror.W), ...rotMirror.art.map(r => '.' + r)];
  const paddedTypes = [' ' + ' '.repeat(rotMirror.W), ...rotMirror.types.map(r => ' ' + r)];
  const shiftedSol = /** @type {[number, number, string][]} */ (rotMirror.sol.map(([y, x, d]) => [y + 1, x + 1, d]));
  const dupD4 = checkCandidateAgainstCorpus({
    levelId: 99, name: '翻转爱心', theme: '植物', art: paddedArt, types: paddedTypes, sol: shiftedSol
  }, baseCorpus);
  assert.equal(dupD4.ok, false);
  assert.ok(dupD4.errors.some(e => e.includes('画面完全重复')));
  assert.ok(dupD4.errors.some(e => e.includes('牌型布局指纹重复')));
  assert.ok(dupD4.errors.some(e => e.includes('结构指纹重复')));

  // 4) Near-duplicate art (1 pixel edited from Lv.10) rejected by silhouette/color similarity threshold
  const lv10 = LEVELS[9];
  const tweakedArt = lv10.art.map((r, y) => (y === 0 ? r.replace(/[^.]/, '.') : r));
  const fuzzyDup = checkCandidateAgainstCorpus({
    levelId: 99, name: '相似气球', theme: '日常', art: tweakedArt
  }, baseCorpus);
  assert.equal(fuzzyDup.ok, false);
  assert.ok(fuzzyDup.errors.some(e => e.includes('相似度超限')));

  // 5) Theme 3-window & adjacent dominant color rotation violations rejected
  const rotCorpus = LEVELS.slice(0, 22).map(computeLevelFingerprint); // Lv.21 植物(R), Lv.22 日常(C)
  const badTheme = checkCandidateAgainstCorpus({
    levelId: 23, name: '测试花盆', theme: '植物', art: LEVELS[25].art // same theme as Lv.21 within 3-level window
  }, rotCorpus, { checkRotation: true });
  assert.equal(badTheme.ok, false);
  assert.ok(badTheme.errors.some(e => e.includes('题材轮换违规')));

  const prevDom = rotCorpus[rotCorpus.length - 1].dominantColor;
  const badColor = checkCandidateAgainstCorpus({
    levelId: 23, name: '测试同色', theme: '天象', art: Array.from({ length: 4 }, () => prevDom.repeat(4)) // same dominant color as Lv.22
  }, rotCorpus, { checkRotation: true });
  assert.equal(badColor.ok, false);
  assert.ok(badColor.errors.some(e => e.includes('主色调连排违规')));
});

test('OpenDataContext friend leaderboard: main domain sizes sharedCanvas & openDataContext preserves 1:1 aspect without mutating canvas size', async () => {
  const vm = await import('node:vm');
  const prevWx = globalThis.wx;
  const prevRaf = globalThis.requestAnimationFrame;

  const sharedDraws = [];
  const sharedTransforms = [];
  const sharedCtx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    save() {}, restore() {}, clearRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, fill() {}, stroke() {}, clip() {},
    measureText: t => ({ width: String(t).length * 7 }),
    setTransform(a, b, c, d, e, f) { sharedTransforms.push([a, b, c, d, e, f]); },
    fillText(txt, x, y) { sharedDraws.push({ kind: 'text', txt, x, y }); },
    drawImage() { sharedDraws.push({ kind: 'img' }); }
  };

  // Backing sharedCanvas: starts at default phone window size (390x844) before main domain resizes it
  const sharedCanvas = {
    width: 390,
    height: 844,
    getContext: () => sharedCtx
  };
  /** @type {((msg: any) => void) | null} */
  let openDataOnMessage = null;
  let openDataMutatedCanvasSize = false;

  // Run minigame/openDataContext/index.js inside isolated sandbox with read-only width/height proxy
  // (simulating real iOS WeChat Mini-Game where openDataContext cannot change sharedCanvas dimensions)
  const readOnlySharedProxy = new Proxy(sharedCanvas, {
    set(_target, prop) {
      if (prop === 'width' || prop === 'height') {
        openDataMutatedCanvasSize = true;
        return true; // silently ignored on real WeChat openDataContext!
      }
      return true;
    }
  });

  const openDataCode = fs.readFileSync(path.join(ROOT, 'minigame', 'openDataContext', 'index.js'), 'utf8');
  vm.runInNewContext(openDataCode, {
    wx: {
      loadFont: () => '',
      createImage: () => ({ width: 0, height: 0, onload: null, onerror: null, src: '' }),
      getSharedCanvas: () => readOnlySharedProxy,
      onMessage(cb) { openDataOnMessage = cb; },
      getFriendCloudStorage(opts) {
        opts.success({
          data: [
            {
              nickname: '迅萌龙',
              avatarUrl: '',
              KVDataList: [
                { key: 'cleared_count', value: '20' },
                { key: 'gold_frames', value: '12' },
                { key: 'best_chain', value: '74' }
              ]
            },
            {
              nickname: 'Miles',
              avatarUrl: '',
              KVDataList: [
                { key: 'cleared_count', value: '8' },
                { key: 'gold_frames', value: '5' },
                { key: 'best_chain', value: '36' }
              ]
            }
          ]
        });
      }
    }
  });
  assert.ok(openDataOnMessage, 'openDataContext must register wx.onMessage');

  // Now boot main domain on tall iPhone viewport (390x844) and open Friends tab directly
  const makeNoopCtx = () => ({
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
    fill() {}, stroke() {}, clip() {}, fillRect() {}, fillText() {}, strokeText() {}, drawImage() {},
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter'
  });

  try {
    globalThis.requestAnimationFrame = () => 1;
    globalThis.wx = {
      createCanvas: () => ({ width: 390, height: 844, getContext: () => makeNoopCtx() }),
      createImage: () => ({ width: 1600, height: 2480, src: '' }),
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810, left: 0, right: 390, width: 390, height: 763 } }),
      getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
      getMenuButtonBoundingClientRect: () => ({ left: 296, top: 51, right: 383, bottom: 83, width: 87, height: 32 }),
      getFileSystemManager: () => ({
        readFileSync: (relPath, enc) => fs.readFileSync(path.join(ROOT, 'minigame', relPath.replace(/^\.?\//, '')), enc)
      }),
      getStorageSync: () => '',
      setStorageSync() {},
      onTouchStart() {}, onTouchMove() {}, onTouchEnd() {}, onTouchCancel() {},
      onHide() {}, onShow() {}, showShareMenu() {}, onShareAppMessage() {}, onShareTimeline() {},
      vibrateShort() {}, setInnerAudioOption() {}, createInnerAudioContext: () => ({ play() {}, pause() {}, destroy() {}, onError() {} }),
      createWebAudioContext: () => null, reportEvent() {},
      getOpenDataContext: () => ({
        canvas: sharedCanvas,
        postMessage(msg) {
          if (openDataOnMessage) openDataOnMessage(msg);
        }
      })
    };

    const { WxMiniGameAdapter } = await import('../minigame/src/platform/wx-adapter.js');
    const { bootstrap } = await import('../minigame/src/main.js');
    const app = await bootstrap(new WxMiniGameAdapter());

    // Open friends tab BEFORE drawLeaderboardOverlay ever ran
    app.renderer.openLeaderboard('friends');

    // 1) Main domain must compute true tall-screen list rect & resize sharedCanvas to match exact aspect ratio
    const layout = app.renderer.computeLeaderboardLayout();
    assert.equal(app.renderer.rankListRect.w, layout.listW);
    assert.equal(app.renderer.rankListRect.h, layout.listH);
    const sharedAspect = sharedCanvas.width / sharedCanvas.height;
    const listAspect = layout.listW / layout.listH;
    assert.ok(Math.abs(sharedAspect - listAspect) < 0.01, `sharedCanvas aspect (${sharedAspect.toFixed(3)}) must match list rect (${listAspect.toFixed(3)})`);

    // 2) openDataContext must NEVER try to mutate sharedCanvas.width/height
    assert.equal(openDataMutatedCanvasSize, false, 'openDataContext must never write sharedCanvas.width/height');

    // 3) Last non-identity transform in openDataContext must have equal scaleX and scaleY (zero horizontal stretch!)
    const lastScaled = [...sharedTransforms].reverse().find(t => t[0] !== 1 || t[3] !== 1);
    assert.ok(lastScaled, 'openDataContext should scale onto HiDPI sharedCanvas');
    assert.ok(Math.abs(lastScaled[0] - lastScaled[3]) < 0.02, `scaleX (${lastScaled[0]}) must match scaleY (${lastScaled[3]})`);

    // 4) Both friend nickname AND right-side score metrics must be drawn cleanly inside [0..listW]
    assert.ok(sharedDraws.some(d => d.kind === 'text' && d.txt.includes('迅萌龙')));
    assert.ok(sharedDraws.some(d => d.kind === 'text' && d.txt.includes('20/100 画') && d.x <= layout.listW));
  } finally {
    globalThis.wx = prevWx;
    globalThis.requestAnimationFrame = prevRaf;
  }
});

test('PC/HiDPI DPR resolution & onWindowResize payload prevent blurry desktop canvas', async () => {
  const { resolveOptimalDpr, WxMiniGameAdapter } = await import('../minigame/src/platform/wx-adapter.js');

  // Windows / Mac / DevTools: supersample < 2x by exact 2x integer ratio; keep native 2x..3x
  assert.equal(resolveOptimalDpr(1, 'windows'), 2);
  assert.equal(resolveOptimalDpr(1.25, 'windows'), 2.5);
  assert.equal(resolveOptimalDpr(1.5, 'windows'), 3);
  assert.equal(resolveOptimalDpr(2, 'windows'), 2);
  assert.equal(resolveOptimalDpr(2, 'mac'), 2);
  assert.equal(resolveOptimalDpr(1, 'devtools'), 2);
  // Mobile: preserve native pixelRatio up to 3x
  assert.equal(resolveOptimalDpr(3, 'ios'), 3);
  assert.equal(resolveOptimalDpr(2, 'ios'), 2);
  assert.equal(resolveOptimalDpr(1.5, 'android'), 1.5);
  assert.equal(resolveOptimalDpr(4, 'android'), 3);
  // Inferred initial canvas ratio catches under-reported pixelRatio
  assert.equal(resolveOptimalDpr(1, 'ios', 2), 2);

  // Verify WxMiniGameAdapter reads wx.getDeviceInfo().platform & forwards onWindowResize payload
  const prevWx = globalThis.wx;
  /** @type {((res?: any) => void) | null} */
  let resizeHandler = null;
  try {
    globalThis.wx = /** @type {any} */ ({
      createCanvas: () => ({ width: 486, height: 845, getContext: () => ({ fillStyle: '', fillRect() {} }) }),
      getWindowInfo: () => ({ windowWidth: 486, windowHeight: 845, pixelRatio: 1 }),
      getDeviceInfo: () => ({ platform: 'windows' }),
      onWindowResize: cb => { resizeHandler = cb; },
      showShareMenu() {}, onShareAppMessage() {}, onShareTimeline() {}
    });
    const adapter = new WxMiniGameAdapter();
    const m0 = adapter.getViewportMetrics();
    assert.equal(m0.width, 486);
    assert.equal(m0.height, 845);
    assert.equal(m0.dpr, 2, 'Windows PC with pixelRatio=1 must upgrade to crisp 2x backing resolution');

    /** @type {any} */
    let resizedMetrics = null;
    adapter.onResize(m => { resizedMetrics = m; });
    assert.ok(resizeHandler, 'onResize must register wx.onWindowResize');
    resizeHandler({ size: { windowWidth: 520, windowHeight: 900 } });
    assert.equal(resizedMetrics.width, 520);
    assert.equal(resizedMetrics.height, 900);
    assert.equal(resizedMetrics.dpr, 2);
  } finally {
    globalThis.wx = prevWx;
  }
});

test('iOS fractional scale: drawNineSlice snaps joins to exact physical pixels & drawBoardFrame draws all 4 skins seamlessly', async () => {
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');
  const { drawBoardFrame } = await import('../minigame/src/renderer/board-decor.js');
  const { SKINS } = await import('../minigame/src/core/constants.js');

  // 1) Verify UIAtlas.drawNineSlice snaps every tile boundary to exact integer physical pixels at iOS scale 3.275
  const atlas = new UIAtlas(/** @type {any} */ ({}));
  atlas.sheetImage = /** @type {any} */ ({ width: 1600, height: 2904 });
  atlas.frames = {
    banner_wood_bar: { x: 10, y: 20, w: 300, h: 100, nineSlice: [32, 32, 32, 32] }
  };
  atlas.loaded = true;

  const sc = 3.275; // iPhone 393px * 3x DPR / 360 logicalW
  /** @type {Array<{ dx: number; dy: number; dw: number; dh: number }>} */
  const calls = [];
  const mockCtx = /** @type {any} */ ({
    getTransform: () => ({ a: sc, b: 0, c: 0, d: sc, e: 0, f: 0 }),
    drawImage(_img, _sx, _sy, _sw, _sh, dx, dy, dw, dh) {
      calls.push({ dx, dy, dw, dh });
    }
  });
  assert.equal(atlas.drawNineSlice(mockCtx, 'banner_wood_bar', 12, 106, 336, 46, 0.36), true);
  assert.equal(calls.length, 9);
  for (const c of calls) {
    for (const edge of [c.dx, c.dx + c.dw, c.dy, c.dy + c.dh]) {
      const phys = edge * sc;
      assert.ok(
        Math.abs(phys - Math.round(phys)) < 1e-6,
        `9-slice boundary ${edge} must land on integer physical pixel (got ${phys})`
      );
    }
  }

  // 2) Verify drawBoardFrame renders all 4 skins + modal override smoothly without 9-slice drawImage calls
  for (const skin of SKINS) {
    let fills = 0;
    let strokes = 0;
    let images = 0;
    const vctx = /** @type {any} */ ({
      fillStyle: '', strokeStyle: '', lineWidth: 1,
      save() {}, restore() {}, beginPath() {}, closePath() {},
      moveTo() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      fill() { fills++; },
      stroke() { strokes++; },
      drawImage() { images++; }
    });
    drawBoardFrame(vctx, skin, 12, 104, 348, 360, 0.36);
    assert.ok(fills >= 4, `${skin.id} board frame should render continuous filled layers`);
    assert.ok(strokes >= 3, `${skin.id} board frame should render crisp vector strokes`);
    assert.equal(images, 0, `${skin.id} board frame must not rely on 9-slice raster tiles`);
  }
});

test('Mascot 4-frame animation & 2nd-order spring physics: organic timing, crossfade, drag anticipation, undo/hint & 3-tap streak', async () => {
  const { selectMascotFrame, drawLiveMascot, triggerMascotPet, onMascotHint, onMascotUndo } = await import(
    '../minigame/src/renderer/mascot-controller.js'
  );
  const { getSkinById } = await import('../minigame/src/core/constants.js');

  // 1) Every animal & pose cycles smoothly through all 4 frames [0, 1, 2, 3]
  for (const skinId of ['sakura_cat', 'starlight_whale', 'bamboo_panda']) {
    for (const pose of /** @type {const} */ (['idle', 'watch', 'combo', 'pet'])) {
      const seen = new Set();
      for (let t = 0; t < 4000; t += 40) {
        seen.add(selectMascotFrame(skinId, pose, t));
      }
      assert.deepEqual([...seen].sort(), [0, 1, 2, 3], `${skinId}.${pose} must traverse all 4 animation frames`);
    }
  }

  // 2) Verify 2nd-order hop gravity + landing squash + crossfade + drag anticipation + 3-tap super-delight
  const { engine } = makeEngine();
  engine.save.data.unlockedSkins = ['warm_wood', 'sakura_cat', 'starlight_whale', 'bamboo_panda'];
  engine.equipSkin('sakura_cat');
  const skin = getSkinById('sakura_cat');
  const snap = engine.getSnapshot();

  /** @type {Array<{ name: string; alpha: number }>} */
  const drawnSprites = [];
  const alphaStack = [];
  const ctx = /** @type {any} */ ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    save() { alphaStack.push(this.globalAlpha); },
    restore() { if (alphaStack.length) this.globalAlpha = alphaStack.pop(); },
    translate() {}, rotate() {}, scale() {}, transform() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}
  });
  const fakeRenderer = /** @type {any} */ ({
    engine,
    getSkin: () => skin,
    logicalH: 760,
    overlay: 'none',
    hitBoxes: [],
    dragVisual: null,
    board: { frameX: 6, frameY: 160, frameW: 348, frameH: 360 },
    atlas: {
      has: () => true,
      drawSprite(_ctx, name) { drawnSprites.push({ name, alpha: _ctx.globalAlpha }); return true; }
    },
    mascot: {
      pose: 'idle', poseUntilMs: 0, poseEnteredMs: 0,
      springStartMs: -9999, springStrength: 0,
      lookTargetX: 0, lookCurrentX: 0,
      petCount: 0, petStreak: 0, lastPetMs: -9999, lastComboChimeMs: -9999,
      scaleOffY: 0, scaleVelY: 0, hopY: 0, hopVelY: 0,
      skewX: 0, skewVelX: 0, rotOff: 0, rotVel: 0,
      prevSp: null, currSp: null, fadeT: 1, fadeDur: 0.08,
      lastFrameIdx: -1, lastSkinId: '', fx: []
    }
  });

  // Drag preview activates watch anticipation & leans toward aimed column
  fakeRenderer.dragVisual = { cellIndex: snap.level.W - 1, dir: '>' };
  drawLiveMascot(fakeRenderer, ctx, skin, snap, 100, 0.016);
  assert.equal(fakeRenderer.mascot.pose, 'watch');
  assert.ok(fakeRenderer.mascot.lookTargetX > 0.8);
  fakeRenderer.dragVisual = null;

  // Undo & Hint micro-reactions
  onMascotUndo(fakeRenderer, 200);
  assert.ok(Math.abs(fakeRenderer.mascot.rotVel) > 0.5);
  onMascotHint(fakeRenderer, 0, 260);
  assert.ok(fakeRenderer.mascot.lookTargetX <= -0.9);
  assert.ok(fakeRenderer.mascot.hopVelY < 0);

  // 3 rapid pets trigger super-delight combo jump & gravity landing cushion
  triggerMascotPet(fakeRenderer, 300);
  assert.equal(fakeRenderer.mascot.pose, 'pet');
  triggerMascotPet(fakeRenderer, 450);
  triggerMascotPet(fakeRenderer, 600);
  assert.equal(fakeRenderer.mascot.pose, 'combo', '3 rapid pets should trigger joyful combo super-hop');
  assert.ok(fakeRenderer.mascot.hopVelY < -140);

  let sawAirborne = false;
  for (let step = 1; step <= 45; step++) {
    const prevCount = drawnSprites.length;
    drawLiveMascot(fakeRenderer, ctx, skin, snap, 600 + step * 16, 0.016);
    if (fakeRenderer.mascot.hopY < -2) sawAirborne = true;
    assert.equal(drawnSprites.length - prevCount, 1, 'Each frame must draw exactly one solid mascot cel (zero double-draw flicker)');
    assert.equal(drawnSprites[drawnSprites.length - 1].alpha, 1, 'Mascot cel draw must stay 100% opaque (zero alpha-dip flicker)');
  }
  assert.equal(sawAirborne, true, '2nd-order hop physics should lift mascot cleanly off the awning');
  assert.ok(Number.isFinite(fakeRenderer.mascot.scaleOffY) && Number.isFinite(fakeRenderer.mascot.skewX));
});

test('ScrollPhysics: momentum fling, tap-to-stop, pause-cancel, rubber-band bounce-back & smooth wheel', async () => {
  const { ScrollPhysics } = await import('../minigame/src/renderer/scroll-physics.js');
  const sp = new ScrollPhysics();
  sp.setBounds(1200);

  // 1) Fast upward swipe produces smooth momentum glide after release
  sp.beginDrag(1000);
  sp.moveDrag(28, 1016);
  sp.moveDrag(32, 1032);
  sp.moveDrag(36, 1048);
  const atRelease = sp.offset;
  sp.endDrag(1056);
  assert.ok(sp.velocity > 900, `Expected high fling velocity, got ${sp.velocity}`);

  // Step 10 frames (~160ms): should glide further smoothly and decelerate
  for (let i = 0; i < 10; i++) sp.step(1 / 60);
  assert.ok(sp.offset > atRelease + 100, 'Momentum should carry list well past release offset');
  const midSpeed = sp.velocity;
  assert.ok(midSpeed > 150, 'Should still be flinging mid-glide');

  // 2) Tapping during a fast fling halts inertia and reports wasFlinging=true (suppresses accidental tap)
  const wasFlinging = sp.beginDrag(1220);
  assert.equal(wasFlinging, true);
  assert.equal(sp.velocity, 0);
  sp.endDrag(1230);

  // 3) Holding still > 90ms before releasing must NOT launch unexpected fling
  sp.beginDrag(2000);
  sp.moveDrag(40, 2016);
  sp.endDrag(2150);
  assert.equal(sp.velocity, 0, 'Pausing before release should zero out fling velocity');

  // 4) Pulling past top boundary engages rubber-band resistance & critically damped spring bounce-back
  sp.jumpTo(0);
  sp.beginDrag(3000);
  sp.moveDrag(-120, 3016);
  assert.ok(sp.offset < 0 && sp.offset > -120, `Rubber-band should resist overscroll: offset=${sp.offset}`);
  sp.endDrag(3032);
  for (let i = 0; i < 60; i++) sp.step(1 / 60);
  assert.equal(sp.offset, 0, 'Critically damped spring should settle cleanly back to 0');
  assert.equal(sp.velocity, 0);

  // 5) Smooth wheel easing & animated jump
  sp.addWheel(200);
  const firstStep = sp.step(1 / 60);
  assert.ok(firstStep.offset > 0 && firstStep.offset < 200, 'Wheel should ease smoothly rather than snapping');
  for (let i = 0; i < 60; i++) sp.step(1 / 60);
  assert.ok(Math.abs(sp.offset - 200) < 0.5, `Wheel should converge to target 200, got ${sp.offset}`);

  sp.animateTo(800);
  sp.step(1 / 60);
  assert.ok(sp.offset > 200 && sp.offset < 800, 'animateTo should smoothly interpolate');
  for (let i = 0; i < 90; i++) sp.step(1 / 60);
  assert.ok(Math.abs(sp.offset - 800) < 0.5);
});

test('PagerPhysics: flick-velocity album page flip, rubber-band edge drag & spring settle', async () => {
  const { PagerPhysics } = await import('../minigame/src/renderer/scroll-physics.js');
  const pager = new PagerPhysics();
  pager.setPageCount(5);
  pager.jumpToPage(0);

  // 1) Quick short left flick (< 24% width, high speed) still flips from page 0 -> page 1
  pager.beginDrag(1000);
  pager.moveDrag(-20, 300, 1016);
  pager.moveDrag(-25, 300, 1032);
  const next = pager.endDrag(300, 1040);
  assert.equal(next, 1, 'Fast short flick should advance to next collage set');
  for (let i = 0; i < 60; i++) pager.step(1 / 60);
  assert.equal(pager.pos, 1, 'Spring should settle exactly on page 1');

  // 2) Pulling right past page 0 edge applies rubber-band clamp and snaps back to 0
  pager.jumpToPage(0);
  pager.beginDrag(2000);
  pager.moveDrag(180, 300, 2016);
  assert.ok(pager.pos < 0 && pager.pos >= -0.28, `Edge pull must stay within rubber-band limit, got ${pager.pos}`);
  const stayed = pager.endDrag(300, 2150);
  assert.equal(stayed, 0);
  for (let i = 0; i < 60; i++) pager.step(1 / 60);
  assert.equal(pager.pos, 0);
});

test('Pure 1x1 Glossy Pixel Art (<=16x16): zero drawImage upscaling blur across drawCellTile, ensureFusedCache & drawMiniArt', async () => {
  const { drawCellTile, ensureFusedCache } = await import('../minigame/src/renderer/board-renderer.js');
  const { drawMiniArt } = await import('../minigame/src/renderer/ui-widgets.js');

  const fillCalls = [];
  const pathFillCalls = [];
  const drawCalls = [];

  function makeRecCtx() {
    let fillStyle = '#000000';
    return /** @type {any} */ ({
      get fillStyle() { return fillStyle; },
      set fillStyle(v) { fillStyle = v; },
      save() {},
      restore() {},
      scale() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      arcTo() {},
      closePath() {},
      stroke() {},
      fill() {
        pathFillCalls.push({ fillStyle });
      },
      fillRect(x, y, w, h) {
        fillCalls.push({ x, y, w, h, fillStyle });
      },
      drawImage(img, dx, dy, dw, dh) {
        drawCalls.push({ img, dx, dy, dw, dh });
      }
    });
  }

  const fakePlatform = /** @type {any} */ ({
    createOffscreenCanvas(w, h) {
      return { width: w, height: h, getContext: () => makeRecCtx() };
    }
  });

  const lv1 = compileLevel(LEVELS.find(l => l.levelId === 1));
  const lv4 = compileLevel(LEVELS.find(l => l.levelId === 4));
  const lv54 = compileLevel(LEVELS.find(l => l.levelId === 54));
  const lv99 = compileLevel(LEVELS.find(l => l.levelId === 99));
  const lv100 = compileLevel(LEVELS.find(l => l.levelId === 100));

  assert.equal(lv1.W, 5);
  assert.equal(lv4.W, 10);
  assert.equal(lv54.W, 16);
  assert.equal(lv99.W, 16);
  assert.equal(lv99.total, 244);
  assert.equal(lv100.W, 16);

  const mockRenderer = /** @type {any} */ ({
    platform: fakePlatform,
    vp: { dpr: 3 },
    scale: 1,
    board: { cellSize: 19, gap: 1.5 },
    fusedCache: null,
    fusedCacheKey: '',
    isHdMode(lv) { return Boolean(lv); }
  });

  // 1) drawCellTile renders glossy 1x1 enamel pixel brick purely via vector paths (ZERO drawImage!)
  const ctx = makeRecCtx();
  const firstPresent = lv54.present.findIndex(v => v === 1);
  drawCellTile(mockRenderer, ctx, lv54, firstPresent, 10, 20, 19, 0);
  assert.equal(drawCalls.length, 0, 'drawCellTile must NEVER call drawImage for pixel tiles');
  assert.ok(pathFillCalls.length >= 3, 'Glossy 1x1 pixel brick must render base fill, bevel shadow & top gleam');

  // 2) ensureFusedCache bakes seamless 1x1 masterpiece at exact W*step x H*step with zero drawImage upscaling
  fillCalls.length = 0;
  drawCalls.length = 0;
  ensureFusedCache(mockRenderer, lv99);
  assert.equal(drawCalls.length, 0, 'ensureFusedCache must bake via crisp vector fillRects, never drawImage');
  assert.ok(fillCalls.length >= lv99.total, 'ensureFusedCache must render all 244 pixels of Lv.99 Ocean Sunrise');
  assert.ok(mockRenderer.fusedCache && mockRenderer.fusedCache.width > 0 && mockRenderer.fusedCache.height > 0);

  // 3) drawMiniArt renders crisp 1x1 outlined thumbnail for gallery/splash/collage with zero drawImage blur
  fillCalls.length = 0;
  drawCalls.length = 0;
  drawMiniArt(mockRenderer, ctx, lv100, 0, 0, 64, 64);
  assert.equal(drawCalls.length, 0, 'drawMiniArt must draw crisp 1x1 vector rects directly');
  assert.ok(fillCalls.length >= lv100.total * 2, 'drawMiniArt must render both contour and all pixels of Lv.100 Unicorn');
});

test('DominoCache: all 4 skins preserve their bespoke AI domino emblems & palettes even at 16x16 cellSize (19px)', async () => {
  const { SKINS } = await import('../minigame/src/core/constants.js');
  const { DominoCache } = await import('../minigame/src/renderer/domino-cache.js');

  /** @type {string[]} */
  const drawnTexts = [];
  const makeCtx = () => ({
    font: '',
    textAlign: '',
    textBaseline: '',
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    arc() {},
    closePath() {},
    fill() {},
    stroke() {},
    translate() {},
    rotate() {},
    fillText(txt) {
      drawnTexts.push(String(txt));
    },
    createLinearGradient() {
      return { addColorStop() {} };
    }
  });
  const fakePlatform = /** @type {any} */ ({
    createOffscreenCanvas(w, h) {
      return { width: w, height: h, getContext() { return makeCtx(); } };
    }
  });

  const expectedBySkin = {
    warm_wood: {
      normal: null,
      split: 'domino_emblem_split'
    },
    starlight_whale: {
      normal: 'domino_whale_normal',
      split: 'domino_whale_split'
    },
    sakura_cat: {
      normal: 'domino_sakura_normal',
      split: 'domino_sakura_split'
    },
    bamboo_panda: {
      normal: 'domino_panda_normal',
      split: 'domino_panda_split'
    }
  };

  for (const skin of SKINS) {
    /** @type {string[]} */
    const drawnSprites = [];
    drawnTexts.length = 0;
    const mockAtlas = /** @type {any} */ ({
      has(name) { return Boolean(name); },
      drawSprite(_ctx, name, _x, _y, w, h) {
        assert.ok(w > 0 && h > 0, `sprite ${name} must have positive size`);
        drawnSprites.push(name);
        return true;
      }
    });

    const cache = new DominoCache(fakePlatform);
    cache.ensure(19, 3, skin, mockAtlas);

    const exp = expectedBySkin[skin.id];
    assert.ok(exp, `unexpected skin id ${skin.id}`);
    if (exp.normal) {
      assert.ok(
        drawnSprites.includes(exp.normal),
        `${skin.id} must draw its custom normal emblem ${exp.normal} even at 16x16 (cellSize=19)`
      );
    }
    assert.ok(
      drawnSprites.includes(exp.split),
      `${skin.id} must draw its custom split emblem ${exp.split} even at 16x16 (cellSize=19)`
    );
    for (const arrow of ['domino_emblem_up', 'domino_emblem_right', 'domino_emblem_down', 'domino_emblem_left']) {
      assert.ok(drawnSprites.includes(arrow), `${skin.id} must draw AI arrow ${arrow}`);
    }
    assert.ok(drawnTexts.includes('×2') && drawnTexts.includes('1'), `${skin.id} must bake Heavy intact (×2) and cracked (1) labels`);
    assert.ok(cache.canvas && cache.canvas.width === cache.slotPhys * 9, `${skin.id} must allocate all 9 domino cache slots`);
  }
});

test('P0-1 Live residual hint solver: solves valid off-sol branches within remaining pushes while preserving OFF_PATH on dead-ends', () => {
  const { engine } = makeEngine();

  // Find a 2-push level whose sol[1] can be pushed first and still leaves a 1-push win
  let testedLevelId = -1;
  for (const def of LEVELS) {
    if (def.limit !== 2 || def.sol.length !== 2) continue;
    const lv = compileLevel(def);
    const [y1, x1, d1] = def.sol[1];
    const [y0, x0, d0] = def.sol[0];
    const r1 = simulatePush(lv.H, lv.W, lv.present, lv.types, new Uint8Array(lv.W * lv.H), y1, x1, d1);
    if (r1.nextFallen[y0 * lv.W + x0]) continue;
    const r2 = simulatePush(lv.H, lv.W, lv.present, lv.types, r1.nextFallen, y0, x0, d0);
    if (countStanding(lv.present, r2.nextFallen, lv.types) === 0) {
      testedLevelId = def.levelId;
      break;
    }
  }
  assert.ok(testedLevelId > 0, 'Expected at least one order-independent 2-push level');

  engine.loadLevelById(testedLevelId, false);
  const lv = engine.currentLevel();
  const [y1, x1, d1] = lv.def.sol[1];
  // Push sol[1] first (diverges from sol[0])
  assert.equal(engine.pushCell(y1 * lv.W + x1, d1), true);
  engine.completeCascade();
  assert.equal(engine.ended, 'playing');

  // Live residual solver should find a valid winning move instead of falsely reporting OFF_PATH
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.ok(engine.activeHint, 'Residual hint must produce an actionable move');
  const h = /** @type {{ y: number; x: number; dir: any }} */ (engine.activeHint);
  assert.equal(engine.pushCell(h.y * lv.W + h.x, h.dir), true);
  engine.completeCascade();
  assert.equal(engine.ended, 'won', 'Executing live residual hint must clear the level');
});

test('P0-3 ParticlePool ring overwrite & differentiated sparks keep late-chain bursts alive at 200+ chains', async () => {
  const { ParticlePool } = await import('../minigame/src/renderer/particle-pool.js');
  const pool = new ParticlePool(384);
  for (let i = 0; i < 160; i++) {
    pool.spawnDust(100, 100, 1, 0, ['#fff']);
  }
  assert.equal(pool.count, 384, 'Pool must saturate cleanly at 384 without growing');

  // Late-chain split starburst (shape=1) and turn spark (shape=2) must overwrite oldest slots rather than drop
  pool.spawnSplitBurst(150, 150, ['#ffd27a']);
  pool.spawnTurnSpark(160, 160, 1, 0);
  let stars = 0;
  let circles = 0;
  for (let i = 0; i < pool.count; i++) {
    if (pool.shape[i] === 1) stars++;
    if (pool.shape[i] === 2) circles++;
  }
  assert.ok(stars >= 6, `Expected >= 6 split star particles after saturation, got ${stars}`);
  assert.ok(circles >= 4, `Expected >= 4 turn spark particles after saturation, got ${circles}`);
});

test('P0-4 Full 4-skin compatibility: ambient backdrop & themed innerBg panels render cleanly across all 4 skins', async () => {
  const { SKINS } = await import('../minigame/src/core/constants.js');
  const { drawBoardFrame, drawSkinAmbientBackdrop } = await import('../minigame/src/renderer/board-decor.js');

  for (const skin of SKINS) {
    let ops = 0;
    const ctx = /** @type {any} */ ({
      fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      fillRect() { ops++; },
      fill() { ops++; },
      stroke() { ops++; }
    });
    drawSkinAmbientBackdrop(ctx, skin, 360, 760, 1234, 1.0);
    assert.ok(ops >= 15, `${skin.id} ambient backdrop should draw veil and drifting motes`);

    ops = 0;
    drawBoardFrame(ctx, skin, 12, 520, 336, 84, 0.28, '#faf0dc');
    assert.ok(ops >= 7, `${skin.id} themed innerBg panel frame must render complete layered molding`);
  }
});

test('P0-2 & P0-5: smart standing-cell snap, instant turn-tile preview, pressed-button cancel-on-drag-out & pop animations', async () => {
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { drawSwipePreview } = await import('../minigame/src/renderer/board-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');

  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {}, drawImage() {},
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null })
  });
  const { engine } = makeEngine();
  engine.loadLevelById(54, false); // 16x16 dense board
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  const lv = engine.currentLevel();
  const { gridX, gridY, cellSize, gap } = renderer.board;
  const step = cellSize + gap;

  // 1) Find a standing cell adjacent to an empty cell and verify tight edge snap
  let targetIdx = -1;
  let emptyNeighborX = 0;
  let emptyNeighborY = 0;
  for (let y = 0; y < lv.H && targetIdx < 0; y++) {
    for (let x = 0; x < lv.W && targetIdx < 0; x++) {
      const i = y * lv.W + x;
      if (!lv.present[i]) continue;
      if (x > 0 && !lv.present[i - 1]) {
        targetIdx = i;
        // Touch 3px outside the left edge of the standing cell (inside adjacent empty cell)
        emptyNeighborX = gridX + x * step - 3;
        emptyNeighborY = gridY + y * step + cellSize * 0.5;
      }
    }
  }
  assert.ok(targetIdx >= 0);
  assert.equal(renderer.hitTestStandingCell(emptyNeighborX, emptyNeighborY), targetIdx, 'Near-edge miss should snap onto adjacent standing domino');
  assert.equal(renderer.hitTestStandingCell(1, 1), -1, 'Far tap outside board must not falsely snap');

  // 2) Turn domino shows directional preview arrow immediately when pressed (dir === null)
  const turnIdx = lv.types.findIndex((t, i) => lv.present[i] && t && t !== '.' && t !== '+');
  assert.ok(turnIdx >= 0);
  renderer.dragVisual = { cellIndex: turnIdx, dir: null };
  let previewStrokes = 0;
  let previewFills = 0;
  const pctx = /** @type {any} */ ({
    ...makeCtx(),
    fill() { previewFills++; },
    stroke() { previewStrokes++; }
  });
  drawSwipePreview(renderer, pctx, engine.getSnapshot());
  assert.ok(previewStrokes >= 2 && previewFills >= 1, 'Pressing a turn domino must immediately draw its fixed direction preview arrow');

  // 3) Modal & end-panel elastic pop-in progression & high-combo praise tiers
  renderer.overlayOpenMs = 1000;
  const midPop = renderer.getModalPopState(1080);
  assert.ok(midPop.alpha > 0 && midPop.alpha < 1 && midPop.scale > 0.92);
  const donePop = renderer.getModalPopState(1300);
  assert.deepEqual(donePop, { scale: 1, alpha: 1 });

  renderer.onCascadeFinishedVisual(145, 2000);
  assert.equal(renderer.comboTier, 3);
  assert.match(renderer.comboLabel, /绝美大连锁/);
});

test('P0-2 & P0-5 InputController: pressed-button drag-out cancel, release-inside dispatch & cascade tap speedup', async () => {
  const { bindInputController } = await import('../minigame/src/app/input-controller.js');
  const { engine } = makeEngine();
  engine.loadLevelById(1, false);

  /** @type {((p: { x: number; y: number }) => void) | null} */
  let onDown = null;
  /** @type {((p: { x: number; y: number }) => void) | null} */
  let onMove = null;
  /** @type {(() => void) | null} */
  let onUp = null;

  const platform = /** @type {any} */ ({
    onPointerDown(cb) { onDown = cb; },
    onPointerMove(cb) { onMove = cb; },
    onPointerUp(cb) { onUp = cb; },
    onResize() {},
    onLifecycle() {},
    getLaunchOptions() { return {}; },
    onAppShow() {},
    hideNativeFeedbackButton() {},
    hideNativeUserInfoButton() {}
  });
  const sound = /** @type {any} */ ({ ensureReady() {}, onLifecycle() {}, playTap() {} });
  const cloudSync = /** @type {any} */ ({ ready: false });
  const btnHit = { id: 'hint', x: 100, y: 620, w: 80, h: 42 };
  const renderer = /** @type {any} */ ({
    screen: 'play',
    overlay: 'none',
    pressedHit: null,
    dragVisual: null,
    board: { frameX: 10, frameY: 140, frameW: 340, frameH: 340 },
    galleryListRect: { x: 0, y: 0, w: 0, h: 0 },
    skinsListRect: { x: 0, y: 0, w: 0, h: 0 },
    collageListRect: { x: 0, y: 0, w: 0, h: 0 },
    rankListRect: { x: 0, y: 0, w: 0, h: 0 },
    screenToLogical: (x, y) => ({ x, y }),
    hitTestUI: (x, y) => (x >= btnHit.x && x <= btnHit.x + btnHit.w && y >= btnHit.y && y <= btnHit.y + btnHit.h ? btnHit : null),
    hitTestStandingCell: () => -1,
    resize() {}
  });

  /** @type {string[]} */
  const dispatched = [];
  let speedUpCount = 0;

  bindInputController({
    platform,
    engine,
    sound,
    renderer,
    cloudSync,
    totalLevels: LEVELS.length,
    getNowMs: () => 1000,
    dispatchAction: id => dispatched.push(id),
    speedUpCascade: () => { speedUpCount++; }
  });

  assert.ok(onDown && onMove && onUp);

  // 1) Press inside button -> sets pressedHit without dispatching yet -> drag out & release cancels
  onDown({ x: 140, y: 640 });
  assert.equal(renderer.pressedHit?.id, 'hint');
  assert.equal(dispatched.length, 0);
  onMove({ x: 240, y: 640 });
  assert.equal(renderer.pressedHit, null, 'Dragging outside button must clear pressed visual state');
  onUp();
  assert.equal(dispatched.length, 0, 'Releasing outside button must cancel action');

  // 2) Press inside button and release inside -> dispatches once and clears pressedHit
  onDown({ x: 140, y: 640 });
  assert.equal(renderer.pressedHit?.id, 'hint');
  onUp();
  assert.equal(renderer.pressedHit, null);
  assert.deepEqual(dispatched, ['hint']);

  // 3) Tapping inside board while cascade is running triggers speedUpCascade
  const lv1 = engine.currentLevel();
  const [sy, sx, sd] = lv1.def.sol[0];
  assert.equal(engine.pushCell(sy * lv1.W + sx, sd), true);
  assert.equal(engine.busy, true);
  onDown({ x: 180, y: 300 });
  assert.equal(speedUpCount, 1, 'Tapping inside board frame during cascade should accelerate playback');
});

test('P1-1 Smooth Lv.1-10 difficulty ramp & distinct Lv.1-5 novice onboarding tips', async () => {
  const { getLevelOnboardingTip } = await import('../minigame/src/renderer/screens/play-hud.js');
  const first7 = LEVELS.slice(0, 7).map(compileLevel);
  // No cliff jump between Lv.2 (34) and Lv.3 (<=70); smooth ramp through Lv.7 (<=130)
  assert.equal(first7[0].total, 22);
  assert.equal(first7[1].total, 34);
  assert.ok(first7[2].total >= 45 && first7[2].total <= 75, `Lv.3 should sit gently around 60 dominoes (got ${first7[2].total})`);
  assert.ok(first7[3].total >= 65 && first7[3].total <= 95, `Lv.4 should sit gently around 80 dominoes (got ${first7[3].total})`);
  assert.equal(first7[4].def.limit, 1, 'Lv.5 must remain a 1-push reward stage');
  assert.ok(first7[6].total >= 95 && first7[6].total <= 135, `Lv.7 should bridge 10x11 and 14x14+ (got ${first7[6].total})`);

  const tips = [1, 2, 3, 4, 5].map(id => getLevelOnboardingTip(id));
  assert.equal(new Set(tips).size, 5, 'Lv.1-5 must each have a distinct lightweight onboarding tip');
});

test('P1-2 & P1-4: clickable gold-frame pill, 20-level ribbons, always-openable collection wall & collector export seal', async () => {
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');
  const { createActionDispatcher } = await import('../minigame/src/app/action-dispatcher.js');

  /** @type {string[]} */
  const texts = [];
  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    setLineDash() {}, fillRect() {}, fill() {}, stroke() {}, strokeText() {}, drawImage() {},
    fillText(t) { texts.push(String(t)); },
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null }),
    reportEvent() {}
  });
  const { engine, save } = makeEngine();
  save.data.profile.nickname = '星海小画师';
  // Clear only Lv.1 (non-gold) so collage has 0 unlocked sets yet!
  save.data.clearedLevels[1] = { bestChain: 22, perfect: false, bestPushes: 1 };
  save.data.highestUnlockedLevel = 2;

  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  renderer.screen = 'select';
  renderer.render(100, 0.016);

  // 1) Top-left gold pill is clickable & collage button is ALWAYS enabled even at 1/20 cleared
  const goldHit = renderer.hitBoxes.find(b => b.id === 'jump_gold');
  const collageHit = renderer.hitBoxes.find(b => b.id === 'open_collage');
  assert.ok(goldHit, 'Gallery must expose clickable jump_gold pill');
  assert.ok(collageHit && !collageHit.disabled, 'Gallery collage button must be openable as a live collection wall before 20 clears');
  assert.ok(texts.some(t => t.includes('第 1~20 画')), 'Gallery must draw 20-level section ribbons');

  // 2) Tapping jump_gold jumps straight into Lv.1 to earn missing gold frame
  const sound = /** @type {any} */ ({ playTap() {}, playUndo() {}, ensureReady() {}, playSkinPreview() {} });
  const dispatch = createActionDispatcher({
    platform, engine, save, sound, renderer, cloudSync: /** @type {any} */ ({}), totalLevels: LEVELS.length, getNowMs: () => 200
  });
  dispatch('jump_gold');
  assert.equal(renderer.screen, 'play');
  assert.equal(engine.currentLevel().def.levelId, 1);

  // 3) Opening collage at 1/20 renders collection wall & export canvas includes collector signature + seal stamp
  texts.length = 0;
  renderer.openCollage();
  assert.equal(renderer.overlay, 'collage');
  renderer.render(220, 0.016);
  assert.ok(texts.some(t => t.includes('点亮整套即可保存海报')), 'Incomplete collage page should explain unlock progress');

  texts.length = 0;
  renderer.renderCollageExportCanvas();
  assert.ok(texts.some(t => t.includes('画师：星海小画师')), 'Exported collage poster must include player collector signature');
  assert.ok(texts.some(t => t === '推出' || t === '完美'), 'Exported collage poster must include vermilion studio seal stamp');
});

test('P1-3 Skins modal 3-domino preview & live sound/mascot audition across all 4 skins without mutating active style', async () => {
  const { SKINS } = await import('../minigame/src/core/constants.js');
  const { SoundEngine } = await import('../minigame/src/audio/sound-engine.js');
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');

  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {}, drawImage() {},
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  let audioNotes = 0;
  const makeNode = () => ({
    type: 'sine',
    frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() { return undefined; }, // iOS WeChat returns undefined!
    start() { audioNotes++; },
    stop() {}
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null }),
    createAudioContext: () => ({
      currentTime: 0, sampleRate: 44100, state: 'running', destination: {},
      createOscillator: makeNode, createGain: makeNode, createBiquadFilter: makeNode,
      createBuffer: () => ({ getChannelData: () => new Float32Array(32) })
    }),
    vibrateShort() {}
  });
  const { engine } = makeEngine();
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  renderer.overlay = 'skins';
  renderer.render(100, 0.016);

  const previewHits = renderer.hitBoxes.filter(b => b.id === 'preview_skin_sound');
  assert.equal(previewHits.length, SKINS.length, 'Every skin card must expose a clickable sound audition preview swatch');

  const sound = new SoundEngine(platform);
  sound.ensureReady();
  sound.soundStyle = 'wood';
  for (const s of SKINS) {
    const before = audioNotes;
    sound.playSkinPreview(s.id, s.soundStyle);
    assert.ok(audioNotes > before, `playSkinPreview must synthesize notes for ${s.id}`);
    assert.equal(sound.soundStyle, 'wood', 'playSkinPreview must never mutate active soundStyle');
  }
});

test('P1-5 & P1-6: compact legend on Lv.6+ reclaims board height & toggles skin-matched ? rule popover', async () => {
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');

  /** @type {string[]} */
  const texts = [];
  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, drawImage() {}, strokeText() {},
    fillText(t) { texts.push(String(t)); },
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  // Compact 360x640 phone screen where reclaiming ~28px directly benefits tall grids
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 640, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 640, dpr: 2, safeTop: 12, safeBottom: 10, capsuleRect: null })
  });
  const { engine } = makeEngine();
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  renderer.screen = 'play';

  // Lv.1 (novice): legend is expanded inline, no '?' toggle button
  engine.loadLevelById(1, false);
  renderer.syncLevelVisuals(100);
  renderer.render(120, 0.016);
  assert.equal(renderer.hitBoxes.some(b => b.id === 'toggle_legend_tip'), false, 'Lv.1 should show full inline legend instead of collapsed ? toggle');

  // Lv.54 (16x16 dense grid, > 5): legend collapses into '?' button & popover renders on toggle
  engine.loadLevelById(54, false);
  renderer.syncLevelVisuals(200);
  texts.length = 0;
  renderer.render(220, 0.016);
  assert.ok(renderer.hitBoxes.some(b => b.id === 'toggle_legend_tip'), 'Lv.6+ must expose ? rule toggle on compact progress card');
  assert.equal(texts.includes('骨牌指引'), false, 'Rule popover starts closed');

  renderer.legendTipOpen = true;
  texts.length = 0;
  renderer.render(240, 0.016);
  assert.ok(texts.includes('骨牌指引'), 'Opening ? toggle must render floating 骨牌指引 popover');
});

test('P2-1 Strategic puzzles: >=10 limit=3 levels in Lv.31+ & all Lv.20+ 1-push reward levels converged to <=5 solutions', async () => {
  const { listLegalPushes } = await import('../minigame/src/core/simulator.js');
  const limit3Late = LEVELS.filter(l => l.levelId >= 31 && l.limit === 3);
  assert.ok(limit3Late.length >= 10, `Expected >= 10 limit=3 strategic levels in Lv.31+, found ${limit3Late.length}`);

  const onePushRewards = LEVELS.filter(l => l.levelId >= 20 && l.limit === 1);
  assert.ok(onePushRewards.length >= 10, 'Expected >= 10 one-push reward levels in Lv.20+');
  for (const def of onePushRewards) {
    const lv = compileLevel(def);
    const empty = new Uint8Array(lv.W * lv.H);
    const moves = listLegalPushes(lv.H, lv.W, lv.present, lv.types, empty);
    let solCount = 0;
    for (const [y, x, d] of moves) {
      const r = simulatePush(lv.H, lv.W, lv.present, lv.types, empty, y, x, d);
      if (countStanding(lv.present, r.nextFallen, lv.types) === 0) solCount++;
    }
    assert.ok(solCount >= 1 && solCount <= 5, `Lv.${def.levelId} (${def.name}) 1-push solutions = ${solCount}, expected 1..5`);
  }
});

test('P2-2 Heavy (2) & Bridge (=) mechanics: simulator, crack->topple, dual crossing, undo restore, hint, and BFS tightness', async () => {
  const { isSolvableWithin } = await import('../minigame/src/core/simulator.js');

  // 1) Heavy ('2'): 2-hit crack then topple + undo restores exact 0 <-> 2 <-> 1 states
  const heavyDef = /** @type {any} */ ({
    schemaVersion: 1, levelId: 1, tier: '中', name: '重牌单测', theme: '符号', emoji: '🧪', limit: 2,
    art: ['RRRR', 'RRRR', 'RRRR'],
    types: ['.2..', '....', '....'],
    sol: [[0, 0, '>'], [0, 1, '>']]
  });
  const sm = new SaveManager(memStorage());
  sm.load();
  const eng = new GameEngine([heavyDef], sm);
  // Push (0,0) right -> hits heavy (0,1) once: cracks (state 2) and stops!
  assert.equal(eng.pushCell(0, '>'), true);
  assert.equal(eng.fallen[0], 1);
  assert.equal(eng.fallen[1], 2, '1st hit on Heavy tile must crack it to state 2');
  assert.equal(eng.fallen[2], 0, 'Cracked Heavy must absorb the 1st wave');
  eng.completeCascade();
  // Undo restores cracked heavy back to 0
  assert.equal(eng.undo(), true);
  assert.equal(eng.fallen[1], 0);
  // Re-push (0,0) -> crack (0,1) -> push cracked (0,1) right -> topples (0,1),(0,2),(0,3)!
  eng.pushCell(0, '>');
  eng.completeCascade();
  assert.equal(eng.pushCell(1, '>'), true, 'Cracked Heavy (state 2) must remain pushable');
  assert.equal(eng.fallen[1], 1);
  assert.equal(eng.fallen[2], 1);
  assert.equal(eng.fallen[3], 1);
  eng.completeCascade();
  // Undo 2nd push restores Heavy back to state 2 (cracked, NOT 0!)
  assert.equal(eng.undo(), true);
  assert.equal(eng.fallen[1], 2, 'Undoing 2nd hit on Heavy must restore cracked state 2');
  assert.equal(eng.fallen[2], 0);

  // 2) Bridge ('='): unpushable directly, excluded from standing total, allows perpendicular multi-crossings
  const bridgeDef = /** @type {any} */ ({
    schemaVersion: 1, levelId: 1, tier: '中', name: '桥牌单测', theme: '符号', emoji: '🧪', limit: 2,
    art: ['.R.', 'RRR', '.R.'],
    types: [' . ', '.=.', ' . '],
    sol: [[1, 0, '>'], [0, 1, 'v']]
  });
  const bLv = compileLevel(bridgeDef);
  assert.equal(bLv.hasBridge, true);
  assert.equal(bLv.total, 4, 'Bridge tile must be excluded from required standing total');
  assert.equal(isSolvableWithin(bLv, new Uint8Array(9), 1), false, 'Perpendicular cross through bridge needs 2 pushes');
  assert.equal(isSolvableWithin(bLv, new Uint8Array(9), 2), true);

  const bSm = new SaveManager(memStorage());
  bSm.load();
  const bEng = new GameEngine([bridgeDef], bSm);
  assert.equal(bEng.tapCell(4), false, 'Tapping Bridge directly must not push');
  assert.equal(bEng.pushCell(4, '>'), false, 'Swiping Bridge directly must not push');
  assert.equal(bEng.used, 0);
  // Push horizontal across bridge, then vertical across same bridge -> 100% win!
  assert.equal(bEng.pushCell(3, '>'), true);
  assert.equal(bEng.fallen[4], 0, 'Bridge must never turn fallen');
  assert.equal(bEng.fallen[5], 1, 'Wave must cross Bridge to right neighbor');
  bEng.completeCascade();
  const h = evaluateHint(bLv, bEng.fallen, bEng.used, 3, 2);
  assert.equal(h.ok, true, 'Hint solver must solve remaining Bridge branch');
  assert.equal(bEng.pushCell(1, 'v'), true);
  bEng.completeCascade();
  assert.equal(bEng.ended, 'won', 'Clearing all non-bridge dominoes must trigger win');

  // 3) Production campaign mechanic progression: Lv.55 Heavy debut, Lv.75 Bridge debut, Lv.91+ dual finale
  const lv55 = compileLevel(LEVELS[54]);
  const lv75 = compileLevel(LEVELS[74]);
  const lv91 = compileLevel(LEVELS[90]);
  assert.equal(lv55.hasHeavy && !lv55.hasBridge, true, 'Lv.55 must debut Heavy only');
  assert.equal(lv75.hasBridge && !lv75.hasHeavy, true, 'Lv.75 must debut Bridge only');
  assert.equal(lv91.hasHeavy && lv91.hasBridge, true, 'Lv.91 must combine Heavy + Bridge');
});

test('P2-2 All 4 skins compatibility: DominoCache 9 slots (2/2c/=), Heavy/Bridge SFX, & ? popover advanced legend', async () => {
  const { SKINS } = await import('../minigame/src/core/constants.js');
  const { DominoCache } = await import('../minigame/src/renderer/domino-cache.js');
  const { SoundEngine } = await import('../minigame/src/audio/sound-engine.js');
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');

  /** @type {string[]} */
  const texts = [];
  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, drawImage() {}, strokeText() {},
    fillText(t) { texts.push(String(t)); },
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  let sfxCount = 0;
  const makeNode = () => ({
    type: 'sine',
    frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    connect() { return undefined; },
    start() { sfxCount++; },
    stop() {}
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null }),
    createAudioContext: () => ({
      currentTime: 0, sampleRate: 44100, state: 'running', destination: {},
      createOscillator: makeNode, createGain: makeNode, createBiquadFilter: makeNode,
      createBuffer: () => ({ getChannelData: () => new Float32Array(32) })
    }),
    vibrateShort() {}
  });

  // 1) All 4 skins bake 9 slots (including '2', '2c', '=') at both spacious and compact 16x16 sizes
  const cache = new DominoCache(platform);
  const drawCtx = /** @type {any} */ (makeCtx());
  for (const skin of SKINS) {
    for (const cs of [34, 19]) {
      cache.ensure(cs, 2, skin, null);
      assert.equal(cache.canvas?.width, cache.slotPhys * 9, `DominoCache must allocate 9 slots for ${skin.id}`);
      cache.draw(drawCtx, '2', 0, 0);
      cache.draw(drawCtx, '2c', 20, 0);
      cache.draw(drawCtx, '=', 40, 0);
    }
  }

  // 2) Heavy & Bridge iOS-safe SFX
  const sound = new SoundEngine(platform);
  sound.ensureReady();
  const c0 = sfxCount;
  sound.playHeavyCrack();
  assert.ok(sfxCount > c0, 'playHeavyCrack must trigger oscillators');
  const c1 = sfxCount;
  sound.playBridgePass(4);
  assert.ok(sfxCount > c1, 'playBridgePass must trigger oscillators');

  // 3) '?' popover on Dual-Mechanic Lv.91 displays Heavy & Bridge legend rows
  const { engine } = makeEngine();
  engine.loadLevelById(91, false);
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  renderer.screen = 'play';
  renderer.legendTipOpen = true;
  texts.length = 0;
  renderer.render(100, 0.016);
  assert.ok(texts.some(t => t.includes('重牌')), 'Dual-mechanic ? popover must show Heavy legend');
  assert.ok(texts.some(t => t.includes('桥牌')), 'Dual-mechanic ? popover must show Bridge legend');
});

test('P2-3 Daily Challenge: deterministic global daily pick, non-repeating consecutive days, isolated progression, streak & safe-zone Row 1 button', async () => {
  const { computeDailyStreak, pickDailyLevelId, shiftDateKey } = await import('../minigame/src/core/daily-challenge.js');
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');

  // 1) Deterministic & consecutive days never repeat across 60 days
  let cur = '2026-11-01';
  let prevId = -1;
  for (let i = 0; i < 60; i++) {
    const id = pickDailyLevelId(cur, 100);
    assert.equal(id, pickDailyLevelId(cur, 100), 'Daily level must be deterministic for same date');
    assert.ok(id >= 3 && id <= 100, `Daily levelId ${id} must be in [3, 100]`);
    assert.notEqual(id, prevId, `Consecutive daily level must not repeat on ${cur}`);
    prevId = id;
    cur = shiftDateKey(cur, 1);
  }

  // 2) Daily Challenge mode isolates campaign progression & tracks consecutive streak
  const { engine, save } = makeEngine();
  assert.equal(save.data.currentLevelId, 1);
  assert.equal(save.data.highestUnlockedLevel, 1);

  assert.equal(engine.startDailyChallenge('2026-12-01'), true);
  assert.equal(engine.dailyDateKey, '2026-12-01');
  assert.equal(save.data.currentLevelId, 1, 'Daily mode must not overwrite campaign currentLevelId');

  // Solve daily challenge cleanly using its standard solution
  const dailyLv = engine.currentLevel();
  for (const [y, x, dir] of dailyLv.def.sol) {
    assert.equal(engine.pushCell(y * dailyLv.W + x, dir), true);
    engine.completeCascade();
  }
  assert.equal(engine.ended, 'won');
  assert.equal(save.hasCompletedDaily('2026-12-01'), true);
  assert.equal(save.data.highestUnlockedLevel, 1, 'Daily win must not unlock campaign levels');
  assert.equal(save.countCleared(), 0, 'Daily win must remain isolated from campaign clearedLevels');
  assert.equal(computeDailyStreak(save.data.dailyRecords, '2026-12-01'), 1);

  // Reset inside daily mode preserves dailyDateKey
  assert.equal(engine.resetLevel(), true);
  assert.equal(engine.dailyDateKey, '2026-12-01');

  // Multi-day streak check
  save.recordDailyClear('2026-12-02', pickDailyLevelId('2026-12-02', 100), 2, 40, true);
  save.recordDailyClear('2026-12-03', pickDailyLevelId('2026-12-03', 100), 1, 80, true);
  assert.equal(computeDailyStreak(save.data.dailyRecords, '2026-12-03'), 3);
  assert.equal(computeDailyStreak(save.data.dailyRecords, '2026-12-04'), 3);
  assert.equal(computeDailyStreak(save.data.dailyRecords, '2026-12-05'), 0);

  // 3) Gallery Row 1 'open_daily' button stays strictly inside left safe zone (x < 198)
  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, drawImage() {}, fillText() {}, strokeText() {},
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({
      width: 360, height: 760, dpr: 2, safeTop: 44, safeBottom: 20,
      capsuleRect: { left: 266, top: 48, right: 353, bottom: 80, width: 87, height: 32 }
    })
  });
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  renderer.screen = 'select';
  renderer.render(100, 0.016);
  const dailyBtn = renderer.hitBoxes.find(b => b.id === 'open_daily');
  assert.ok(dailyBtn, 'Gallery must render clickable open_daily button');
  assert.ok(dailyBtn.x + dailyBtn.w <= 198, `open_daily right edge (${dailyBtn.x + dailyBtn.w}) must stay strictly < 198 to avoid WeChat floating pill`);
});




test('SoundEngine audio_bgm subpackage: degrades gracefully offline and retries cleanly when back online', async () => {
  const { SoundEngine } = await import('../minigame/src/audio/sound-engine.js');
  let online = false;
  let loadAttempts = 0;
  let playerCreations = 0;
  let playCount = 0;
  const mockPlatform = /** @type {any} */ ({
    loadSubpackage(name) {
      assert.equal(name, 'audio_bgm');
      loadAttempts++;
      return Promise.resolve(online);
    },
    createBgmPlayer(src) {
      assert.equal(src, 'subpackages/audio_bgm/bgm_sunny_atelier.mp3');
      playerCreations++;
      return {
        play() { playCount++; },
        pause() {},
        setVolume() {},
        destroy() {}
      };
    },
    createAudioContext() { return null; },
    vibrateShort() {}
  });

  const sound = new SoundEngine(mockPlatform);
  // 1) Offline boot: subpackage fails silently, does not create broken BGM player
  const ok1 = await sound.startBgm();
  assert.equal(ok1, false);
  assert.equal(loadAttempts, 1);
  assert.equal(playerCreations, 0);
  assert.equal(sound.bgm, null);

  // 2) Back online: next startBgm retries, succeeds, attaches player and caches ready state
  online = true;
  const ok2 = await sound.startBgm();
  assert.equal(ok2, true);
  assert.equal(loadAttempts, 2);
  assert.equal(playerCreations, 1);
  assert.equal(playCount, 1);

  // 3) Subsequent call does not re-download subpackage
  const ok3 = await sound.startBgm();
  assert.equal(ok3, true);
  assert.equal(loadAttempts, 2);
});

test('Wave A Core: double-tap requestHint dedup, undo chain rollback, solveResidualHint heuristic/TIMEOUT & Beijing date/cloud profile merge', async () => {
  const { solveResidualHint } = await import('../minigame/src/core/hint.js');
  const { getBeijingDateKey } = await import('../minigame/src/core/save.js');

  // 1) Double-tap requestHint() re-emits HINT_SHOWN without double-deducting hintsLeft
  const { engine, save } = makeEngine();
  engine.loadLevelById(2);
  assert.equal(engine.hintsLeft, 3);
  let shownEvents = 0;
  engine.onEvent(e => { if (e.type === 'HINT_SHOWN') shownEvents++; });
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.equal(engine.hintsLeft, 2);
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.equal(engine.requestHint(), 'SHOWN');
  assert.equal(engine.hintsLeft, 2, 'Double-tapping hint while activeHint is still standing must not deduct hintsLeft');
  assert.equal(shownEvents, 3, 'Double-tapping hint should still re-emit HINT_SHOWN for visual/audio feedback');

  // 2) undo() rolls back bestChainInLevel and lastChainSize accurately across multi-push levels
  engine.loadLevelById(34); // limit=3 (16 + 18 + 120)
  const lv34 = engine.currentLevel();
  assert.equal(engine.bestChainInLevel, 0);
  assert.equal(engine.lastChainSize, 0);

  const [y0, x0, d0] = lv34.def.sol[0];
  assert.equal(engine.pushCell(y0 * lv34.W + x0, d0), true);
  engine.completeCascade();
  const chain1 = engine.lastChainSize;
  assert.ok(chain1 > 0);
  assert.equal(engine.bestChainInLevel, chain1);

  const [y1, x1, d1] = lv34.def.sol[1];
  assert.equal(engine.pushCell(y1 * lv34.W + x1, d1), true);
  engine.completeCascade();
  const chain2 = engine.lastChainSize;
  assert.ok(chain2 > chain1, '2nd push on Lv.34 should exceed 1st push chain');
  assert.equal(engine.bestChainInLevel, chain2);

  assert.equal(engine.undo(), true);
  assert.equal(engine.lastChainSize, chain1, 'Undo 2nd push must restore previous lastChainSize');
  assert.equal(engine.bestChainInLevel, chain1, 'Undo 2nd push must restore previous bestChainInLevel');

  assert.equal(engine.undo(), true);
  assert.equal(engine.lastChainSize, 0, 'Undo 1st push must restore lastChainSize to 0');
  assert.equal(engine.bestChainInLevel, 0, 'Undo 1st push must restore bestChainInLevel to 0');

  // 3) solveResidualHint returns FOUND / UNSOLVABLE / TIMEOUT cleanly and engine handles TIMEOUT without deducting hints
  const afterSol0 = simulatePush(lv34.H, lv34.W, lv34.present, lv34.types, new Uint8Array(lv34.W * lv34.H), y0, x0, d0).nextFallen;
  const foundRes = solveResidualHint(lv34, afterSol0, 2, 14000, 500);
  assert.equal(foundRes.status, 'FOUND', '2-push residual on Lv.34 must solve cleanly via heuristic BFS');
  const lv2 = compileLevel(LEVELS[1]);
  assert.equal(solveResidualHint(lv2, new Uint8Array(lv2.W * lv2.H), 2).status, 'FOUND', 'Default 25ms budget solves Lv.2 cleanly');
  const badLv2 = simulatePush(lv2.H, lv2.W, lv2.present, lv2.types, new Uint8Array(lv2.W * lv2.H), 6, 3, 'v').nextFallen;
  assert.equal(solveResidualHint(lv2, badLv2, 1).status, 'UNSOLVABLE', 'Dead-end residual must return UNSOLVABLE');
  const timeBudgetRes = solveResidualHint(lv34, afterSol0, 2, 14000, 0);
  assert.equal(timeBudgetRes.status, 'TIMEOUT');
  const stateBudgetRes = solveResidualHint(lv34, afterSol0, 2, 1, 5000);
  assert.equal(stateBudgetRes.status, 'TIMEOUT');

  // Diverge on Lv.34 (push a harmless corner tile) and trigger wall-clock budget exceed inside engine.requestHint()
  const wrongIdx = lv34.present.findIndex((p, idx) => p && idx !== (y0 * lv34.W + x0));
  assert.ok(wrongIdx >= 0);
  assert.equal(engine.pushCell(wrongIdx, '^'), true);
  engine.completeCascade();
  const hintsBeforeTimeout = engine.hintsLeft;
  const timeoutToasts = [];
  let offPathFired = 0;
  engine.onEvent(e => {
    if (e.type === 'TOAST') timeoutToasts.push(e.message);
    if (e.type === 'HINT_OFF_PATH') offPathFired++;
  });
  const origDateNow = Date.now;
  let nowCalls = 0;
  try {
    Date.now = () => (nowCalls++ === 0 ? 1000 : 5000);
    const rTimeout = engine.requestHint();
    assert.equal(rTimeout, 'TIMEOUT');
  } finally {
    Date.now = origDateNow;
  }
  assert.equal(engine.hintsLeft, hintsBeforeTimeout, 'Hint TIMEOUT must never deduct hintsLeft');
  assert.ok(offPathFired >= 1, 'Hint TIMEOUT must trigger undo guide (HINT_OFF_PATH)');
  assert.ok(timeoutToasts.some(m => m.includes('局面较复杂')), 'Hint TIMEOUT must emit friendly complexity toast');

  // 4) getBeijingDateKey UTC+8 midnight boundary & mergeCloudUser newer-profile adoption
  assert.equal(getBeijingDateKey(Date.UTC(2026, 11, 7, 15, 59, 59)), '2026-12-07');
  assert.equal(getBeijingDateKey(Date.UTC(2026, 11, 7, 16, 0, 0)), '2026-12-08');

  save.data.profile = { nickname: '本地画师', avatarUrl: 'https://local.test/a.png' };
  save.data.updatedAt = 2000;
  save.mergeCloudUser({ nickname: '旧云画师', avatarUrl: 'https://old.test/b.png', updatedAt: 1000 }, 'oid_1');
  assert.equal(save.data.profile.nickname, '本地画师', 'Older cloud record must not overwrite local profile');
  assert.equal(save.data.profile.avatarUrl, 'https://local.test/a.png');

  save.mergeCloudUser({ nickname: '新云画师', avatarUrl: 'https://new.test/c.png', updatedAt: 5000 }, 'oid_1');
  assert.equal(save.data.profile.nickname, '新云画师', 'Newer cloud record must update local profile nickname');
  assert.equal(save.data.profile.avatarUrl, 'https://new.test/c.png', 'Newer cloud record must update local profile avatar');
});

test('Wave A/E InputController: multi-touch activePointerId isolation, hide cleanup & hot-start daily/locked-level deep links', async () => {
  const { bindInputController } = await import('../minigame/src/app/input-controller.js');
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');
  const { SoundEngine } = await import('../minigame/src/audio/sound-engine.js');

  /** @type {((p: any) => void) | null} */ let onDown = null;
  /** @type {((p: any) => void) | null} */ let onMove = null;
  /** @type {((p: any) => void) | null} */ let onUp = null;
  /** @type {((s: 'hide' | 'show') => void) | null} */ let onLife = null;
  /** @type {((params: any) => void) | null} */ let onLaunch = null;

  const makeCtx = () => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, drawImage() {}, fillText() {}, strokeText() {},
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  const platform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
    createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null }),
    createAudioContext: () => null,
    vibrateShort() {},
    onPointerDown(cb) { onDown = cb; },
    onPointerMove(cb) { onMove = cb; },
    onPointerUp(cb) { onUp = cb; },
    onResize() {},
    onLifecycle(cb) { onLife = cb; },
    onLaunchParams(cb) { onLaunch = cb; }
  });

  const { engine } = makeEngine();
  const renderer = new CanvasRenderer(platform, engine, new UIAtlas(platform));
  const sound = new SoundEngine(platform);
  renderer.screen = 'play';
  renderer.render(100, 0.016);

  let hiddenStates = [];
  let refreshCalls = 0;
  const mockCloudSync = /** @type {any} */ ({
    refreshProfile() { refreshCalls++; return Promise.resolve(); }
  });

  bindInputController({
    platform,
    engine,
    sound,
    renderer,
    cloudSync: mockCloudSync,
    totalLevels: LEVELS.length,
    getNowMs: () => 500,
    dispatchAction() {},
    onHiddenChange(h) { hiddenStates.push(h); }
  });

  // Compute screen coordinates for Lv.1's first solution domino
  const lv1 = engine.currentLevel();
  const [sy, sx, sd] = lv1.def.sol[0];
  const targetIdx = sy * lv1.W + sx;
  const step = renderer.board.cellSize + renderer.board.gap;
  const cx = renderer.board.gridX + sx * step + renderer.board.cellSize / 2;
  const cy = renderer.board.gridY + sy * step + renderer.board.cellSize / 2;
  const dirVec = sd === '>' ? [1, 0] : sd === '<' ? [-1, 0] : sd === 'v' ? [0, 1] : [0, -1];

  // 1) Multi-touch isolation: secondary finger (id=2) cannot hijack or cancel finger 1's board drag
  assert.ok(onDown && onMove && onUp && onLife && onLaunch);
  onDown({ id: 1, x: cx, y: cy });
  assert.equal(renderer.dragVisual?.cellIndex, targetIdx);

  onDown({ id: 2, x: cx + 40, y: cy + 40 });
  onMove({ id: 2, x: cx + 100, y: cy + 40 });
  assert.equal(renderer.dragVisual?.cellIndex, targetIdx, 'Secondary touch move must not override active drag cell');
  assert.equal(renderer.dragVisual?.dir, null, 'Secondary touch move must not set swipe direction');
  onUp({ id: 2, x: cx + 100, y: cy + 40 });
  assert.equal(engine.used, 0, 'Secondary touch release must not commit active drag');
  assert.equal(renderer.dragVisual?.cellIndex, targetIdx, 'Secondary touch release must keep finger 1 drag active');

  // Primary finger finishes swipe -> commits push cleanly
  onMove({ id: 1, x: cx + dirVec[0] * 30, y: cy + dirVec[1] * 30 });
  assert.equal(renderer.dragVisual?.dir, sd);
  onUp({ id: 1, x: cx + dirVec[0] * 30, y: cy + dirVec[1] * 30 });
  assert.equal(engine.used, 1, 'Primary finger release must commit swipe push');
  assert.equal(renderer.dragVisual, null);
  engine.completeCascade();

  // 2) Lifecycle hide resets active pointer/drag and notifies onHiddenChange; show refreshes cloud profile
  engine.loadLevelById(2, false);
  renderer.syncLevelVisuals(600);
  const lv2 = engine.currentLevel();
  const [y2, x2] = lv2.def.sol[0];
  const step2 = renderer.board.cellSize + renderer.board.gap;
  onDown({ id: 7, x: renderer.board.gridX + x2 * step2 + renderer.board.cellSize / 2, y: renderer.board.gridY + y2 * step2 + renderer.board.cellSize / 2 });
  assert.ok(renderer.dragVisual, 'Pointer down starts drag before hide');
  onLife('hide');
  assert.equal(renderer.dragVisual, null, 'Hide lifecycle must cancel active drag');
  onLife('show');
  assert.deepEqual(hiddenStates, [true, false]);
  assert.equal(refreshCalls, 1, 'Show lifecycle must trigger cloudSync.refreshProfile()');

  // 3) Hot-start launch params: locked campaign level shows friendly toast; dailyDateKey launches immediately
  engine.save.data.highestUnlockedLevel = 1;
  onLaunch({ levelId: 50, dailyDateKey: null });
  assert.equal(engine.currentLevel().def.levelId, 2, 'Locked deep link must not jump to locked level');
  assert.ok(renderer.toastMsg.includes('推倒第 1 关后即可挑战好友分享的第 50 关'));

  onLaunch({ levelId: null, dailyDateKey: '2026-12-08' });
  assert.equal(engine.dailyDateKey, '2026-12-08', 'Hot-start dailyDateKey must start Daily Challenge immediately');
  assert.equal(renderer.screen, 'play');
  assert.ok(renderer.toastMsg.includes('每日一画'));
});

test('Wave A/E main.js: pause-safe monotonic clock freezes cascade on hide/show & cold-start daily/locked-level deep links', async () => {
  const { bootstrap } = await import('../minigame/src/main.js');

  const makeMockPlatform = launchParams => {
    const storage = new Map();
    /** @type {((ts?: number) => void)[]} */
    const rafQueue = [];
    /** @type {((s: 'hide' | 'show') => void)[]} */
    const lifeCbs = [];
    const makeCtx = () => ({
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
      font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
      save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
      fillRect() {}, fill() {}, stroke() {}, drawImage() {}, fillText() {}, strokeText() {},
      measureText: t => ({ width: String(t).length * 8 }),
      createLinearGradient: () => ({ addColorStop() {} })
    });
    const platform = /** @type {any} */ ({
      name: 'web',
      createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeCtx() }),
      createOffscreenCanvas: (w, h) => ({ width: w, height: h, getContext: () => makeCtx() }),
      getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null }),
      requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; },
      loadJson(rel) {
        return Promise.resolve(JSON.parse(fs.readFileSync(path.join(ROOT, 'minigame', rel), 'utf8')));
      },
      loadImage() { return Promise.resolve({ width: 100, height: 100 }); },
      readStorage(k) { return storage.has(k) ? storage.get(k) : null; },
      writeStorage(k, v) { storage.set(k, v); },
      onPointerDown() {}, onPointerMove() {}, onPointerUp() {}, onResize() {},
      onLifecycle(cb) { lifeCbs.push(cb); },
      getLaunchParams: () => launchParams,
      createAudioContext: () => null,
      vibrateShort() {},
      reportEvent() {}
    });
    return { platform, rafQueue, lifeCbs };
  };

  // 1) Cold-start dailyDateKey starts Daily Challenge regardless of Lv.1 campaign progress
  const dailyBoot = makeMockPlatform({ levelId: null, dailyDateKey: '2026-12-08' });
  const dailyApp = await bootstrap(dailyBoot.platform);
  assert.equal(dailyApp.engine.dailyDateKey, '2026-12-08');
  assert.equal(dailyApp.renderer.screen, 'play');
  assert.equal(dailyApp.save.data.highestUnlockedLevel, 1);

  // 2) Cold-start locked campaign level opens gallery with friendly unlock toast
  const lockedBoot = makeMockPlatform({ levelId: 40, dailyDateKey: null });
  const lockedApp = await bootstrap(lockedBoot.platform);
  assert.equal(lockedApp.renderer.screen, 'select');
  assert.ok(lockedApp.renderer.toastMsg.includes('推倒第 1 关后即可挑战好友分享的第 40 关'));

  // 3) Pause-safe monotonic clock: 60s background hide freezes cascade & prevents audio/step burst on resume
  const origDateNow = Date.now;
  let fakeNow = 10000;
  try {
    Date.now = () => fakeNow;
    const clockBoot = makeMockPlatform({ levelId: 1, dailyDateKey: null });
    const app = await bootstrap(clockBoot.platform);
    const lv1 = app.engine.currentLevel();
    const [sy, sx, sd] = lv1.def.sol[0];
    assert.equal(app.engine.pushCell(sy * lv1.W + sx, sd), true);

    // Step 1 visible frame (16.67ms): triggers layer 0 only
    const f1 = clockBoot.rafQueue.shift();
    assert.ok(f1);
    f1();
    const fallenBeforeHide = app.renderer.visualFallenCount;
    assert.ok(fallenBeforeHide >= 1 && fallenBeforeHide < lv1.total, 'Only early cascade layers should have fired after 1 frame');
    assert.equal(app.engine.busy, true);

    // Enter background for 60 full seconds -> hidden frames must NOT advance simulation clock
    clockBoot.lifeCbs.forEach(cb => cb('hide'));
    fakeNow += 60000;
    const fHidden = clockBoot.rafQueue.shift();
    assert.ok(fHidden);
    fHidden();
    assert.equal(app.renderer.visualFallenCount, fallenBeforeHide, 'Hidden frame must freeze cascade progress');
    assert.equal(app.engine.busy, true);

    // Return to foreground -> lastWallMs reset prevents 60s delta jump (advances only ~16.7ms)
    clockBoot.lifeCbs.forEach(cb => cb('show'));
    fakeNow += 16;
    const fResume = clockBoot.rafQueue.shift();
    assert.ok(fResume);
    fResume();
    assert.equal(app.engine.busy, true, 'Returning from 60s background must not skip remaining cascade in one burst');
    assert.ok(app.renderer.visualFallenCount < lv1.total, 'Cascade must resume smoothly instead of completing instantly');
  } finally {
    Date.now = origDateNow;
  }
});

test('Wave B/C Renderer: MiniArtCache LRU/fallback/resize-clear, memoized lists, honest Heavy/Split swipe preview & daily onboarding tips', async () => {
  const { MiniArtCache } = await import('../minigame/src/renderer/mini-art-cache.js');
  const { drawSwipePreview } = await import('../minigame/src/renderer/board-renderer.js');
  const { getLevelOnboardingTip } = await import('../minigame/src/renderer/screens/play-hud.js');
  const { CanvasRenderer } = await import('../minigame/src/renderer/canvas-renderer.js');
  const { UIAtlas } = await import('../minigame/src/renderer/ui-atlas.js');
  const { UI_COLORS } = await import('../minigame/src/renderer/ui-tokens.js');

  // 1) MiniArtCache LRU hit/eviction + graceful fallbacks
  let offscreenCreated = 0;
  let drawImageCalls = 0;
  const makeMiniCtx = (transform = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }) => ({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
    font: '12px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
    save() {}, restore() {}, setTransform() {}, clearRect() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, bezierCurveTo() {}, clip() {},
    fillRect() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {},
    drawImage() { drawImageCalls++; },
    getTransform: () => transform,
    measureText: t => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} })
  });
  const cachePlatform = /** @type {any} */ ({
    createMainCanvas: () => ({ width: 360, height: 760, getContext: () => makeMiniCtx() }),
    createOffscreenCanvas: (w, h) => { offscreenCreated++; return { width: w, height: h, getContext: () => makeMiniCtx() }; },
    getViewportMetrics: () => ({ width: 360, height: 760, dpr: 2, safeTop: 20, safeBottom: 20, capsuleRect: null })
  });
  const cache = new MiniArtCache(cachePlatform, 8);
  const compiled = LEVELS.slice(0, 9).map(compileLevel);
  const mainCtx = /** @type {any} */ (makeMiniCtx());

  for (let i = 0; i < 8; i++) {
    assert.equal(cache.draw(mainCtx, compiled[i], 10, 10, 50, 50, 2), true);
  }
  assert.equal(offscreenCreated, 8);
  assert.equal(cache.entries.size, 8);

  // Cache hit on Lv.1 promotes it to MRU without allocating a new offscreen canvas
  assert.equal(cache.draw(mainCtx, compiled[0], 10, 10, 50, 50, 2), true);
  assert.equal(offscreenCreated, 8, 'Cache hit must not allocate a new offscreen canvas');
  assert.equal(drawImageCalls, 9);

  // Inserting Lv.9 evicts LRU (Lv.2), keeping promoted Lv.1
  assert.equal(cache.draw(mainCtx, compiled[8], 10, 10, 50, 50, 2), true);
  assert.equal(cache.entries.size, 8);
  assert.equal(cache.entries.has('1_50_50_2'), true, 'Recently touched Lv.1 must remain cached');
  assert.equal(cache.entries.has('2_50_50_2'), false, 'Least-recently-used Lv.2 must be evicted');

  // Fallbacks: oversized poster (>160px), rotated transform, zero-sized offscreen, missing platform method
  assert.equal(cache.draw(mainCtx, compiled[0], 0, 0, 180, 180, 2), false, 'Oversized poster tile must skip cache');
  assert.equal(cache.draw(/** @type {any} */ (makeMiniCtx({ a: 2, b: 0.2, c: 0, d: 2, e: 0, f: 0 })), compiled[0], 0, 0, 50, 50, 2), false, 'Rotated transform must fall back to direct fillRect');
  const zeroCache = new MiniArtCache(/** @type {any} */ ({ createOffscreenCanvas: () => ({ width: 0, height: 0, getContext: () => null }) }));
  assert.equal(zeroCache.draw(mainCtx, compiled[0], 0, 0, 50, 50, 2), false, '0x0 offscreen canvas must fall back cleanly');
  const noOffscreenCache = new MiniArtCache(/** @type {any} */ ({}));
  assert.equal(noOffscreenCache.draw(mainCtx, compiled[0], 0, 0, 50, 50, 2), false, 'Missing createOffscreenCanvas must fall back cleanly');

  // CanvasRenderer resize() clears miniArtCache on DPR change + memoizes leaderboard & collage lists
  const { engine, save } = makeEngine();
  const renderer = new CanvasRenderer(cachePlatform, engine, new UIAtlas(cachePlatform));
  renderer.miniArtCache.draw(mainCtx, compiled[0], 10, 10, 50, 50, 2);
  assert.equal(renderer.miniArtCache.entries.size, 1);
  renderer.resize({ width: 360, height: 760, dpr: 3, safeTop: 20, safeBottom: 20, capsuleRect: null });
  assert.equal(renderer.miniArtCache.entries.size, 0, 'Changing DPR on resize must clear miniArtCache');

  const lb1 = renderer.getCachedLeaderboard('progress');
  const lb2 = renderer.getCachedLeaderboard('progress');
  assert.equal(lb1, lb2, 'Unchanged state must return memoized leaderboard reference');
  save.data.updatedAt += 1;
  const lb3 = renderer.getCachedLeaderboard('progress');
  assert.notEqual(lb3, lb1, 'Updating save.updatedAt must invalidate memoized leaderboard');

  const cs1 = renderer.getCachedCollageSets();
  const cs2 = renderer.getCachedCollageSets();
  assert.equal(cs1, cs2, 'Unchanged state must return memoized collage sets reference');
  save.data.updatedAt += 1;
  assert.notEqual(renderer.getCachedCollageSets(), cs1, 'Updating save.updatedAt must invalidate memoized collage sets');

  // 2) drawSwipePreview: honest intact Heavy '2', cracked Heavy '2', 3-way Split '+', and edge arrow clamping
  const makeSpyCtx = () => {
    /** @type {string[]} */
    const fillStylesUsed = [];
    /** @type {[number, number][]} */
    const translates = [];
    return {
      fillStylesUsed,
      translates,
      fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt',
      save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arcTo() {}, stroke() {}, rotate() {},
      translate(x, y) { translates.push([x, y]); },
      fill() { fillStylesUsed.push(String(this.fillStyle)); }
    };
  };
  const fakeRenderer = /** @type {any} */ ({
    board: { gridX: 40, gridY: 120, cellSize: 20, gap: 2, frameX: 30, frameY: 110, frameW: 130, frameH: 130 },
    dragVisual: null
  });
  const heavyLv = compileLevel(/** @type {any} */ ({
    schemaVersion: 1, levelId: 55, tier: '中', name: '重牌预览', theme: '符号', emoji: '🧪', limit: 2,
    art: ['RRRRR', 'RRRRR', 'RRRRR', 'RRRRR', 'RRRRR'],
    types: ['.....', '.....', '..2..', '.....', '.....'],
    sol: [[2, 2, '>']]
  }));
  const heavyFallen = new Uint8Array(25);
  fakeRenderer.dragVisual = { cellIndex: 12, dir: '>' };
  const spyIntact = makeSpyCtx();
  drawSwipePreview(fakeRenderer, /** @type {any} */ (spyIntact), /** @type {any} */ ({ level: heavyLv, fallen: heavyFallen }));
  assert.equal(spyIntact.fillStylesUsed.includes(UI_COLORS.guide.swipeNormalBeamNear), false, 'Intact Heavy tile must NOT draw misleading 2-tile beam');
  assert.equal(spyIntact.fillStylesUsed.includes(UI_COLORS.guide.swipeNormalBeamFar), false);
  assert.equal(spyIntact.fillStylesUsed.includes(UI_COLORS.guide.swipeNormalArrow), true, 'Intact Heavy tile must still show swipe arrow');

  // Once cracked (fallen=2), Heavy tile shows the 2-tile forward beam honestly
  heavyFallen[12] = 2;
  const spyCracked = makeSpyCtx();
  drawSwipePreview(fakeRenderer, /** @type {any} */ (spyCracked), /** @type {any} */ ({ level: heavyLv, fallen: heavyFallen }));
  assert.equal(spyCracked.fillStylesUsed.filter(c => c === UI_COLORS.guide.swipeNormalBeamNear).length, 1);
  assert.equal(spyCracked.fillStylesUsed.filter(c => c === UI_COLORS.guide.swipeNormalBeamFar).length, 1);

  // Split '+' highlights forward 2 tiles + immediate perpendicular left & right standing neighbors
  const splitLv = compileLevel(/** @type {any} */ ({
    schemaVersion: 1, levelId: 2, tier: '易', name: '分岔预览', theme: '符号', emoji: '🧪', limit: 1,
    art: ['RRRRR', 'RRRRR', 'RRRRR', 'RRRRR', 'RRRRR'],
    types: ['.....', '.....', '..+..', '.....', '.....'],
    sol: [[2, 2, '>']]
  }));
  const spySplit = makeSpyCtx();
  drawSwipePreview(fakeRenderer, /** @type {any} */ (spySplit), /** @type {any} */ ({ level: splitLv, fallen: new Uint8Array(25) }));
  assert.equal(spySplit.fillStylesUsed.filter(c => c === UI_COLORS.guide.swipeNormalBeamNear).length, 1, 'Split + must draw forward step-1 beam');
  assert.equal(spySplit.fillStylesUsed.filter(c => c === UI_COLORS.guide.swipeNormalBeamFar).length, 3, 'Split + must draw forward step-2 + 2 perpendicular side beams');

  // Edge arrow clamping keeps arrow inside board frame bounds
  fakeRenderer.dragVisual = { cellIndex: 0, dir: '<' };
  const spyEdge = makeSpyCtx();
  drawSwipePreview(fakeRenderer, /** @type {any} */ (spyEdge), /** @type {any} */ ({ level: splitLv, fallen: new Uint8Array(25) }));
  assert.ok(spyEdge.translates.length === 1);
  assert.ok(spyEdge.translates[0][0] >= fakeRenderer.board.frameX + 12, 'Edge swipe arrow X must stay clamped inside left frame edge');

  // 3) getLevelOnboardingTip daily challenge Heavy/Bridge mechanic priority
  assert.equal(getLevelOnboardingTip(91, true, true, '2026-12-08'), '每日一画 · 重牌需撞 2 次 · 桥牌直穿不断链');
  assert.equal(getLevelOnboardingTip(55, true, false, '2026-12-08'), '每日一画 · 重骨牌 ×2 需撞击 2 次，先裂再倒');
  assert.equal(getLevelOnboardingTip(75, false, true, '2026-12-08'), '每日一画 · 桥牌直穿不断链 · 桥牌不可直接推');
  assert.equal(getLevelOnboardingTip(14, false, false, '2026-12-08'), '每日一画 · 全服同题挑战，独立记录不改主线进度');
  assert.equal(getLevelOnboardingTip(91, true, true, null), '重牌需撞 2 次 · 桥牌直穿不断链 · 撤销免费');
});

test('Wave C SoundEngine: muted lazy subpackage, show auto-retry, stepBgmFade ramp, Heavy/Bridge throttling, 2x osc guard & Fish Audio clip guards', async () => {
  const { SoundEngine } = await import('../minigame/src/audio/sound-engine.js');

  let online = true;
  let loadAttempts = 0;
  let bgmVolume = 0.24;
  let oscCount = 0;
  /** @type {{ src: string; vol: number }[]} */
  const clipsPlayed = [];

  const makeNode = () => ({
    type: 'sine',
    frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    Q: { value: 1 },
    buffer: null,
    connect() { return undefined; },
    start() { oscCount++; },
    stop() {}
  });
  const makePlatform = (withClip = true) => /** @type {any} */ ({
    loadSubpackage(name) {
      assert.equal(name, 'audio_bgm');
      loadAttempts++;
      return Promise.resolve(online);
    },
    createBgmPlayer() {
      return {
        play() {},
        pause() {},
        setVolume(v) { bgmVolume = v; },
        destroy() {}
      };
    },
    createAudioContext: () => ({
      currentTime: 1.0, sampleRate: 44100, state: 'running', destination: {},
      createOscillator: makeNode, createGain: makeNode, createBiquadFilter: makeNode,
      createBufferSource: makeNode,
      createBuffer: () => ({ getChannelData: () => new Float32Array(32) }),
      suspend() {}, resume() {}
    }),
    ...(withClip ? { playAudioClip(src, vol) { clipsPlayed.push({ src, vol }); } } : {}),
    vibrateShort() {}
  });

  // 1) Lazy subpackage load deferred when muted; triggers once unmuted + syncBgm
  const s1 = new SoundEngine(makePlatform(true));
  s1.muted = true;
  assert.equal(await s1.startBgm(), false);
  assert.equal(s1.bgmRequested, true);
  assert.equal(loadAttempts, 0, 'Muted boot must NOT download audio_bgm subpackage');

  s1.muted = false;
  s1.syncBgm();
  if (s1.bgmLoadPromise) await s1.bgmLoadPromise;
  assert.equal(loadAttempts, 1, 'Unmuting must trigger deferred audio_bgm subpackage load');
  assert.ok(s1.bgm, 'BGM player must attach after deferred load');

  // 2) onLifecycle('show') auto-retries failed offline audio_bgm load
  loadAttempts = 0;
  online = false;
  const s2 = new SoundEngine(makePlatform(true));
  assert.equal(await s2.startBgm(), false);
  assert.equal(loadAttempts, 1);
  assert.equal(s2.bgm, null);

  online = true;
  s2.onLifecycle('show');
  if (s2.bgmLoadPromise) await s2.bgmLoadPromise;
  assert.equal(loadAttempts, 2, 'onLifecycle(show) must auto-retry audio_bgm load when still unattached');
  assert.ok(s2.bgm);

  // 3) stepBgmFade(dtSec) smoothly ramps between bgmBaseVolume (0.24) and ducked (0.24 * 0.58)
  const expectedDucked = s2.bgmBaseVolume * 0.58;
  s2.setBgmDucking(true);
  assert.ok(bgmVolume < s2.bgmBaseVolume && bgmVolume > expectedDucked, 'setBgmDucking(true) should nudge smoothly without hard-stepping');
  let prevV = bgmVolume;
  for (let i = 0; i < 40; i++) {
    s2.stepBgmFade(0.05);
    assert.ok(bgmVolume <= prevV + 1e-9, 'Ducking fade must decrease monotonically');
    prevV = bgmVolume;
  }
  assert.ok(Math.abs(bgmVolume - expectedDucked) < 1e-6, 'Ducking fade must converge to 0.24 * 0.58');

  s2.setBgmDucking(false);
  assert.ok(bgmVolume > expectedDucked && bgmVolume < s2.bgmBaseVolume, 'setBgmDucking(false) should nudge upward smoothly');
  prevV = bgmVolume;
  for (let i = 0; i < 50; i++) {
    s2.stepBgmFade(0.05);
    assert.ok(bgmVolume >= prevV - 1e-9, 'Recovery fade must increase monotonically');
    prevV = bgmVolume;
  }
  assert.equal(bgmVolume, s2.bgmBaseVolume, 'Recovery fade must converge back to bgmBaseVolume');

  // 4) Heavy/Bridge voiceInLayer throttling + 60ms sliding-window 2x burst oscillator hard cap
  s2.ensureReady();
  oscCount = 0;
  s2.playHeavyCrack(3);
  s2.playBridgePass(2, 3);
  assert.equal(oscCount, 0, 'voiceInLayer > SAME_LAYER_MAX_VOICES must throttle Heavy & Bridge SFX');

  for (let i = 0; i < 40; i++) {
    s2.playClack(i % 10, 1);
    s2.playHeavyCrack(1);
    s2.playBridgePass(i % 8, 1);
  }
  assert.ok(oscCount > 0 && oscCount <= 28, `60ms concurrent burst guard must cap runaway 2x oscillators (got ${oscCount})`);

  // 5) Fish Audio playAudioClip guards (subpackageReady, muted, isHidden, optional method)
  clipsPlayed.length = 0;
  s2.bgmSubpackageReady = false;
  s2.playComboVoice(80);
  s2.playWin(false);
  s2.playDailyWin();
  s2.playFail();
  assert.equal(clipsPlayed.length, 0, 'Fish Audio clips must NOT play before audio_bgm subpackage is ready');

  s2.bgmSubpackageReady = true;
  s2.playComboVoice(39);
  assert.equal(clipsPlayed.length, 0, 'Combo < 40 must not trigger combo voice');
  s2.playComboVoice(40);
  s2.playComboVoice(80);
  s2.playWin(false);
  s2.playDailyWin();
  s2.playFail();
  assert.deepEqual(clipsPlayed.map(c => c.src), [
    'subpackages/audio_bgm/fish/combo_super.mp3',
    'subpackages/audio_bgm/fish/combo_mega.mp3',
    'subpackages/audio_bgm/fish/win_clear.mp3',
    'subpackages/audio_bgm/fish/daily_win.mp3',
    'subpackages/audio_bgm/fish/fail_comfort.mp3'
  ]);

  clipsPlayed.length = 0;
  s2.muted = true;
  s2.playWin(false);
  s2.muted = false;
  s2.isHidden = true;
  s2.playWin(true);
  assert.equal(clipsPlayed.length, 0, 'Muted or hidden state must suppress Fish Audio clips');

  // Platform without playAudioClip degrades cleanly without throwing
  const sNoClip = new SoundEngine(makePlatform(false));
  sNoClip.bgmSubpackageReady = true;
  sNoClip.ensureReady();
  assert.doesNotThrow(() => {
    sNoClip.playComboVoice(80);
    sNoClip.playWin(true);
    sNoClip.playFail();
  });
});

