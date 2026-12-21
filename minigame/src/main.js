// @ts-check
import { createActionDispatcher } from './app/action-dispatcher.js';
import { bindInputController } from './app/input-controller.js';
import { collectionGroup } from './renderer/screens/collection-row.js';
import { SoundEngine } from './audio/sound-engine.js';
import {
  BGM_ASSET_PATH,
  BGM_SUBPACKAGE_NAME,
  CASCADE_TAIL_MS,
  LEVEL_PACK_FILES,
  getSkinById,
  stepDelayMs
} from './core/constants.js';
import { GameEngine } from './core/engine.js';
import { assessPosition } from './core/position-feedback.js';
import { buildCloudKVData } from './core/leaderboard.js';
import { SaveManager } from './core/save.js';
import { CanvasRenderer } from './renderer/canvas-renderer.js';
import { UIAtlas, setGameFontFamily } from './renderer/ui-atlas.js';
import { CloudSyncService } from './services/cloud-sync.js';

/** @typedef {import('../../types/domain.d.ts').LevelDef} LevelDef */
/** @typedef {import('../../types/domain.d.ts').CascadeEvent} CascadeEvent */
/** @typedef {import('../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

/**
 * Host-agnostic engine bootstrap shared by WeChat Mini-Game (`minigame/game.js`)
 * and Web Preview (`preview/index.html`).
 * @param {IPlatformAdapter} platform
 */
