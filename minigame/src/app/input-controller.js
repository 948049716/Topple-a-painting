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
 *   speedUpCascade?: () => void;
 *   onHiddenChange?: (hidden: boolean) => void;
 * }} InputControllerContext
 */

/**
 * Bind pointer/swipe/scroll gestures, viewport resize, lifecycle hooks, hot-start launch params,
 * and native transparent WeChat overlay button alignment.
 * @param {InputControllerContext} ctx
 * @returns {{ syncNativeButtons: () => void }}
 */
export function bindInputController(ctx) {
  const {
    platform, engine, sound, renderer, cloudSync, totalLevels,
    getNowMs, dispatchAction, speedUpCascade, onHiddenChange
  } = ctx;

  // Gesture state machine (docs/04 §3.2) with single-pointer palm rejection
  /** @type {number | null} */
  let activePointerId = null;
  /** @type {{ cellIndex: number; x0: number; y0: number; moved: boolean; dir: Dir | null } | null} */
  let boardDrag = null;
  /** @type {{ id: string; payload?: any; x: number; y: number; w: number; h: number; inside: boolean } | null} */
  let activeBtnPress = null;
  /** @type {{ lastY: number; isFriends: boolean } | null} */
  let rankDrag = null;
  /** @type {{ startY: number; lastY: number; moved: boolean; wasFlinging: boolean; hit: { id: string; payload?: any } | null } | null} */
  let galleryDrag = null;
  /** @type {{ startY: number; lastY: number; moved: boolean; wasFlinging: boolean; hit: { id: string; payload?: any } | null } | null} */
  let skinsDrag = null;
  /** @type {{ startX: number; startY: number; lastX: number; lastY: number; axis: 'x' | 'y' | null } | null} */
  let collageDrag = null;
  let lastCollageWheelFlipMs = 0;

  const hasActiveGesture = () => Boolean(
    boardDrag || activeBtnPress || rankDrag || galleryDrag || skinsDrag || collageDrag
  );

  /**
   * @param {{ x: number; y: number }} pt
   * @param {{ x: number; y: number; w: number; h: number }} rect
   * @param {number} [pad=0]
   */
  const inRect = (pt, rect, pad = 0) =>
    pt.x >= rect.x - pad && pt.x <= rect.x + rect.w + pad && pt.y >= rect.y - pad && pt.y <= rect.y + rect.h + pad;

  platform.onPointerDown(p => {
    const pid = p && typeof p.id === 'number' ? p.id : null;
    if (activePointerId !== null && hasActiveGesture()) return;
    activePointerId = pid;
    sound.ensureReady();
    const now = Date.now();
    const pt = renderer.screenToLogical(p.x, p.y);
    const hit = renderer.hitTestUI(pt.x, pt.y);

    // Inside the vertical-scroll gallery viewport: defer card tap until pointerUp so vertical drags & fling-stop work cleanly
    if (renderer.screen === 'select' && renderer.overlay === 'none') {
      if (inRect(pt, renderer.galleryListRect) && (!hit || hit.id === 'select_level' || hit.id === 'locked_level')) {
        const wasFlinging = renderer.galleryScroll.beginDrag(now);
        galleryDrag = { startY: pt.y, lastY: pt.y, moved: false, wasFlinging, hit };
        renderer.pressedHit = (!wasFlinging && hit) ? { id: hit.id, payload: hit.payload } : null;
        return;
      }
    }

    // Inside the skins list viewport: defer card action button / audition tap until pointerUp so vertical drags work smoothly
    if (renderer.overlay === 'skins' && inRect(pt, renderer.skinsListRect)) {
      if (
        !hit ||
        hit.id === 'equip_skin' ||
        hit.id === 'claim_free_skin' ||
        hit.id === 'checkin_skin' ||
        hit.id === 'goto_skin_level' ||
        hit.id === 'preview_skin_sound' ||
        hit.id === 'trial_skin'
      ) {
        const wasFlinging = renderer.skinsScroll.beginDrag(now);
        skinsDrag = { startY: pt.y, lastY: pt.y, moved: false, wasFlinging, hit };
        renderer.pressedHit = (!wasFlinging && hit) ? { id: hit.id, payload: hit.payload } : null;
        return;
      }
    }

    if (hit) {
      if (renderer.legendTipOpen && hit.id !== 'toggle_legend_tip') {
        renderer.legendTipOpen = false;
      }
      if (hit.id === 'skip_splash') {
        dispatchAction(hit.id, hit.payload);
        return;
      }
      activeBtnPress = {
        id: hit.id,
        payload: hit.payload,
        x: hit.x,
        y: hit.y,
        w: hit.w,
        h: hit.h,
        inside: true
      };
      renderer.pressedHit = { id: hit.id, payload: hit.payload };
      return;
    }

    if (renderer.legendTipOpen) {
      renderer.legendTipOpen = false;
    }

    if (renderer.overlay === 'collage') {
      if (inRect(pt, renderer.collageListRect)) {
        collageDrag = { startX: pt.x, startY: pt.y, lastX: pt.x, lastY: pt.y, axis: null };
      }
      return;
    }

    if (renderer.overlay === 'leaderboard') {
      if (inRect(pt, renderer.rankListRect)) {
        const isFriends = renderer.rankTab === 'friends';
        if (isFriends) {
          renderer.friendsScroll.beginDrag(now);
        } else {
          renderer.rankScroll.beginDrag(now);
        }
        rankDrag = { lastY: pt.y, isFriends };
      }
      return;
    }
    if (renderer.overlay !== 'none' || renderer.screen !== 'play') return;

    const snap = engine.getSnapshot();
    if (snap.busy) {
      const bf = { x: renderer.board.frameX, y: renderer.board.frameY, w: renderer.board.frameW, h: renderer.board.frameH };
      if (inRect(pt, bf) && speedUpCascade) {
        speedUpCascade();
      }
      return;
    }
    if (snap.ended !== 'playing') return;

    const cellIndex = renderer.hitTestStandingCell(pt.x, pt.y);
    if (cellIndex < 0) return;

    boardDrag = { cellIndex, x0: pt.x, y0: pt.y, moved: false, dir: null };
    renderer.dragVisual = { cellIndex, dir: null };
  });

  platform.onPointerMove(p => {
    if (activePointerId !== null && p && typeof p.id === 'number' && p.id !== activePointerId) return;
    const now = Date.now();
    const pt = renderer.screenToLogical(p.x, p.y);
    if (activeBtnPress) {
      const inside = inRect(pt, activeBtnPress, 10);
      activeBtnPress.inside = inside;
      renderer.pressedHit = inside ? { id: activeBtnPress.id, payload: activeBtnPress.payload } : null;
      return;
    }
    if (galleryDrag) {
      const dy = galleryDrag.lastY - pt.y;
      galleryDrag.lastY = pt.y;
      if (!galleryDrag.moved && Math.abs(pt.y - galleryDrag.startY) >= 6) {
        galleryDrag.moved = true;
        renderer.pressedHit = null;
        renderer.galleryNeedsAutoScroll = false;
        renderer.galleryScroll.moveDrag(galleryDrag.startY - pt.y, now);
        renderer.galleryScrollY = renderer.galleryScroll.offset;
        return;
      }
      if (galleryDrag.moved) {
        renderer.galleryNeedsAutoScroll = false;
        renderer.galleryScroll.moveDrag(dy, now);
        renderer.galleryScrollY = renderer.galleryScroll.offset;
      }
      return;
    }
    if (skinsDrag) {
      const dy = skinsDrag.lastY - pt.y;
      skinsDrag.lastY = pt.y;
      if (!skinsDrag.moved && Math.abs(pt.y - skinsDrag.startY) >= 6) {
        skinsDrag.moved = true;
        renderer.pressedHit = null;
        renderer.skinsScroll.moveDrag(skinsDrag.startY - pt.y, now);
        return;
      }
      if (skinsDrag.moved) {
        renderer.skinsScroll.moveDrag(dy, now);
      }
      return;
    }
    if (collageDrag) {
      const dx = pt.x - collageDrag.lastX;
      const dy = collageDrag.lastY - pt.y;
      collageDrag.lastX = pt.x;
      collageDrag.lastY = pt.y;
      const pageStride = renderer.collageListRect.w + 12;

      if (!collageDrag.axis) {
        const totalDx = pt.x - collageDrag.startX;
        const totalDy = pt.y - collageDrag.startY;
        if (Math.max(Math.abs(totalDx), Math.abs(totalDy)) < 6) return;
        const canPageX = renderer.collagePager.pageCount > 1;
        const canScrollY = renderer.collageScroll.maxScroll > 0;
        if (canPageX && (!canScrollY || Math.abs(totalDx) >= Math.abs(totalDy))) {
          collageDrag.axis = 'x';
          renderer.collagePager.beginDrag(now);
          renderer.collagePager.moveDrag(totalDx, pageStride, now);
        } else {
          collageDrag.axis = 'y';
          renderer.collageScroll.beginDrag(now);
          renderer.collageScroll.moveDrag(-totalDy, now);
        }
        return;
      }
      if (collageDrag.axis === 'x') {
        renderer.collagePager.moveDrag(dx, pageStride, now);
      } else {
        renderer.collageScroll.moveDrag(dy, now);
      }
      return;
    }
    if (rankDrag) {
      const dy = rankDrag.lastY - pt.y;
      rankDrag.lastY = pt.y;
      if (rankDrag.isFriends) {
        renderer.friendsScroll.moveDrag(dy, now);
        if (platform.postOpenDataMessage) {
          platform.postOpenDataMessage({ type: 'SCROLL', deltaY: dy });
        }
      } else {
        renderer.rankScroll.moveDrag(dy, now);
        renderer.rankScrollY = renderer.rankScroll.offset;
      }
      return;
    }
    if (!boardDrag) return;
    const dx = pt.x - boardDrag.x0;
    const dy = pt.y - boardDrag.y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD_PX) {
      boardDrag.dir = null;
      renderer.dragVisual = boardDrag.moved ? null : { cellIndex: boardDrag.cellIndex, dir: null };
      return;
    }

    const tp = engine.currentLevel().types[boardDrag.cellIndex];
    const isTurn = tp === '^' || tp === '>' || tp === 'v' || tp === '<';
    /** @type {Dir} */
    const dir = isTurn
      ? /** @type {Dir} */ (tp)
      : (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '>' : '<') : (dy > 0 ? 'v' : '^'));
    boardDrag.moved = true;
    boardDrag.dir = dir;
    renderer.dragVisual = { cellIndex: boardDrag.cellIndex, dir };
  });

  platform.onPointerUp(p => {
    if (activePointerId !== null && p && typeof p.id === 'number' && p.id !== activePointerId) return;
    activePointerId = null;
    const now = Date.now();
    if (activeBtnPress) {
      const btn = activeBtnPress;
      activeBtnPress = null;
      renderer.pressedHit = null;
      if (btn.inside) {
        dispatchAction(btn.id, btn.payload);
      }
      return;
    }
    if (galleryDrag) {
      const gd = galleryDrag;
      galleryDrag = null;
      renderer.pressedHit = null;
      if (gd.moved) {
        renderer.galleryScroll.endDrag(now);
      } else {
        renderer.galleryScroll.dragging = false;
        if (!gd.wasFlinging && gd.hit) {
          dispatchAction(gd.hit.id, gd.hit.payload);
        }
      }
      return;
    }
    if (skinsDrag) {
      const sd = skinsDrag;
      skinsDrag = null;
      renderer.pressedHit = null;
      if (sd.moved) {
        renderer.skinsScroll.endDrag(now);
      } else {
        renderer.skinsScroll.dragging = false;
        if (!sd.wasFlinging && sd.hit) {
          dispatchAction(sd.hit.id, sd.hit.payload);
        }
      }
      return;
    }
    if (collageDrag) {
      const cd = collageDrag;
      collageDrag = null;
      if (cd.axis === 'x') {
        const prevPage = renderer.collagePager.pageIndex;
        const nextPage = renderer.collagePager.endDrag(renderer.collageListRect.w + 12, now);
        renderer.collagePageIndex = nextPage;
        if (nextPage !== prevPage) {
          renderer.collageScroll.animateTo(0, 14);
          sound.playTap();
        }
      } else if (cd.axis === 'y') {
        renderer.collageScroll.endDrag(now);
      }
      return;
    }
    if (rankDrag) {
      const rd = rankDrag;
      rankDrag = null;
      if (rd.isFriends) {
        renderer.friendsScroll.endDrag(now);
      } else {
        renderer.rankScroll.endDrag(now);
      }
      return;
    }
    if (!boardDrag) return;
    const d = boardDrag;
    boardDrag = null;
    renderer.dragVisual = null;
    if (d.moved && p) {
      const end = renderer.screenToLogical(p.x, p.y);
      if (Math.max(Math.abs(end.x - d.x0), Math.abs(end.y - d.y0)) < SWIPE_THRESHOLD_PX) return;
    }
    if (d.dir) {
      engine.pushCell(d.cellIndex, d.dir);
    } else if (!d.moved) {
      engine.tapCell(d.cellIndex);
    }
  });

  if (platform.onWheel) {
    platform.onWheel(deltaY => {
      if (renderer.overlay === 'leaderboard') {
        if (renderer.rankTab === 'friends') {
          renderer.friendsScroll.addWheel(deltaY * 0.85);
        } else {
          renderer.rankScroll.addWheel(deltaY * 0.85);
        }
      } else if (renderer.overlay === 'collage') {
        const canScrollY = renderer.collageScroll.maxScroll > 0;
        const atTop = renderer.collageScroll.offset <= 0.5;
        const atBot = renderer.collageScroll.offset >= renderer.collageScroll.maxScroll - 0.5;
        if (canScrollY && ((deltaY > 0 && !atBot) || (deltaY < 0 && !atTop))) {
          renderer.collageScroll.addWheel(deltaY * 0.85);
        } else if (renderer.collagePager.pageCount > 1 && Math.abs(deltaY) >= 12) {
          const now = Date.now();
          if (now - lastCollageWheelFlipMs >= 240) {
            const dir = deltaY > 0 ? 1 : -1;
            const next = Math.max(0, Math.min(renderer.collagePager.pageCount - 1, renderer.collagePager.pageIndex + dir));
            if (next !== renderer.collagePager.pageIndex) {
              lastCollageWheelFlipMs = now;
              renderer.openCollage(next, true);
              sound.playTap();
            }
          }
        }
      } else if (renderer.overlay === 'skins') {
        renderer.skinsScroll.addWheel(deltaY * 0.85);
      } else if (renderer.screen === 'select' && renderer.overlay === 'none') {
        renderer.galleryNeedsAutoScroll = false;
        renderer.galleryScroll.addWheel(deltaY * 0.85);
      }
    });
  }

  platform.onResize(vp => renderer.resize(vp));
  platform.onLifecycle(state => {
    onHiddenChange?.(state === 'hide');
    sound.onLifecycle(state);
    if (state === 'hide') {
      const now = Date.now();
      activePointerId = null;
      activeBtnPress = null;
      renderer.pressedHit = null;
      if (galleryDrag) { galleryDrag = null; renderer.galleryScroll.endDrag(now); }
      if (skinsDrag) { skinsDrag = null; renderer.skinsScroll.endDrag(now); }
      if (collageDrag) {
        const axis = collageDrag.axis;
        collageDrag = null;
        if (axis === 'x') renderer.collagePager.endDrag(renderer.collageListRect.w + 12, now);
        else if (axis === 'y') renderer.collageScroll.endDrag(now);
      }
      if (rankDrag) {
        const isF = rankDrag.isFriends;
        rankDrag = null;
        (isF ? renderer.friendsScroll : renderer.rankScroll).endDrag(now);
      }
      boardDrag = null;
      renderer.dragVisual = null;
    } else if (state === 'show') {
      void cloudSync.refreshProfile();
    }
  });

  // Hot-start from a friend's share card while the game was in background
  if (platform.onLaunchParams) {
    platform.onLaunchParams(({ levelId, dailyDateKey }) => {
      if (engine.busy) return;
      const validDaily = typeof dailyDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dailyDateKey)
        ? dailyDateKey
        : null;
      if (validDaily) {
        activePointerId = null;
        boardDrag = null;
        renderer.dragVisual = null;
        renderer.overlay = 'none';
        renderer.screen = 'play';
        engine.startDailyChallenge(validDaily);
        renderer.showToast('好友邀请你挑战今日「每日一画」', getNowMs());
        return;
      }
      if (levelId !== null && levelId >= 1 && levelId <= totalLevels) {
        if (engine.isLevelUnlocked(levelId)) {
          activePointerId = null;
          boardDrag = null;
          renderer.dragVisual = null;
          renderer.overlay = 'none';
          renderer.screen = 'play';
          engine.loadLevelById(levelId, false);
          renderer.showToast(`好友邀请你挑战第 ${levelId} 关`, getNowMs());
        } else {
          const needId = Math.max(1, engine.save.data.highestUnlockedLevel);
          renderer.showToast(`推倒第 ${needId} 关后即可挑战好友分享的第 ${levelId} 关`, getNowMs());
        }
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
