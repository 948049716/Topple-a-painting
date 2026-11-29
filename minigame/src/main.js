// @ts-check
import { SoundEngine } from './audio/sound-engine.js';
import { CloudSyncService } from './core/cloud-sync.js';
import {
  CASCADE_TAIL_MS,
  FeatureFlags,
  LEVEL_PACK_FILES,
  SWIPE_THRESHOLD_PX,
  getSkinById,
  stepDelayMs
} from './core/constants.js';
import { GameEngine } from './core/engine.js';
import { buildCloudKVData, buildLeaderboard } from './core/leaderboard.js';
import { SaveManager } from './core/save.js';
import { CanvasRenderer } from './renderer/canvas-renderer.js';
import { UIAtlas, setGameFontFamily } from './renderer/ui-atlas.js';

/** @typedef {import('../../types/domain.d.ts').Dir} Dir */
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
  sound.startBgm('assets/bgm_sunny_atelier.mp3');

  const renderer = new CanvasRenderer(platform, engine, atlas, cloudSync);

  const launchParams = platform.getLaunchParams
    ? platform.getLaunchParams()
    : { levelId: platform.getLaunchLevelId ? platform.getLaunchLevelId() : null, inviterOpenId: null };

  if (
    launchParams.levelId !== null &&
    launchParams.levelId >= 1 &&
    launchParams.levelId <= levelDefs.length &&
    engine.isLevelUnlocked(launchParams.levelId)
  ) {
    engine.loadLevelById(launchParams.levelId, false);
    renderer.screen = 'play';
  }

  if (save.countCleared() > 0 && platform.submitLeaderboardScore) {
    platform.submitLeaderboardScore(buildCloudKVData(save));
  }

  // Non-blocking CloudBase login: cross-device merge + strict new-user invite attribution + pre-warm global rank
  void cloudSync.initAndLogin(launchParams.inviterOpenId).then(ok => {
    if (!ok) return;
    sound.soundStyle = getSkinById(save.getActiveSkinId()).soundStyle;
    renderer.recomputeBoardMetrics();
    if (save.countCleared() > 0 && platform.submitLeaderboardScore) {
      platform.submitLeaderboardScore(buildCloudKVData(save));
    }
    void cloudSync.fetchLeaderboard('progress');
  });

  // Active cascade playback queue driven strictly by rAF timestamps (pause-safe, zero setTimeout drift)
  /** @type {{ triggerMs: number; ev: CascadeEvent; comboN: number; voiceInLayer: number }[]} */
  let pendingSteps = [];
  let cascadeEndAtMs = 0;
  let lastFrameMs = 0;
  let currentNowMs = 0;

  // Bind engine domain events → audio + renderer + analytics + CloudBase sync
  engine.onEvent(ev => {
    const now = currentNowMs;
    if (ev.type === 'LEVEL_LOADED') {
      pendingSteps = [];
      cascadeEndAtMs = 0;
      sound.setBgmDucking(false);
      renderer.syncLevelVisuals();
      platform.reportEvent('level_start', {
        level_id: ev.levelId,
        is_replay: Boolean(save.data.clearedLevels[ev.levelId])
      });
    } else if (ev.type === 'CASCADE_STARTED') {
      sound.setBgmDucking(true);
      if (ev.events.length > 0) {
        renderer.onMascotPushStart(ev.events[0].cellIndex, now);
        sound.playMascotSound(save.getActiveSkinId(), 'push');
      }
      // Precompute accelerated layer timestamps (docs/01 §6.1)
      /** @type {number[]} */
      const layerTimes = [0];
      for (let t = 1; t <= ev.maxLayer + 1; t++) {
        layerTimes[t] = layerTimes[t - 1] + stepDelayMs(t - 1);
      }
      /** @type {Record<number, number>} */
      const perLayer = {};
      pendingSteps = ev.events.map((step, idx) => {
        perLayer[step.layer] = (perLayer[step.layer] || 0) + 1;
        return {
          triggerMs: now + layerTimes[step.layer],
          ev: step,
          comboN: idx + 1,
          voiceInLayer: perLayer[step.layer]
        };
      });
      cascadeEndAtMs = now + layerTimes[ev.maxLayer] + CASCADE_TAIL_MS;
      platform.reportEvent('push_executed', {
        level_id: engine.currentLevel().def.levelId,
        push_idx: ev.pushIndex,
        chain_size: ev.events.length
      });
    } else if (ev.type === 'CASCADE_FINISHED') {
      sound.setBgmDucking(false);
      renderer.onCascadeFinishedVisual(ev.chainSize, now);
    } else if (ev.type === 'TAP_NEED_SWIPE') {
      renderer.triggerWiggle(ev.cellIndex, now);
    } else if (ev.type === 'UNDO_APPLIED') {
      renderer.triggerUndoVisual(ev.restoredCells, now);
      sound.playUndo();
      platform.reportEvent('level_action', {
        level_id: engine.currentLevel().def.levelId,
        action_type: 'undo',
        hints_left: engine.hintsLeft
      });
    } else if (ev.type === 'HINT_SHOWN') {
      sound.playHint();
      renderer.showToast('💡 照着黄色滑标推这一块', now);
      platform.reportEvent('level_action', {
        level_id: engine.currentLevel().def.levelId,
        action_type: 'hint',
        hints_left: ev.hintsLeft
      });
    } else if (ev.type === 'LEVEL_WON') {
      renderer.triggerWinCelebration(now);
      renderer.onMascotWin(now);
      sound.playWin();
      sound.playMascotSound(save.getActiveSkinId(), 'win');
      if (platform.submitLeaderboardScore) {
        platform.submitLeaderboardScore(buildCloudKVData(save));
      }
      cloudSync.scheduleSyncSave(300);
      if (ev.newlyUnlockedSkins.length) {
        const s = getSkinById(ev.newlyUnlockedSkins[0]);
        renderer.showToast(`🎉 解锁新皮肤：${s.name}！`, now);
      }
      platform.reportEvent('level_win', {
        level_id: ev.levelId,
        pushes_used: ev.pushesUsed,
        best_chain: ev.bestChain,
        is_perfect: ev.isPerfect,
        duration_sec: Math.round((Date.now() - engine.levelStartTs) / 1000)
      });
    } else if (ev.type === 'LEVEL_FAILED') {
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

  // Helper for rewarded ad + graceful fallback (docs/05 §2.3)
  let adBusy = false;
  let checkInBusy = false;
  let redeemBusy = false;

  /**
   * @param {'A1' | 'A2' | 'A3'} slotId
   * @param {() => void} onReward
   */
  async function triggerRewardedAction(slotId, onReward) {
    if (adBusy) return;
    if (!FeatureFlags.adEnabled || FeatureFlags.isPremiumDesktop) {
      onReward();
      return;
    }
    adBusy = true;
    const levelId = engine.currentLevel().def.levelId;
    platform.reportEvent('ad_event', { slot_id: slotId, stage: 'request', level_id: levelId });
    try {
      const res = await platform.showRewardedAd(slotId);
      if (res.completed) {
        platform.reportEvent('ad_event', { slot_id: slotId, stage: 'complete', level_id: levelId });
        onReward();
      } else if (res.error) {
        platform.reportEvent('ad_event', { slot_id: slotId, stage: 'error', level_id: levelId });
        renderer.showToast('暂无可播放视频，请稍后再试', currentNowMs);
      } else {
        renderer.showToast('完整观看视频后即可领取奖励', currentNowMs);
      }
    } finally {
      adBusy = false;
    }
  }

  /**
   * Friend leaderboard reads WeChat friend relations → gate behind the privacy guide first.
   * Global progress/chain tabs also trigger a fresh CloudBase leaderboard fetch.
   * @param {'progress' | 'chain' | 'friends'} [tab]
   */
  async function openLeaderboardGuarded(tab) {
    const target = tab || renderer.rankTab;
    if (target === 'friends' && renderer.hasWeChatFriendsRank() && platform.requestPrivacy) {
      const agreed = await platform.requestPrivacy();
      if (!agreed) {
        renderer.openLeaderboard('progress');
        renderer.showToast('同意隐私保护指引后可查看好友排行', currentNowMs);
        void cloudSync.fetchLeaderboard('progress');
        return;
      }
    }
    renderer.openLeaderboard(tab);
    if (target === 'chain') {
      void cloudSync.fetchLeaderboard('chain');
    } else {
      void cloudSync.fetchLeaderboard('progress');
    }
  }

  // Gesture state machine (docs/04 §3.2)
  /** @type {{ cellIndex: number; x0: number; y0: number; dir: Dir | null } | null} */
  let boardDrag = null;
  /** @type {{ lastY: number } | null} */
  let rankDrag = null;
  /** @type {{ startY: number; lastY: number; moved: boolean; hit: { id: string; payload?: any } | null } | null} */
  let galleryDrag = null;

  /**
   * @param {string} id
   * @param {any} payload
   */
  function handleUIButton(id, payload) {
    if (id === 'skip_splash') {
      renderer.screen = 'select';
      renderer.galleryNeedsAutoScroll = true;
      sound.playTap();
    } else if (id === 'close_overlay') {
      if (renderer.overlay === 'leaderboard' && platform.postOpenDataMessage) {
        platform.postOpenDataMessage({ type: 'HIDE_RANK' });
      }
      renderer.overlay = 'none';
      sound.playUndo();
    } else if (id === 'back_select' || id === 'open_gallery') {
      if (engine.busy) return;
      if (renderer.overlay === 'leaderboard' && platform.postOpenDataMessage) {
        platform.postOpenDataMessage({ type: 'HIDE_RANK' });
      }
      renderer.overlay = 'none';
      renderer.screen = 'select';
      renderer.galleryNeedsAutoScroll = true;
      sound.playUndo();
    } else if (id === 'scroll_to_progress') {
      const targetId = renderer.getCurrentProgressLevelId();
      renderer.scrollGalleryToProgress();
      sound.playTap();
      renderer.showToast(`已定位到第 ${targetId} 关进度`, currentNowMs);
    } else if (id === 'open_leaderboard') {
      void openLeaderboardGuarded();
      sound.playTap();
      platform.reportEvent('open_leaderboard', { cleared: save.countCleared() });
    } else if (id === 'switch_rank_tab' && (payload === 'progress' || payload === 'chain' || payload === 'friends')) {
      void openLeaderboardGuarded(payload);
      sound.playTap();
    } else if (id === 'open_skins') {
      renderer.overlay = 'skins';
      sound.playTap();
      // Pull latest cloud invite progress whenever the player opens the skins showcase
      void cloudSync.refreshProfile(true);
    } else if (id === 'open_collage') {
      renderer.openCollage();
      sound.playTap();
    } else if (id === 'switch_collage_page' && typeof payload === 'number') {
      renderer.openCollage(payload);
      sound.playTap();
    } else if (id === 'open_info') {
      renderer.overlay = 'info';
      sound.playTap();
      void cloudSync.refreshProfile();
    } else if (id === 'auth_profile') {
      sound.playTap();
      if (platform.requestUserProfile) {
        void (async () => {
          const agreed = platform.requestPrivacy ? await platform.requestPrivacy() : true;
          if (!agreed) {
            renderer.showToast('同意隐私保护指引后可获取头像昵称', currentNowMs);
            return;
          }
          const profile = await platform.requestUserProfile?.();
          if (profile && (profile.nickname || profile.avatarUrl)) {
            await cloudSync.updateProfile(profile);
          } else {
            renderer.showToast('请直接点击「授权头像」按钮完成微信授权', currentNowMs);
          }
        })();
      }
    } else if (id === 'open_redeem') {
      if (redeemBusy) return;
      sound.playTap();
      if (!platform.promptTextInput) {
        renderer.showToast('当前环境暂不支持输入兑换码', currentNowMs);
        return;
      }
      redeemBusy = true;
      void (async () => {
        try {
          const input = await platform.promptTextInput?.({
            title: '礼包兑换码',
            placeholder: '请输入兑换码',
            confirmText: '立即兑换'
          });
          if (input === null || input === undefined) return;
          const res = await cloudSync.redeemCode(input);
          if (res.ok) {
            sound.playWin();
            platform.reportEvent('redeem_code', { ok: true });
          } else {
            sound.playUndo();
            platform.reportEvent('redeem_code', { ok: false });
          }
        } finally {
          redeemBusy = false;
        }
      })();
    } else if (id === 'open_feedback') {
      if (!(platform.openFeedback && platform.openFeedback())) {
        renderer.showToast('可点右上角「···」→「反馈与投诉」提交意见', currentNowMs);
      }
      sound.playTap();
    } else if (id === 'open_privacy') {
      if (!(platform.openPrivacyContract && platform.openPrivacyContract())) {
        renderer.showToast('当前环境暂不支持打开隐私保护指引', currentNowMs);
      }
      sound.playTap();
    } else if (id === 'jump_gold') {
      if (engine.busy) return;
      const target = engine.levels.find(lv => {
        const rec = save.data.clearedLevels[lv.def.levelId];
        return Boolean(rec && !rec.perfect);
      });
      if (!target) {
        renderer.showToast(`已集齐全部 ${levelDefs.length} 枚完美金框！`, currentNowMs);
      } else {
        renderer.overlay = 'none';
        renderer.screen = 'play';
        engine.loadLevelById(target.def.levelId, false);
        renderer.showToast('补金框：不用提示/撤销/加推力，一次推倒即得金框', currentNowMs);
      }
      sound.playTap();
    } else if (id === 'toggle_mute') {
      sound.muted = engine.toggleMute();
      sound.syncBgm();
      if (!sound.muted) sound.playClack(2, 1);
    } else if (id === 'toggle_bgm') {
      if (sound.muted) {
        sound.muted = engine.toggleMute();
        if (!save.data.settings.bgmEnabled) engine.toggleBgm();
        sound.bgmEnabled = true;
      } else {
        sound.bgmEnabled = engine.toggleBgm();
      }
      sound.syncBgm();
      if (sound.bgmEnabled && !sound.muted) sound.playTap();
      renderer.showToast(sound.bgmEnabled ? '已开启微风画室背景音乐' : '已关闭背景音乐', currentNowMs);
    } else if (id === 'toggle_haptics') {
      sound.haptics = engine.toggleHaptics();
      if (sound.haptics) platform.vibrateShort('light');
      sound.playTap();
      renderer.showToast(sound.haptics ? '已开启连锁轻震动' : '已关闭震动反馈', currentNowMs);
    } else if (id === 'undo') {
      engine.undo();
    } else if (id === 'reset') {
      if (engine.resetLevel()) {
        sound.playUndo();
        platform.reportEvent('level_action', {
          level_id: engine.currentLevel().def.levelId,
          action_type: 'reset',
          hints_left: engine.hintsLeft
        });
      }
    } else if (id === 'replay') {
      engine.resetLevel();
      sound.playTap();
    } else if (id === 'next_level') {
      if (!engine.nextLevel()) {
        renderer.overlay = 'none';
        renderer.screen = 'select';
        renderer.galleryNeedsAutoScroll = true;
      }
      sound.playTap();
    } else if (id === 'hint') {
      const snap = engine.getSnapshot();
      if (snap.hintsLeft <= 0 && engine.canOfferExtraHints()) {
        void triggerRewardedAction('A2', () => {
          engine.grantExtraHints();
          engine.requestHint();
        });
      } else {
        engine.requestHint();
      }
    } else if (id === 'extra_push') {
      if (engine.canOfferExtraPush()) {
        void triggerRewardedAction('A1', () => {
          engine.grantExtraPush();
        });
      }
    } else if (id === 'select_level' && typeof payload === 'number') {
      if (engine.busy) return;
      renderer.overlay = 'none';
      renderer.screen = 'play';
      engine.loadLevelById(payload, false);
      sound.playTap();
    } else if (id === 'locked_level' && typeof payload === 'number') {
      const needId = Math.max(1, save.data.highestUnlockedLevel);
      renderer.showToast(`推倒第 ${needId} 关后逐步解锁第 ${payload} 关`, currentNowMs);
      sound.playUndo();
    } else if (id === 'equip_skin' && typeof payload === 'string') {
      engine.equipSkin(payload);
    } else if (id === 'claim_free_skin' && typeof payload === 'string') {
      void cloudSync.claimFreeSkin(payload);
    } else if (id === 'checkin_skin') {
      if (checkInBusy) return;
      checkInBusy = true;
      void cloudSync.checkIn().then(res => {
        if (res.ok && !res.unlocked) sound.playTap();
        else if (!res.ok) sound.playUndo();
      }).finally(() => {
        checkInBusy = false;
      });
    } else if (id === 'invite_skin' && typeof payload === 'string') {
      // STRICT NEW-USER INVITE RULE:
      // Never auto-unlock on share return; attach caller's cloud openId so CloudBase `gameApi(login)`
      // verifies a brand-new user entered via this card before crediting the inviter.
      sound.playTap();
      const def = engine.currentLevel().def;
      const inviterId = cloudSync.openId || save.data.cloudOpenId || '';
      const query = inviterId
        ? `inviter=${encodeURIComponent(inviterId)}&invite=${payload}&level=${def.levelId}`
        : `invite=${payload}&level=${def.levelId}`;
      platform.shareMessage({
        title: '来和我一起玩《推倒一幅画》！单指推倒骨牌点亮像素画，超解压～',
        query
      });
      platform.reportEvent('share_event', { scene: 'invite_skin', skin_id: payload });
      if (!inviterId && cloudSync.cloudAvailable) {
        void cloudSync.initAndLogin();
      }
      renderer.showToast('新好友通过你的卡片首次进入游戏后即可解锁', currentNowMs);
    } else if (id === 'trial_skin' && typeof payload === 'string') {
      void triggerRewardedAction('A3', () => {
        engine.startSkinTrial(payload);
      });
    } else if (id === 'share_win') {
      const def = engine.currentLevel().def;
      platform.shareMessage({
        title: `我用 ${engine.used} 推倒了《${def.name}》，最高连锁 ×${engine.bestChainInLevel}！来试试你能不能推倒？`,
        query: `level=${def.levelId}`
      });
      platform.reportEvent('share_event', { scene: 'win', level_id: def.levelId });
      renderer.showToast('已呼出战绩分享', currentNowMs);
    } else if (id === 'save_collage') {
      const sets = renderer.getCollageSets();
      const activeSet = sets[renderer.collagePageIndex] || sets[0];
      const saveToAlbum = platform.saveCanvasToAlbum;
      if (saveToAlbum) {
        void (async () => {
          const agreed = platform.requestPrivacy ? await platform.requestPrivacy() : true;
          if (!agreed) {
            renderer.showToast('同意隐私保护指引后才能保存到相册', currentNowMs);
            return;
          }
          const ok = await saveToAlbum.call(platform, renderer.renderCollageExportCanvas());
          renderer.showToast(
            ok ? `已保存${activeSet ? activeSet.title : '全家福'}海报` : '保存未完成，可在设置中开启相册权限',
            currentNowMs
          );
        })();
      } else {
        renderer.showToast('当前环境不支持保存相册', currentNowMs);
      }
    } else if (id === 'help_share') {
      // Pure help request: never grants any reward (anti-induced-sharing rule)
      const def = engine.currentLevel().def;
      platform.shareMessage({
        title: `《${def.name}》还差 ${engine.getSnapshot().remainingStanding} 块推不倒，快来帮我想想先推哪一块？`,
        query: `level=${def.levelId}`
      });
      platform.reportEvent('share_event', { scene: 'help', level_id: def.levelId });
    } else if (id === 'share_collage') {
      const sets = renderer.getCollageSets();
      const activeSet = sets[renderer.collagePageIndex] || sets[0];
      const gold = save.countGoldFrames();
      const cleared = save.countCleared();
      platform.shareMessage({
        title: activeSet
          ? `我已解锁《推倒一幅画》${activeSet.title}！累计点亮 ${cleared}/${levelDefs.length} 画，最高连锁 ×${save.data.globalBestChain}！`
          : `我已推倒 ${cleared}/${levelDefs.length} 幅像素画！最高连锁 ×${save.data.globalBestChain}，收集 ${gold} 枚完美金框！`
      });
      platform.reportEvent('share_event', { scene: 'collage', level_id: activeSet ? activeSet.endId : levelDefs.length });
      renderer.showToast('已呼出分享面板', currentNowMs);
    } else if (id === 'share_rank') {
      const cloudProgress = cloudSync.getLeaderboardData('progress');
      const rankInfo = buildLeaderboard(save, 'progress', cloudProgress);
      platform.shareMessage({
        title: `我在《推倒一幅画》排第 ${rankInfo.myEntry.rank} 名！已点亮 ${save.countCleared()}/${levelDefs.length} 幅画，最高连 ×${save.data.globalBestChain}！`
      });
      platform.reportEvent('share_event', { scene: 'leaderboard', cleared: save.countCleared() });
      renderer.showToast('已呼出战绩分享', currentNowMs);
    } else if (id === 'pet_mascot') {
      const skinId = save.getActiveSkinId();
      if (skinId !== 'warm_wood') {
        renderer.triggerMascotPet(currentNowMs);
        sound.playMascotSound(skinId, 'pet');
      }
    }
  }

  platform.onPointerDown(p => {
    sound.ensureReady();
    const pt = renderer.screenToLogical(p.x, p.y);
    const hit = renderer.hitTestUI(pt.x, pt.y);

    // Inside the vertical-scroll gallery viewport: defer card tap until pointerUp so vertical drags scroll cleanly
    if (renderer.screen === 'select' && renderer.overlay === 'none') {
      const gr = renderer.galleryListRect;
      const inGallery = pt.x >= gr.x && pt.x <= gr.x + gr.w && pt.y >= gr.y && pt.y <= gr.y + gr.h;
      if (inGallery && (!hit || hit.id === 'select_level' || hit.id === 'locked_level')) {
        galleryDrag = { startY: pt.y, lastY: pt.y, moved: false, hit };
        return;
      }
    }

    if (hit) {
      handleUIButton(hit.id, hit.payload);
      return;
    }
    if (renderer.overlay === 'leaderboard') {
      const r = renderer.rankListRect;
      if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        rankDrag = { lastY: pt.y };
      }
      return;
    }
    if (renderer.overlay !== 'none' || renderer.screen !== 'play') return;

    const snap = engine.getSnapshot();
    if (snap.busy || snap.ended !== 'playing') return;

    const cellIndex = renderer.hitTestCell(pt.x, pt.y);
    if (cellIndex < 0) return;
    if (!snap.level.present[cellIndex] || snap.fallen[cellIndex]) return;

    boardDrag = { cellIndex, x0: pt.x, y0: pt.y, dir: null };
    renderer.dragVisual = { cellIndex, dir: null };
  });

  platform.onPointerMove(p => {
    const pt = renderer.screenToLogical(p.x, p.y);
    if (galleryDrag) {
      const dy = galleryDrag.lastY - pt.y;
      galleryDrag.lastY = pt.y;
      if (!galleryDrag.moved && Math.abs(pt.y - galleryDrag.startY) >= 8) {
        galleryDrag.moved = true;
      }
      if (galleryDrag.moved) {
        renderer.scrollGallery(dy);
      }
      return;
    }
    if (rankDrag) {
      const dy = rankDrag.lastY - pt.y;
      rankDrag.lastY = pt.y;
      renderer.scrollLeaderboard(dy);
      return;
    }
    if (!boardDrag) return;
    const dx = pt.x - boardDrag.x0;
    const dy = pt.y - boardDrag.y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD_PX) return;

    const tp = engine.currentLevel().types[boardDrag.cellIndex];
    /** @type {Dir} */
    const dir = (tp && tp !== '.' && tp !== '+')
      ? tp
      : (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '>' : '<') : (dy > 0 ? 'v' : '^'));
    boardDrag.dir = dir;
    renderer.dragVisual = { cellIndex: boardDrag.cellIndex, dir };
  });

  platform.onPointerUp(() => {
    if (galleryDrag) {
      const gd = galleryDrag;
      galleryDrag = null;
      if (!gd.moved && gd.hit) {
        handleUIButton(gd.hit.id, gd.hit.payload);
      }
      return;
    }
    rankDrag = null;
    if (!boardDrag) return;
    const d = boardDrag;
    boardDrag = null;
    renderer.dragVisual = null;
    if (d.dir) {
      engine.pushCell(d.cellIndex, d.dir);
    } else {
      engine.tapCell(d.cellIndex);
    }
  });

  if (platform.onWheel) {
    platform.onWheel(deltaY => {
      if (renderer.overlay === 'leaderboard') {
        renderer.scrollLeaderboard(deltaY * 0.6);
      } else if (renderer.screen === 'select' && renderer.overlay === 'none') {
        renderer.scrollGallery(deltaY * 0.6);
      }
    });
  }

  platform.onResize(vp => renderer.resize(vp));
  platform.onLifecycle(state => {
    sound.onLifecycle(state);
    if (state === 'show') {
      // Refresh cloud state on foreground return (picks up verified new-friend invites & cross-device progress)
      void cloudSync.refreshProfile();
    }
  });

  // Hot-start from a friend's share card while the game was in background
  if (platform.onLaunchParams) {
    platform.onLaunchParams(({ levelId, inviterOpenId }) => {
      if (inviterOpenId && !cloudSync.ready) {
        void cloudSync.initAndLogin(inviterOpenId);
      }
      if (
        levelId !== null &&
        levelId >= 1 &&
        levelId <= levelDefs.length &&
        engine.isLevelUnlocked(levelId) &&
        !engine.busy
      ) {
        boardDrag = null;
        renderer.dragVisual = null;
        renderer.overlay = 'none';
        renderer.screen = 'play';
        engine.loadLevelById(levelId, false);
        renderer.showToast(`好友邀请你挑战第 ${levelId} 关`, currentNowMs);
      }
    });
  } else if (platform.onLaunchQuery) {
    platform.onLaunchQuery(levelId => {
      if (levelId < 1 || levelId > levelDefs.length || !engine.isLevelUnlocked(levelId) || engine.busy) return;
      boardDrag = null;
      renderer.dragVisual = null;
      renderer.overlay = 'none';
      renderer.screen = 'play';
      engine.loadLevelById(levelId, false);
      renderer.showToast(`好友邀请你挑战第 ${levelId} 关`, currentNowMs);
    });
  }

  /** @type {string} */
  let feedbackKey = '';
  /** @type {string} */
  let userInfoKey = '';

  const bootEpochMs = Date.now();

  // Main render & cascade playback loop
  /** @param {number} [_ts] */
  function frame(_ts) {
    const ts = Date.now() - bootEpochMs;
    currentNowMs = ts;
    const dtSec = lastFrameMs ? Math.min(0.05, Math.max(0.001, (ts - lastFrameMs) / 1000)) : 1 / 60;
    lastFrameMs = ts;

    // Drain cascade steps scheduled up to current timestamp
    while (pendingSteps.length > 0 && pendingSteps[0].triggerMs <= ts) {
      const item = pendingSteps.shift();
      if (!item) break;
      renderer.triggerFall(item.ev.cellIndex, item.ev.fallDir, item.comboN, ts);
      sound.playClack(item.ev.layer, item.voiceInLayer);
      sound.pulseCascadeHaptic(ts);
      if (renderer.onMascotCascadeStep(item.ev.cellIndex, item.comboN, ts)) {
        sound.playMascotSound(save.getActiveSkinId(), 'combo');
      }
    }

    if (engine.busy && pendingSteps.length === 0 && cascadeEndAtMs > 0 && ts >= cascadeEndAtMs) {
      cascadeEndAtMs = 0;
      engine.completeCascade();
    }

    renderer.render(ts, dtSec);
    syncNativeButtons();
    platform.requestAnimationFrame(frame);
  }

  // Align transparent native WeChat overlays (FeedbackButton & UserInfoButton) with drawn settings buttons
  function syncNativeButtons() {
    if (platform.syncFeedbackButton) {
      const r = renderer.overlay === 'info' ? renderer.feedbackRect : null;
      const key = r ? `${r.x},${r.y},${r.w},${r.h},${renderer.scale},${renderer.offsetX}` : '';
      if (key !== feedbackKey) {
        feedbackKey = key;
        platform.syncFeedbackButton(r ? {
          left: renderer.offsetX + r.x * renderer.scale,
          top: r.y * renderer.scale,
          width: r.w * renderer.scale,
          height: r.h * renderer.scale
        } : null);
      }
    }
    if (platform.syncUserInfoButton) {
      const r = renderer.overlay === 'info' ? renderer.userInfoRect : null;
      const key = r ? `${r.x},${r.y},${r.w},${r.h},${renderer.scale},${renderer.offsetX}` : '';
      if (key !== userInfoKey) {
        userInfoKey = key;
        platform.syncUserInfoButton(
          r ? {
            left: renderer.offsetX + r.x * renderer.scale,
            top: r.y * renderer.scale,
            width: r.w * renderer.scale,
            height: r.h * renderer.scale
          } : null,
          profile => {
            sound.playTap();
            void cloudSync.updateProfile(profile);
          }
        );
      }
    }
  }

  renderer.render(0, 1 / 60);
  platform.requestAnimationFrame(frame);
  return { engine, save, sound, renderer, atlas, cloudSync };
}
