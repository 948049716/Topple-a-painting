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
    assert.equal(countStanding(lv.present, engine.fallen), 0);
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
    assert.equal(cloudInitCalls, 1, 'wx.cloud.init must run at boot when available');
    assert.equal(app.atlas.loaded, true, 'UIAtlas must load cleanly via wx.getFileSystemManager + wx.createImage');
    assert.equal(app.levelArt.loaded, false, 'Retired Scheme B 4x4 atlas must not load at boot');
    assert.ok(fs.existsSync(path.join(ROOT, 'minigame', 'assets', 'game_font.ttf')), 'Subset rounded font must exist in minigame/assets/');
    assert.ok(canvasCreateCalls >= 2, 'Offscreen caches should use secondary wx.createCanvas() calls');
    assert.ok(mainCanvasDrawOps > 10, 'Initial splash screen must draw to main canvas');

    // Verify WeChat InnerAudioContext BGM booted cleanly, loops, points to real MP3 asset, and handles lifecycle/ducking
    assert.ok(bgmCtx, 'BGM InnerAudioContext must be created at boot');
    assert.equal(bgmCtx.loop, true);
    assert.equal(bgmCtx.src, 'assets/bgm_sunny_atelier.mp3');
    assert.ok(fs.existsSync(path.join(ROOT, 'minigame', bgmCtx.src)), 'BGM MP3 asset must exist in minigame/assets/');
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

    // Verify all 100 levels compile as pure 1-domino=1-pixel grids (<=16x16) with seamless fusion enabled
    for (const lv of app.engine.levels) {
      assert.equal(lv.hdScale, 1, `Lv.${lv.def.levelId} must use pure 1x1 pixel art`);
      assert.equal(lv.hdW, lv.W);
      assert.equal(lv.hdH, lv.H);
      assert.ok(lv.W <= 16 && lv.H <= 16, `Lv.${lv.def.levelId} dimensions must be <= 16x16`);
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
    app.engine.completeCascade();
    assert.equal(bgmCtx.volume, app.sound.bgmBaseVolume, 'BGM should restore base volume after cascade');
    assert.equal(app.renderer.visualFallenCount, firstEvents.length, 'Visual progress must match total after cascade ends');

    for (let si = 1; si < lv7.def.sol.length; si++) {
      const [y, x, d] = lv7.def.sol[si];
      app.engine.pushCell(y * lv7.W + x, d);
      app.engine.completeCascade();
    }
    app.renderer.screen = 'play';
    app.renderer.winWaveStartMs = 1000;
    app.renderer.render(1400, 0.016); // mid-fusion wave
    app.renderer.render(2400, 0.016); // settled fused masterpiece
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

  const badColor = checkCandidateAgainstCorpus({
    levelId: 23, name: '测试奶油', theme: '天象', art: ['CCCC', 'CCCC', 'CCWW', 'CCCC'] // same dominant C as Lv.22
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
  assert.equal(lv4.W, 14);
  assert.equal(lv54.W, 16);
  assert.equal(lv99.W, 16);
  assert.equal(lv99.total, 244);
  assert.equal(lv100.W, 16);

  const mockRenderer = /** @type {any} */ ({
    platform: fakePlatform,
    levelArt: null,
    hdArtEnabled: true,
    vp: { dpr: 3 },
    scale: 1,
    board: { cellSize: 19, gap: 1.5 },
    fusedCache: null,
    fusedCacheKey: '',
    hasSpriteArt() { return false; },
    isHdMode(lv) { return Boolean(this.hdArtEnabled && lv); }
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

  const makeCtx = () => ({
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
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
  }
});
