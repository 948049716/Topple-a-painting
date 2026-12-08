// @ts-check
import { FeatureFlags, getSkinById } from '../core/constants.js';
import { formatShortDateKey } from '../core/daily-challenge.js';
import { buildLeaderboard } from '../core/leaderboard.js';
import { getBeijingDateKey } from '../core/save.js';

/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */
/** @typedef {import('../core/save.js').SaveManager} SaveManager */
/** @typedef {import('../audio/sound-engine.js').SoundEngine} SoundEngine */
/** @typedef {import('../renderer/canvas-renderer.js').CanvasRenderer} CanvasRenderer */
/** @typedef {import('../services/cloud-sync.js').CloudSyncService} CloudSyncService */

/**
 * @typedef {{
 *   platform: IPlatformAdapter;
 *   engine: GameEngine;
 *   save: SaveManager;
 *   sound: SoundEngine;
 *   renderer: CanvasRenderer;
 *   cloudSync: CloudSyncService;
 *   totalLevels: number;
 *   getNowMs: () => number;
 * }} AppActionContext
 */

/**
 * Create a table-driven UI button action dispatcher (replaces monolithic if/else dispatch in main.js).
 * @param {AppActionContext} ctx
 * @returns {(id: string, payload?: any) => void}
 */
export function createActionDispatcher(ctx) {
  const { platform, engine, save, sound, renderer, cloudSync, totalLevels, getNowMs } = ctx;

  let adBusy = false;
  let checkInBusy = false;
  let redeemBusy = false;

  /**
   * Helper for rewarded ad + pre-traffic-master graceful fallback (docs/05 §2.3).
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
        renderer.showToast('暂无可播放视频，请稍后再试', getNowMs());
      } else {
        renderer.showToast('完整观看视频后即可领取奖励', getNowMs());
      }
    } finally {
      adBusy = false;
    }
  }

  /**
   * Friend leaderboard reads WeChat friend relations -> gate behind privacy guide first.
   * Global progress/chain tabs also trigger a fresh CloudBase leaderboard fetch.
   * @param {'progress' | 'chain' | 'friends'} [tab]
   */
  async function openLeaderboardGuarded(tab) {
    const target = tab || renderer.rankTab;
    if (target === 'friends' && renderer.hasWeChatFriendsRank() && platform.requestPrivacy) {
      const agreed = await platform.requestPrivacy();
      if (!agreed) {
        renderer.openLeaderboard('progress');
        renderer.showToast('同意隐私保护指引后可查看好友排行', getNowMs());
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

  function returnToGallery() {
    if (engine.busy) return;
    if (renderer.overlay === 'leaderboard' && platform.postOpenDataMessage) {
      platform.postOpenDataMessage({ type: 'HIDE_RANK' });
    }
    renderer.overlay = 'none';
    renderer.screen = 'select';
    renderer.galleryNeedsAutoScroll = true;
    sound.playUndo();
  }

  /** @type {Record<string, (payload?: any) => void>} */
  const handlers = {
    skip_splash() {
      renderer.screen = 'select';
      renderer.galleryNeedsAutoScroll = true;
      sound.playTap();
    },

    close_overlay() {
      if (renderer.overlay === 'leaderboard' && platform.postOpenDataMessage) {
        platform.postOpenDataMessage({ type: 'HIDE_RANK' });
      }
      renderer.overlay = 'none';
      sound.playUndo();
    },

    back_select: returnToGallery,
    open_gallery: returnToGallery,

    scroll_to_progress() {
      const targetId = renderer.getCurrentProgressLevelId();
      renderer.scrollGalleryToProgress(true);
      sound.playTap();
      renderer.showToast(`已定位到第 ${targetId} 关进度`, getNowMs());
    },

    open_daily() {
      if (engine.busy) return;
      const dateKey = renderer.getTodayDateKey() || getBeijingDateKey();
      renderer.overlay = 'none';
      renderer.screen = 'play';
      engine.startDailyChallenge(dateKey);
      sound.playTap();
      const done = save.hasCompletedDaily(dateKey);
      const shortDate = formatShortDateKey(dateKey);
      renderer.showToast(
        done ? `重温 ${shortDate} 每日一画` : `今日挑战 · ${shortDate} 全服同题`,
        getNowMs()
      );
      platform.reportEvent('daily_start', {
        date_key: dateKey,
        level_id: engine.currentLevel().def.levelId
      });
    },

    open_leaderboard() {
      void openLeaderboardGuarded();
      sound.playTap();
      platform.reportEvent('open_leaderboard', { cleared: save.countCleared() });
    },

    switch_rank_tab(payload) {
      if (payload === 'progress' || payload === 'chain' || payload === 'friends') {
        void openLeaderboardGuarded(payload);
        sound.playTap();
      }
    },

    open_skins() {
      renderer.skinsScroll.jumpTo(0);
      renderer.overlay = 'skins';
      sound.playTap();
      void cloudSync.refreshProfile(true);
    },

    open_collage() {
      renderer.openCollage(undefined, false);
      sound.playTap();
    },

    switch_collage_page(payload) {
      if (typeof payload === 'number') {
        renderer.openCollage(payload, true);
        sound.playTap();
      }
    },

    open_info() {
      renderer.overlay = 'info';
      sound.playTap();
      void cloudSync.refreshProfile();
    },

    auth_profile() {
      sound.playTap();
      if (!platform.requestUserProfile) return;
      void (async () => {
        const agreed = platform.requestPrivacy ? await platform.requestPrivacy() : true;
        if (!agreed) {
          renderer.showToast('同意隐私保护指引后可获取头像昵称', getNowMs());
          return;
        }
        const profile = await platform.requestUserProfile?.();
        if (profile && (profile.nickname || profile.avatarUrl)) {
          await cloudSync.updateProfile(profile);
        } else {
          renderer.showToast('请直接点击「授权头像」按钮完成微信授权', getNowMs());
        }
      })();
    },

    open_redeem() {
      if (redeemBusy) return;
      sound.playTap();
      if (!platform.promptTextInput) {
        renderer.showToast('当前环境暂不支持输入兑换码', getNowMs());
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
    },

    open_feedback() {
      if (!(platform.openFeedback && platform.openFeedback())) {
        renderer.showToast('可点右上角「···」→「反馈与投诉」提交意见', getNowMs());
      }
      sound.playTap();
    },

    open_privacy() {
      if (!(platform.openPrivacyContract && platform.openPrivacyContract())) {
        renderer.showToast('当前环境暂不支持打开隐私保护指引', getNowMs());
      }
      sound.playTap();
    },

    jump_gold() {
      if (engine.busy) return;
      const clearedCount = save.countCleared();
      const goldCount = save.countGoldFrames();
      const target = engine.levels.find(lv => {
        const rec = save.data.clearedLevels[lv.def.levelId];
        return Boolean(rec && !rec.perfect);
      });
      if (goldCount >= totalLevels) {
        renderer.showToast(`已集齐全部 ${totalLevels} 枚完美金框！`, getNowMs());
      } else if (clearedCount === 0) {
        renderer.showToast('推倒首幅画即可点亮完美金框', getNowMs());
      } else if (!target) {
        renderer.showToast('当前已通关画作已全获金框！继续推倒新画吧', getNowMs());
      } else {
        renderer.overlay = 'none';
        renderer.screen = 'play';
        engine.loadLevelById(target.def.levelId, false);
        renderer.showToast('补金框：不用提示与加推力，推倒全部骨牌即得金框', getNowMs());
      }
      sound.playTap();
    },

    toggle_legend_tip() {
      renderer.legendTipOpen = !renderer.legendTipOpen;
      sound.playTap();
    },

    toggle_mute() {
      sound.muted = engine.toggleMute();
      sound.syncBgm();
      if (!sound.muted) sound.playClack(2, 1);
    },

    toggle_bgm() {
      if (sound.muted) {
        sound.muted = engine.toggleMute();
        if (!save.data.settings.bgmEnabled) engine.toggleBgm();
        sound.bgmEnabled = true;
      } else {
        sound.bgmEnabled = engine.toggleBgm();
      }
      sound.syncBgm();
      if (sound.bgmEnabled && !sound.muted) sound.playTap();
      renderer.showToast(sound.bgmEnabled ? '已开启微风画室背景音乐' : '已关闭背景音乐', getNowMs());
    },

    toggle_haptics() {
      sound.haptics = engine.toggleHaptics();
      if (sound.haptics) platform.vibrateShort('light');
      sound.playTap();
      renderer.showToast(sound.haptics ? '已开启连锁轻震动' : '已关闭震动反馈', getNowMs());
    },

    undo() {
      engine.undo();
    },

    reset() {
      if (engine.resetLevel()) {
        sound.playUndo();
        platform.reportEvent('level_action', {
          level_id: engine.currentLevel().def.levelId,
          action_type: 'reset',
          hints_left: engine.hintsLeft
        });
      }
    },

    replay() {
      engine.resetLevel();
      sound.playTap();
    },

    next_level() {
      if (!engine.nextLevel()) {
        renderer.overlay = 'none';
        renderer.screen = 'select';
        renderer.galleryNeedsAutoScroll = true;
      }
      sound.playTap();
    },

    hint() {
      const snap = engine.getSnapshot();
      if (snap.hintsLeft <= 0 && engine.canOfferExtraHints()) {
        void triggerRewardedAction('A2', () => {
          engine.grantExtraHints();
          engine.requestHint();
        });
      } else {
        engine.requestHint();
      }
    },

    extra_push() {
      if (engine.canOfferExtraPush()) {
        void triggerRewardedAction('A1', () => {
          engine.grantExtraPush();
        });
      }
    },

    select_level(payload) {
      if (typeof payload !== 'number' || engine.busy) return;
      renderer.overlay = 'none';
      renderer.screen = 'play';
      engine.loadLevelById(payload, false);
      sound.playTap();
    },

    locked_level(payload) {
      if (typeof payload !== 'number') return;
      const needId = Math.max(1, save.data.highestUnlockedLevel);
      renderer.showToast(`推倒第 ${needId} 关后逐步解锁第 ${payload} 关`, getNowMs());
      sound.playUndo();
    },

    equip_skin(payload) {
      if (typeof payload === 'string') engine.equipSkin(payload);
    },

    preview_skin_sound(payload) {
      if (typeof payload !== 'string') return;
      const skin = getSkinById(payload);
      const now = getNowMs();
      renderer.triggerSkinPreview(skin.id, now);
      if (sound.muted) {
        renderer.showToast('当前已静音，请先开启音效', now);
      } else {
        sound.ensureReady();
        sound.playSkinPreview(skin.id, skin.soundStyle);
        renderer.showToast(`正在试音：${skin.name} · ${skin.soundName}`, now);
      }
    },

    claim_free_skin(payload) {
      if (typeof payload === 'string') void cloudSync.claimFreeSkin(payload);
    },

    checkin_skin() {
      if (checkInBusy) return;
      checkInBusy = true;
      void cloudSync.checkIn().then(res => {
        if (res.ok && !res.unlocked) sound.playTap();
        else if (!res.ok) sound.playUndo();
      }).finally(() => {
        checkInBusy = false;
      });
    },

    goto_skin_level(payload) {
      if (typeof payload !== 'number' || engine.busy) return;
      renderer.overlay = 'none';
      renderer.screen = 'select';
      renderer.galleryNeedsAutoScroll = true;
      sound.playTap();
      renderer.showToast(`推倒第 ${payload} 关即可解锁该皮肤`, getNowMs());
    },

    trial_skin(payload) {
      if (typeof payload !== 'string') return;
      void triggerRewardedAction('A3', () => {
        engine.startSkinTrial(payload);
      });
    },

    share_win() {
      const def = engine.currentLevel().def;
      if (engine.dailyDateKey) {
        const shortDate = formatShortDateKey(engine.dailyDateKey);
        platform.shareMessage({
          title: `我在 ${shortDate}「每日一画」用 ${engine.used} 推点亮《${def.name}》，最高连锁 ×${engine.bestChainInLevel}！`,
          query: `daily=${engine.dailyDateKey}&level=${def.levelId}`
        });
        platform.reportEvent('share_event', { scene: 'daily_win', level_id: def.levelId });
      } else {
        platform.shareMessage({
          title: `我用 ${engine.used} 推倒了《${def.name}》，最高连锁 ×${engine.bestChainInLevel}！来试试你能不能推倒？`,
          query: `level=${def.levelId}`
        });
        platform.reportEvent('share_event', { scene: 'win', level_id: def.levelId });
      }
      renderer.showToast('已呼出战绩分享', getNowMs());
    },

    save_collage() {
      const sets = renderer.getCollageSets();
      const activeSet = sets[renderer.collagePageIndex] || sets[0];
      const saveToAlbum = platform.saveCanvasToAlbum;
      if (!saveToAlbum) {
        renderer.showToast('当前环境不支持保存相册', getNowMs());
        return;
      }
      void (async () => {
        const agreed = platform.requestPrivacy ? await platform.requestPrivacy() : true;
        if (!agreed) {
          renderer.showToast('同意隐私保护指引后才能保存到相册', getNowMs());
          return;
        }
        const ok = await saveToAlbum.call(platform, renderer.renderCollageExportCanvas());
        renderer.showToast(
          ok ? `已保存${activeSet ? activeSet.title : '全家福'}海报` : '保存未完成，可在设置中开启相册权限',
          getNowMs()
        );
      })();
    },

    help_share() {
      // Pure help request: never grants any reward (anti-induced-sharing rule)
      const def = engine.currentLevel().def;
      platform.shareMessage({
        title: `《${def.name}》还差 ${engine.getSnapshot().remainingStanding} 块推不倒，快来帮我想想先推哪一块？`,
        query: `level=${def.levelId}`
      });
      platform.reportEvent('share_event', { scene: 'help', level_id: def.levelId });
    },

    share_collage() {
      const sets = renderer.getCollageSets();
      const activeSet = sets[renderer.collagePageIndex] || sets[0];
      const gold = save.countGoldFrames();
      const cleared = save.countCleared();
      platform.shareMessage({
        title: activeSet
          ? `我已解锁《推出一幅画》${activeSet.title}！累计点亮 ${cleared}/${totalLevels} 画，最高连锁 ×${save.data.globalBestChain}！`
          : `我已推倒 ${cleared}/${totalLevels} 幅像素画！最高连锁 ×${save.data.globalBestChain}，收集 ${gold} 枚完美金框！`
      });
      platform.reportEvent('share_event', { scene: 'collage', level_id: activeSet ? activeSet.endId : totalLevels });
      renderer.showToast('已呼出分享面板', getNowMs());
    },

    share_rank() {
      const cloudProgress = cloudSync.getLeaderboardData('progress');
      const rankInfo = buildLeaderboard(save, 'progress', cloudProgress);
      platform.shareMessage({
        title: `我在《推出一幅画》排第 ${rankInfo.myEntry.rank} 名！已点亮 ${save.countCleared()}/${totalLevels} 幅画，最高连 ×${save.data.globalBestChain}！`
      });
      platform.reportEvent('share_event', { scene: 'leaderboard', cleared: save.countCleared() });
      renderer.showToast('已呼出战绩分享', getNowMs());
    },

    pet_mascot() {
      const skinId = save.getActiveSkinId();
      if (skinId !== 'warm_wood') {
        renderer.triggerMascotPet(getNowMs());
        sound.playMascotSound(skinId, 'pet');
      }
    }
  };

  return (id, payload) => {
    const fn = handlers[id];
    if (fn) fn(payload);
  };
}