export async function bootstrap(platform) {
  const atlas = new UIAtlas(platform);
  const [packList, , fontFamily] = await Promise.all([
    Promise.all(
      LEVEL_PACK_FILES.map(f => /** @type {Promise<LevelDef[]>} */ (platform.loadJson(f)))
    ),
    atlas.load(),
    platform.loadFont ? platform.loadFont('assets/game_font.ttf').catch(() => null) : Promise.resolve(null)
  ]);
  /** @type {LevelDef[]} */
  const levelDefs = packList.flat();
  if (fontFamily) setGameFontFamily(fontFamily);

  const save = new SaveManager(platform);
  save.load();

  const engine = new GameEngine(levelDefs, save);
  const cloudSync = new CloudSyncService(platform, engine, save);
  const sound = new SoundEngine(platform);
  sound.muted = save.data.settings.muted;
  sound.bgmEnabled = save.data.settings.bgmEnabled;
  sound.haptics = save.data.settings.haptics;
  sound.soundStyle = getSkinById(save.getActiveSkinId()).soundStyle;
  void sound.startBgm(BGM_ASSET_PATH, BGM_SUBPACKAGE_NAME);

  const renderer = new CanvasRenderer(platform, engine, atlas, cloudSync);

  if (save.countCleared() > 0 && platform.submitLeaderboardScore) {
    platform.submitLeaderboardScore(buildCloudKVData(save));
  }

  // Non-blocking CloudBase login: cross-device merge + pre-warm global rank
  void cloudSync.initAndLogin().then(ok => {
    if (!ok) return;
    sound.soundStyle = getSkinById(save.getActiveSkinId()).soundStyle;
    renderer.recomputeBoardMetrics();
    if (save.countCleared() > 0 && platform.submitLeaderboardScore) {
      platform.submitLeaderboardScore(buildCloudKVData(save));
    }
    void cloudSync.fetchLeaderboard('progress');
  });

  // Active cascade playback queue driven strictly by pause-safe monotonic simNowMs (zero setTimeout drift)
  /** @type {{ triggerMs: number; ev: CascadeEvent; comboN: number; voiceInLayer: number }[]} */
  let pendingSteps = [];
  let pendingCursor = 0;
  let cascadeEndAtMs = 0;
  let cascadeFastForwarded = false;
  let simNowMs = 0;
  let lastWallMs = 0;
  let isHidden = false;

  function speedUpCascade() {
    const remaining = pendingSteps.length - pendingCursor;
    if (!engine.busy || cascadeFastForwarded || remaining < 2) return;
    cascadeFastForwarded = true;
    const now = simNowMs;
    for (let i = pendingCursor; i < pendingSteps.length; i++) {
      const rem = Math.max(0, pendingSteps[i].triggerMs - now);
      pendingSteps[i].triggerMs = now + rem * 0.42;
    }
    const lastTrigger = pendingSteps[pendingSteps.length - 1].triggerMs;
    cascadeEndAtMs = Math.max(now + 120, lastTrigger + Math.round(CASCADE_TAIL_MS * 0.6));
    renderer.showToast('加快播放 2×', now);
  }

  let practiceId = 0;
  let misses = 0;
  let suggestAt = Infinity;
  let nextCell = -1;
  function schedulePractice() {
    renderer.practiceCell = -1;
    nextCell = -1;
    const id = engine.currentLevel().def.levelId;
    const fresh = !engine.dailyDateKey && !save.data.clearedLevels[id] && !engine.used;
    const wait = id % 5 === 0 ? 3500 : id <= 20 ? 9000 : 15000;
    suggestAt = fresh ? simNowMs + (misses >= 2 ? 800 : wait) : Infinity;
  }

  // Bind engine domain events -> audio + renderer + analytics + CloudBase sync
  engine.onEvent(ev => {
    const now = simNowMs;
    if (ev.type === 'LEVEL_LOADED') {
      if (practiceId !== ev.levelId || engine.dailyDateKey) misses = 0;
      practiceId = ev.levelId;
      schedulePractice();
      pendingSteps = [];
      pendingCursor = 0;
      cascadeEndAtMs = 0;
      cascadeFastForwarded = false;
      sound.setBgmDucking(false);
      renderer.syncLevelVisuals(now);
      platform.reportEvent('level_start', {
        level_id: ev.levelId,
        is_replay: Boolean(save.data.clearedLevels[ev.levelId])
      });
    } else if (ev.type === 'CASCADE_STARTED') {
      suggestAt = Infinity;
      nextCell = -1;
      renderer.practiceCell = -1;
      renderer.undoGuideUntilMs = 0;
      renderer.toastHideAtMs = 0;
      cascadeFastForwarded = false;
      sound.setBgmDucking(true);
      if (ev.events.length > 0) {
        renderer.onMascotPushStart(ev.events[0].cellIndex, now);
        sound.playMascotSound(save.getActiveSkinId(), 'push');
      }
      /** @type {number[]} */
      const layerTimes = [0];
      const sweep = ev.pushIndex === 1 && engine.lastChainSize === engine.currentLevel().total && ev.maxLayer >= 12;
      for (let t = 1; t <= ev.maxLayer + 1; t++) {
        layerTimes[t] = layerTimes[t - 1] + stepDelayMs(t - 1, ev.maxLayer) + (sweep && t > ev.maxLayer - 3 ? 45 : 0);
      }
      /** @type {Record<number, number>} */
      const perLayer = {};
      let fallCombo = 0;
      pendingCursor = 0;
      pendingSteps = ev.events.map(step => {
        perLayer[step.layer] = (perLayer[step.layer] || 0) + 1;
        if (!step.kind || step.kind === 'fall') fallCombo++;
        return {
          triggerMs: now + layerTimes[step.layer],
          ev: step,
          comboN: fallCombo,
          voiceInLayer: perLayer[step.layer]
        };
      });
      cascadeEndAtMs = now + layerTimes[ev.maxLayer] + CASCADE_TAIL_MS;
      platform.reportEvent('push_executed', {
        level_id: engine.currentLevel().def.levelId,
        push_idx: ev.pushIndex,
        chain_size: fallCombo
      });
    } else if (ev.type === 'CASCADE_FINISHED') {
      cascadeFastForwarded = false;
      sound.setBgmDucking(false);
      renderer.onCascadeFinishedVisual(ev.chainSize, now);
      const level = engine.currentLevel();
      const left = engine.limit - engine.used;
      if (!engine.dailyDateKey && left > 0 && ev.remainingStanding) {
        const result = assessPosition(level, engine.fallen, left);
        if (result.status === 'BLOCKED') {
          renderer.triggerUndoGuide(now);
          const groups = result.groups;
          renderer.showToast(groups > left ? `还剩 ${groups} 片，只有 ${left} 推，试试撤销` : '这条路线推不完啦，撤销换个方向', now);
        } else if (result.status === 'FOUND' && misses >= 2 && !save.data.clearedLevels[level.def.levelId]) {
          nextCell = result.cellIndex;
          suggestAt = now + 5000;
        }
      }
    } else if (ev.type === 'TAP_NEED_SWIPE') {
      renderer.triggerWiggle(ev.cellIndex, now);
    } else if (ev.type === 'UNDO_APPLIED') {
      schedulePractice();
      renderer.toastHideAtMs = 0;
      if (practiceId === 1 && !engine.dailyDateKey && !save.data.ftueCompleted) engine.showFtueHand = true;
      renderer.triggerUndoVisual(ev.restoredCells, now);
      renderer.onMascotUndo(now);
      sound.playUndo();
      platform.reportEvent('level_action', {
        level_id: engine.currentLevel().def.levelId,
        action_type: 'undo',
        hints_left: engine.hintsLeft
      });
    } else if (ev.type === 'HINT_SHOWN') {
      sound.playHint();
      renderer.onMascotHint(ev.x, now);
      renderer.showToast('💡 照着黄色滑标推这一块', now);
      platform.reportEvent('level_action', {
        level_id: engine.currentLevel().def.levelId,
        action_type: 'hint',
        hints_left: ev.hintsLeft
      });
    } else if (ev.type === 'HINT_OFF_PATH') {
      renderer.triggerUndoGuide(now);
      sound.playUndo();
    } else if (ev.type === 'LEVEL_WON') {
      renderer.triggerWinCelebration(now);
      renderer.onMascotWin(now);
      const group = !ev.dailyDateKey && engine.collectionChange && collectionGroup(renderer, ev.levelId);
      sound.playWin(!!group && !group.missing && (engine.collectionChange === 'new' || group.perfect));
      sound.playMascotSound(save.getActiveSkinId(), 'win');
      if (platform.submitLeaderboardScore) {
        platform.submitLeaderboardScore(buildCloudKVData(save));
      }
      cloudSync.scheduleSyncSave(300);
      // Completing Daily Challenge gently awards today's authoritative online Beijing check-in if not yet checked in
      if (ev.dailyDateKey && cloudSync.ready) {
        const todayKey = cloudSync.getTodayDateKey();
        if (todayKey && !save.hasCheckedInToday(todayKey)) {
          void cloudSync.checkIn();
        }
      }
      if (ev.newlyUnlockedSkins.length) {
        const s = getSkinById(ev.newlyUnlockedSkins[0]);
        renderer.showToast(`🎉 解锁新皮肤：${s.name}！`, now);
        for (const sid of ev.newlyUnlockedSkins) {
          platform.reportEvent('skin_unlock', { skin_id: sid, method: getSkinById(sid).unlockType });
        }
      }
      platform.reportEvent('level_win', {
        level_id: ev.levelId,
        pushes_used: ev.pushesUsed,
        best_chain: ev.bestChain,
        is_perfect: ev.isPerfect,
        is_daily: Boolean(ev.dailyDateKey),
        duration_sec: Math.round((Date.now() - engine.levelStartTs) / 1000)
      });
    } else if (ev.type === 'LEVEL_FAILED') {
      if (!engine.dailyDateKey) misses++;
      renderer.onMascotFail(now);
      sound.playFail();
      platform.reportEvent('level_fail', {
        level_id: engine.currentLevel().def.levelId,
        remaining_tiles: ev.remainingStanding,
        extra_used: engine.extraPushesUsed
      });
    } else if (ev.type === 'SKIN_CHANGED') {
      sound.soundStyle = getSkinById(ev.skinId).soundStyle;
      renderer.recomputeBoardMetrics();
      if (ev.skinId !== 'warm_wood') {
        renderer.onMascotAppear(now);
        sound.playMascotSound(ev.skinId, 'pet');
      } else {
        sound.playClack(3, 1);
      }
      cloudSync.scheduleSyncSave(400);
      platform.reportEvent('skin_equip', { skin_id: ev.skinId });
    } else if (ev.type === 'SKIN_UNLOCKED') {
      sound.playHint();
      cloudSync.scheduleSyncSave(400);
      platform.reportEvent('skin_unlock', { skin_id: ev.skinId, method: ev.method });
    } else if (ev.type === 'PROFILE_UPDATED') {
      platform.reportEvent('profile_update', { has_avatar: Boolean(ev.profile.avatarUrl) });
    } else if (ev.type === 'TOAST') {
      renderer.showToast(ev.message, now);
    }
  });

  // Cold-start deep link handling (daily challenge takes priority regardless of campaign progress)
  const launchParams = platform.getLaunchParams
    ? platform.getLaunchParams()
    : { levelId: null, dailyDateKey: null };
  const launchDailyKey = typeof launchParams.dailyDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(launchParams.dailyDateKey)
    ? launchParams.dailyDateKey
    : null;
  if (launchDailyKey) {
    engine.startDailyChallenge(launchDailyKey);
    renderer.screen = 'play';
  } else if (
    launchParams.levelId !== null &&
    launchParams.levelId >= 1 &&
    launchParams.levelId <= levelDefs.length
  ) {
    if (engine.isLevelUnlocked(launchParams.levelId)) {
      engine.loadLevelById(launchParams.levelId, false);
      renderer.screen = 'play';
    } else {
      renderer.screen = 'select';
      renderer.galleryNeedsAutoScroll = true;
      renderer.showToast(
        `推倒第 ${save.data.highestUnlockedLevel} 关后即可挑战好友分享的第 ${launchParams.levelId} 关`,
        simNowMs
      );
    }
  }

  const getNowMs = () => simNowMs;
  const dispatchAction = createActionDispatcher({
    platform,
    engine,
    save,
    sound,
    renderer,
    cloudSync,
    totalLevels: levelDefs.length,
    getNowMs
  });
  const { syncNativeButtons } = bindInputController({
    platform,
    engine,
    sound,
    renderer,
    cloudSync,
    totalLevels: levelDefs.length,
    getNowMs,
    dispatchAction,
    speedUpCascade,
    onHiddenChange: hidden => {
      isHidden = hidden;
      if (!hidden) lastWallMs = 0;
    }
  });

  /** @param {number} [_ts] */
  function frame(_ts) {
    if (isHidden) {
      platform.requestAnimationFrame(frame);
      return;
    }
    const wallMs = Date.now();
    const dtSec = lastWallMs > 0
      ? Math.min(0.05, Math.max(0.001, (wallMs - lastWallMs) / 1000))
      : 1 / 60;
    lastWallMs = wallMs;
    simNowMs += dtSec * 1000;
    const ts = simNowMs;
    if (ts >= suggestAt && renderer.screen === 'play' && renderer.overlay === 'none' && !renderer.dragVisual) {
      const level = engine.currentLevel();
      const first = level.def.sol[0];
      if (nextCell >= 0) renderer.practiceCell = nextCell;
      else if (misses >= 3 && !engine.activeHint) engine.showFtueHand = true;
      else if (first) renderer.practiceCell = first[0] * level.W + first[1];
      suggestAt = Infinity;
    }
    if (typeof sound.stepBgmFade === 'function') sound.stepBgmFade(dtSec);

    while (pendingCursor < pendingSteps.length && pendingSteps[pendingCursor].triggerMs <= ts) {
      const item = pendingSteps[pendingCursor++];
      const kind = item.ev.kind;
      if (kind === 'crack') {
        renderer.triggerCrack(item.ev.cellIndex, ts);
        sound.playHeavyCrack(item.voiceInLayer);
      } else if (kind === 'bridge') {
        renderer.triggerBridgePass(item.ev.cellIndex, item.ev.fallDir, ts);
        sound.playBridgePass(item.ev.layer, item.voiceInLayer);
      } else {
        renderer.triggerFall(item.ev.cellIndex, item.ev.fallDir, item.comboN, ts);
        sound.playClack(item.ev.layer, item.voiceInLayer);
        sound.pulseCascadeHaptic(ts);
        if (renderer.onMascotCascadeStep(item.ev.cellIndex, item.comboN, ts)) {
          sound.playMascotSound(save.getActiveSkinId(), 'combo');
        }
      }
    }

    if (engine.busy && pendingCursor >= pendingSteps.length && cascadeEndAtMs > 0 && ts >= cascadeEndAtMs) {
      cascadeEndAtMs = 0;
      pendingSteps = [];
      pendingCursor = 0;
      engine.completeCascade();
    }

    renderer.render(ts, dtSec);
    syncNativeButtons();
    platform.requestAnimationFrame(frame);
  }

  renderer.render(0, 1 / 60);
  platform.requestAnimationFrame(frame);
  return { engine, save, sound, renderer, atlas, cloudSync };
}
