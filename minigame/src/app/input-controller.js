// @ts-check
import { SWIPE_THRESHOLD_PX } from '../core/constants.js';

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */
/** @typedef {import('../audio/sound-engine.js').SoundEngine} SoundEngine */
/** @typedef {import('../renderer/canvas-renderer.js').CanvasRenderer} CanvasRenderer */
/** @typedef {import('../services/cloud-sync.js').CloudSyncService} CloudSyncService */

/**
 * @typedef {{
 *   platform: IPlatformAdapter;
 *   engine: GameEngine;
 *   sound: SoundEngine;
 *   renderer: CanvasRenderer;
 *   cloudSync: CloudSyncService;
 *   totalLevels: number;
 *   getNowMs: () => number;
 *   dispatchAction: (id: string, payload?: any) => void;
 * }} InputControllerContext
 */

/**
 * Bind pointer/swipe/scroll gestures, viewport resize, lifecycle hooks, hot-start launch params,
 * and native transparent WeChat overlay button alignment.
 * @param {InputControllerContext} ctx
 * @returns {{ syncNativeButtons: () => void }}
 */
export function bindInputController(ctx) {
  const { platform, engine, sound, renderer, cloudSync, totalLevels, getNowMs, dispatchAction } = ctx;

  // Gesture state machine (docs/04 §3.2)
  /** @type {{ cellIndex: number; x0: number; y0: number; dir: Dir | null } | null} */
  let boardDrag = null;
  /** @type {{ lastY: number } | null} */
  let rankDrag = null;
  /** @type {{ startY: number; lastY: number; moved: boolean; hit: { id: string; payload?: any } | null } | null} */
  let galleryDrag = null;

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
      dispatchAction(hit.id, hit.payload);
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
        dispatchAction(gd.hit.id, gd.hit.payload);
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
      void cloudSync.refreshProfile();
    }
  });

  // Hot-start from a friend's share card while the game was in background
  if (platform.onLaunchParams) {
    platform.onLaunchParams(({ levelId }) => {
      if (
        levelId !== null &&
        levelId >= 1 &&
        levelId <= totalLevels &&
        engine.isLevelUnlocked(levelId) &&
        !engine.busy
      ) {
        boardDrag = null;
        renderer.dragVisual = null;
        renderer.overlay = 'none';
        renderer.screen = 'play';
        engine.loadLevelById(levelId, false);
        renderer.showToast(`好友邀请你挑战第 ${levelId} 关`, getNowMs());
      }
    });
  }

  let feedbackKey = '';
  let userInfoKey = '';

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

  return { syncNativeButtons };
}
