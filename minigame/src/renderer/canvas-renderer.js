// @ts-check
import { ART_PALETTE, CELL_GAP_PX, DV, MAX_CELL_PX, MIN_CELL_PX, getSkinById } from '../core/constants.js';
import { buildLeaderboard } from '../core/leaderboard.js';
import { getBeijingDateKey } from '../core/save.js';
import { DominoCache } from './domino-cache.js';
import { MiniArtCache } from './mini-art-cache.js';
import { victoryTier } from './victory.js';
import { ParticlePool } from './particle-pool.js';
import { PagerPhysics, ScrollPhysics } from './scroll-physics.js';
import { UIAtlas } from './ui-atlas.js';
import { UI_COLORS, UI_RGB, rgba } from './ui-tokens.js';
import { drawComplianceFooter } from './ui-widgets.js';
import { TABLE_BOT_OVER, TABLE_SIDE_OVER, TABLE_TOP_OVER, drawSkinAmbientBackdrop, ensureTableCache } from './board-decor.js';
import { drawLiveMascot, getMascotAnchor, onMascotAppear, onMascotCascadeStep, onMascotFail, onMascotHint, onMascotPushStart, onMascotUndo, onMascotWin, triggerMascotPet } from './mascot-controller.js';
import { drawFallingAnims, drawGuideHand, drawStandingDominoes, drawSwipePreview, drawFramedMasterpiece, drawTableWinBackdrop, drawWinRippleTiles, rebuildSettledCache, stampSettledTile } from './board-renderer.js';
import { SPLASH_DURATION_MS, drawSplashScreen } from './screens/splash-screen.js';
import { drawLevelSelectScreen, getCurrentProgressLevelId, getProgressTargetScrollY, isGalleryProgressVisible, scrollGallery, scrollGalleryToProgress } from './screens/gallery-screen.js';
import { drawBottomToolbar, drawComboBanner, drawFailPanel, drawToast, drawTopHud, drawWinPanel } from './screens/play-hud.js';
import { computeLeaderboardLayout, drawLeaderboardOverlay, hasWeChatFriendsRank, openLeaderboard, postOpenDataShowRank, scrollLeaderboard, syncOpenDataCanvasSize } from './overlays/leaderboard-overlay.js';
import { drawSkinsOverlay } from './overlays/skins-overlay.js';
import { drawCollageOverlay, getCollageSets, openCollage, renderCollageExportCanvas } from './overlays/collage-overlay.js';
import { drawInfoOverlay } from './overlays/info-overlay.js';

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/domain.d.ts').LeaderboardTab} LeaderboardTab */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').ViewportMetrics} ViewportMetrics */
/** @typedef {import('../../../types/platform.d.ts').CanvasLike} CanvasLike */
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */
/** @typedef {import('../services/cloud-sync.js').CloudSyncService} CloudSyncService */

/**
 * @typedef {{ id: string; x: number; y: number; w: number; h: number; payload?: any; disabled?: boolean }} HitBox
 * @typedef {{ cellIndex: number; dir: Dir; startMs: number; color: string; tp: any }} FallAnim
 * @typedef {{ cellIndex: number; startMs: number; delayMs: number }} UndoAnim
 */

export class CanvasRenderer {
  /**
   * @param {IPlatformAdapter} platform
   * @param {GameEngine} engine
   * @param {UIAtlas} atlas
   * @param {CloudSyncService | null} [cloudSync=null]
   */
  constructor(platform, engine, atlas, cloudSync = null) {
    this.platform = platform;
    this.engine = engine;
    this.atlas = atlas;
    /** @type {CloudSyncService | null} */
    this.cloudSync = cloudSync;
    this.canvas = platform.createMainCanvas();
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to acquire 2D rendering context');
    /** @type {CanvasRenderingContext2D} */
    this.ctx = ctx;

    this.dominoCache = new DominoCache(platform);
    this.miniArtCache = new MiniArtCache(platform);
    this.particles = new ParticlePool(384);
    /** @type {{ progress: { key: string; cloudRef: any; value: ReturnType<typeof buildLeaderboard> } | null; chain: { key: string; cloudRef: any; value: ReturnType<typeof buildLeaderboard> } | null }} */
    this._lbCache = { progress: null, chain: null };
    /** @type {{ key: string; clearedRef: any; levelsRef: any; value: ReturnType<typeof getCollageSets> } | null} */
    this._collageCache = null;

    /** @type {ViewportMetrics} */
    this.vp = platform.getViewportMetrics();
    this.logicalW = 360;
    this.logicalH = 640;
    this.offsetX = 0;
    this.scale = 1;

    this.board = {
      frameX: 6,
      frameY: 106,
      frameW: 348,
      frameH: 360,
      gridX: 20,
      gridY: 132,
      cellSize: 32,
      gap: CELL_GAP_PX
    };

    /** @type {CanvasLike | null} */
    this.tableCache = null;
    this.tableCacheKey = '';
    /** @type {CanvasLike | null} */
    this.settledCache = null;
    /** @type {CanvasRenderingContext2D | null} */
    this.settledCtx = null;
    /** @type {CanvasLike | null} */
    this.fusedCache = null;
    this.fusedCacheKey = '';

    /** @type {Uint8Array} */
    this.visualDown = new Uint8Array(0);
    /** @type {FallAnim[]} */
    this.fallAnims = [];
    /** @type {UndoAnim[]} */
    this.undoAnims = [];
    /** @type {{ cellIndex: number; startMs: number } | null} */
    this.wiggleAnim = null;
    /** @type {Map<number, number>} */
    this.bridgeFlashes = new Map();
    this.boardIntroStartMs = -9999;
    this.winWaveStartMs = 0;
    this.winFusionComplete = false;
    this.shakeEndMs = 0;

    this.comboCount = 0;
    this.comboLabel = '';
    this.comboTier = 0;
    this.comboHideAtMs = 0;
    this.comboBumpMs = 0;
    this.visualFallenCount = 0;
    this.progressAnimCount = 0;
    this.progressPulseMs = -9999;
    this.preCascadeBestChain = 0;
    this.toastMsg = '';
    this.toastHideAtMs = 0;
    this.undoGuideUntilMs = 0;
    this.lastRenderMs = 0;
    this.practiceCell = -1;
    /** @type {{ id: string; payload?: any } | null} */
    this.pressedHit = null;
    this.overlayOpenMs = -9999;
    /** @type {'none' | 'leaderboard' | 'skins' | 'collage' | 'info'} */
    this._prevOverlay = 'none';
    this.endPanelOpenMs = -9999;
    /** @type {'playing' | 'won' | 'failed'} */
    this._prevEnded = 'playing';

    /** @type {{ cellIndex: number; dir: Dir | null } | null} */
    this.dragVisual = null;

    // Top-level screen flow: 'splash' (Health Game Advice ~1.85s) -> 'select' (Home Level Select) <-> 'play'
    /** @type {'splash' | 'select' | 'play'} */
    this.screen = 'splash';
    this.splashStartMs = -1;

    /** @type {'none' | 'leaderboard' | 'skins' | 'collage' | 'info'} */
    this.overlay = 'none';

    /** @type {LeaderboardTab} */
    this.rankTab = 'progress';
    this.rankScroll = new ScrollPhysics();
    this.friendsScroll = new ScrollPhysics();
    this.friendsScroll.setBounds(1e6);
    this.friendsScroll.jumpTo(5e5);
    this.rankScrollY = 0;
    this.rankMaxScrollY = 0;
    this.rankListRect = { x: 26, y: 174, w: 308, h: 240 };

    // Vertical-scroll level gallery state (auto-centers on current progress, 20-level milestone ribbons)
    this.galleryScroll = new ScrollPhysics();
    this.galleryScrollY = 0;
    this.galleryMaxScrollY = 0;
    this.galleryListRect = { x: 20, y: 180, w: 320, h: 360 };
    this.galleryRowPitch = 78;
    this.galleryPadTop = 6;
    this.galleryRibbonH = 22;
    this.galleryNeedsAutoScroll = true;

    /** Selected collage milestone poster page index (0 = Lv.1~20, 1 = Lv.21~40, ...). */
    this.collagePageIndex = 0;
    this.collagePager = new PagerPhysics();
    this.collageScroll = new ScrollPhysics();
    this.collageListRect = { x: 30, y: 170, w: 300, h: 350 };

    /** Skins modal vertical momentum scroll & live audition animation state. */
    this.skinsScroll = new ScrollPhysics();
    this.skinsListRect = { x: 29, y: 136, w: 302, h: 380 };
    /** @type {{ skinId: string; startMs: number; untilMs: number }} */
    this.skinPreviewAnim = { skinId: '', startMs: -9999, untilMs: -9999 };

    /** P1-5: On-demand 3-domino rule legend popover when bottom legend is collapsed (Lv.6+). */
    this.legendTipOpen = false;

    /** Dynamic interactive skin mascot state (4-frame cel loops + 2nd-order spring physics + particles). */
    this.mascot = {
      /** @type {'idle' | 'watch' | 'combo' | 'pet'} */
      pose: 'idle',
      poseUntilMs: 0,
      poseEnteredMs: 0,
      springStartMs: -9999,
      springStrength: 0,
      lookTargetX: 0,
      lookCurrentX: 0,
      petCount: 0,
      petStreak: 0,
      lastPetMs: -9999,
      lastComboChimeMs: -9999,
      scaleOffY: 0,
      scaleVelY: 0,
      hopY: 0,
      hopVelY: 0,
      skewX: 0,
      skewVelX: 0,
      rotOff: 0,
      rotVel: 0,
      /** @type {string | null} */
      prevSp: null,
      /** @type {string | null} */
      currSp: null,
      fadeT: 1,
      fadeDur: 0.08,
      lastFrameIdx: 0,
      lastSkinId: '',
      /** @type {{ x: number; y: number; vx: number; vy: number; kind: 'heart' | 'star' | 'note' | 'drop' | 'leaf'; age: number; life: number; size: number; color: string; rot: number }[]} */
      fx: []
    };

    /** @type {HitBox[]} */
    this.hitBoxes = [];
    /** Logical rect of the drawn "意见反馈" button while the settings overlay is open (native button anchor). */
    /** @type {{ x: number; y: number; w: number; h: number } | null} */
    this.feedbackRect = null;
    /** Logical rect of the drawn "授权头像" button while the settings overlay is open (native UserInfoButton anchor). */
    /** @type {{ x: number; y: number; w: number; h: number } | null} */
    this.userInfoRect = null;

    this.resize(this.vp);
    this.syncLevelVisuals();
  }

  /** @returns {string} */
  getTodayDateKey() {
    if (this.cloudSync) return this.cloudSync.getTodayDateKey();
    return getBeijingDateKey();
  }

  /**
   * Memoized per-tab leaderboard projection to avoid per-frame re-sorting at 60 FPS.
   * @param {'progress' | 'chain'} tab
   */
  getCachedLeaderboard(tab) {
    const keyTab = tab === 'chain' ? 'chain' : 'progress';
    const save = this.engine.save;
    const cloudData = this.cloudSync ? this.cloudSync.getLeaderboardData(keyTab) : null;
    const cloudFetchedAt = cloudData ? cloudData.fetchedAt : -1;
    const nick = (save.data.profile && save.data.profile.nickname) || '';
    const ava = (save.data.profile && save.data.profile.avatarUrl) || '';
    const key = `${keyTab}_${save.data.updatedAt}_${save.countCleared()}_${save.countGoldFrames()}_${save.data.globalBestChain}_${cloudFetchedAt}_${nick}_${ava}`;
    const hit = this._lbCache[keyTab];
    if (hit && hit.key === key && hit.cloudRef === cloudData) return hit.value;
    const value = buildLeaderboard(save, keyTab, cloudData);
    this._lbCache[keyTab] = { key, cloudRef: cloudData, value };
    return value;
  }

  /** Memoized 20-level milestone collage set partitioning for 60-FPS gallery & collage renders. */
  getCachedCollageSets() {
    const save = this.engine.save;
    const levels = this.engine.levels;
    const key = `${save.data.updatedAt}_${save.countCleared()}_${save.countGoldFrames()}_${levels.length}`;
    const hit = this._collageCache;
    if (hit && hit.key === key && hit.clearedRef === save.data.clearedLevels && hit.levelsRef === levels) {
      return hit.value;
    }
    const value = getCollageSets(this);
    this._collageCache = { key, clearedRef: save.data.clearedLevels, levelsRef: levels, value };
    return value;
  }

  /** @returns {boolean} */
  hasWeChatFriendsRank() {
    return hasWeChatFriendsRank(this);
  }

  computeLeaderboardLayout() {
    return computeLeaderboardLayout(this);
  }

  /**
   * @param {{ w: number; h: number }} rect
   * @returns {{ resized: boolean; dpr: number }}
   */
  syncOpenDataCanvasSize(rect) {
    return syncOpenDataCanvasSize(this, rect);
  }

  postOpenDataShowRank() {
    postOpenDataShowRank(this);
  }

  /** @param {LeaderboardTab} [tab] */
  openLeaderboard(tab) {
    openLeaderboard(this, tab);
  }

  /** @param {number} deltaY */
  scrollLeaderboard(deltaY) {
    scrollLeaderboard(this, deltaY);
  }

  /** @returns {number} */
  getCurrentProgressLevelId() {
    return getCurrentProgressLevelId(this);
  }

  /** @returns {number} */
  getProgressTargetScrollY() {
    return getProgressTargetScrollY(this);
  }

  /** @param {boolean} [animated=false] */
  scrollGalleryToProgress(animated = false) {
    scrollGalleryToProgress(this, animated);
  }

  /** @param {number} deltaY */
  scrollGallery(deltaY) {
    scrollGallery(this, deltaY);
  }

  /** @returns {boolean} */
  isGalleryProgressVisible() {
    return isGalleryProgressVisible(this);
  }

  getCollageSets() {
    return this.getCachedCollageSets();
  }

  /**
   * @param {number} [pageIndex]
   * @param {boolean} [animated=false]
   */
  openCollage(pageIndex, animated = false) {
    openCollage(this, pageIndex, animated);
  }

  /**
   * Advance active momentum scroll / album pager physics once per frame.
   * @param {number} dtSec
   */
  stepScrollPhysics(dtSec) {
    if (this.overlay === 'leaderboard') {
      if (this.rankTab === 'friends') {
        const res = this.friendsScroll.step(dtSec);
        if (Math.abs(res.delta) > 0.08 && this.platform.postOpenDataMessage) {
          this.platform.postOpenDataMessage({ type: 'SCROLL', deltaY: res.delta });
        }
      } else {
        this.rankScroll.step(dtSec);
        this.rankScrollY = this.rankScroll.offset;
      }
    } else if (this.overlay === 'collage') {
      this.collagePager.step(dtSec);
      this.collagePageIndex = this.collagePager.pageIndex;
      this.collageScroll.step(dtSec);
    } else if (this.overlay === 'skins') {
      this.skinsScroll.step(dtSec);
    } else if (this.screen === 'select') {
      this.galleryScroll.step(dtSec);
      this.galleryScrollY = this.galleryScroll.offset;
    }
  }

  /** @returns {SkinDef} */
  getSkin() {
    return getSkinById(this.engine.save.getActiveSkinId());
  }

  /**
   * Recompute viewport scaling & board cellSize (E10 compliant: >= 24px on 360px 12x12).
   * @param {ViewportMetrics} vp
   */
  resize(vp) {
    const prevDpr = this.vp ? this.vp.dpr : 0;
    const prevScale = this.scale;
    this.vp = vp;
    const physW = Math.max(1, Math.round(vp.width * vp.dpr));
    const physH = Math.max(1, Math.round(vp.height * vp.dpr));
    this.canvas.width = physW;
    this.canvas.height = physH;
    this.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in this.ctx) {
      try {
        this.ctx.imageSmoothingQuality = 'high';
      } catch {
        // ignore read-only property
      }
    }

    if (vp.width / vp.height > 0.72) {
      this.logicalH = 680;
      this.logicalW = 382;
      this.scale = Math.min(vp.width / this.logicalW, vp.height / this.logicalH);
      this.offsetX = Math.floor((vp.width - this.logicalW * this.scale) / 2);
    } else {
      this.logicalW = 360;
      this.scale = vp.width / this.logicalW;
      this.logicalH = Math.max(600, Math.round(vp.height / this.scale));
      this.offsetX = 0;
    }
    if (prevDpr !== vp.dpr || Math.abs(prevScale - this.scale) > 1e-4) {
      this.miniArtCache.clear();
    }
    this.recomputeBoardMetrics();
  }

  /**
   * @param {number} sx
   * @param {number} sy
   * @returns {{ x: number; y: number }}
   */
  screenToLogical(sx, sy) {
    return {
      x: (sx - this.offsetX) / this.scale,
      y: sy / this.scale
    };
  }

  /** Compute exact board frame & cell grid metrics (preserving scalloped awning + mascot room & E10 >= 24px). */
  recomputeBoardMetrics() {
    const snap = this.engine.getSnapshot();
    const { W, H } = snap.level;
    const safeTopLogical = Math.max(8, Math.round(this.vp.safeTop / this.scale));
    const safeBotLogical = Math.max(8, Math.round(this.vp.safeBottom / this.scale));
    const capsuleBotLogical = this.vp.capsuleRect
      ? Math.ceil(this.vp.capsuleRect.bottom / this.scale)
      : safeTopLogical + 36;

    // Row 1 (left-only back + level sign aligned with capsule) + Row 2 (utility buttons + push tokens)
    const headerBottom = Math.max(safeTopLogical + 80, capsuleBotLogical + 40);
    const isThemedMascot = this.getSkin().id !== 'warm_wood';
    // Generous vertical headroom above board so dynamic 1:1 mascots & humble wood awning clear Row 2 HUD cleanly
    const mascotGap = isThemedMascot ? (this.logicalH >= 700 ? 66 : 36) : (this.logicalH >= 700 ? 60 : 44);
    // P1-5: Past novice Lv.1-5, the 3-domino legend folds into a '?' popover, reclaiming ~28px for a roomier board
    const compactLegend = snap.level.def.levelId > 5;
    const baseBottomReserve = compactLegend
      ? (this.logicalH < 700 ? 108 : 124)
      : (this.logicalH < 700 ? 136 : 152);
    const bottomReserve = baseBottomReserve + safeBotLogical;

    const maxDim = Math.max(W, H);
    const gap = maxDim >= 15 ? 1.5 : (maxDim >= 11 ? 2 : CELL_GAP_PX);
    const frameMarginX = 6;
    const sideInset = maxDim >= 14 ? 10 : 13; // 360 - 32 = 328 >= 16*19 + 15*1.5 = 326.5
    const awningPadTop = 28;
    const padBot = 14;
    const availW = this.logicalW - (frameMarginX + sideInset) * 2;
    const maxFrameH = Math.max(252, this.logicalH - headerBottom - mascotGap - bottomReserve + 10);
    const availH = Math.max(200, maxFrameH - awningPadTop - padBot);

    const csW = Math.floor(((availW - (W - 1) * gap) / W) * 2) / 2;
    const csH = Math.floor(((availH - (H - 1) * gap) / H) * 2) / 2;
    const cellSize = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, Math.min(csW, csH)));

    const gridW = W * cellSize + (W - 1) * gap;
    const gridH = H * cellSize + (H - 1) * gap;
    const frameW = Math.max(gridW + sideInset * 2, this.logicalW - frameMarginX * 2);
    const frameH = Math.min(maxFrameH, Math.max(gridH + awningPadTop + padBot, Math.min(frameW + 18, maxFrameH)));

    const frameX = Math.round((this.logicalW - frameW) / 2);
    const frameY = Math.round(headerBottom + mascotGap);
    const gridX = Math.round(frameX + (frameW - gridW) / 2);
    const gridY = Math.round(frameY + awningPadTop + (frameH - awningPadTop - padBot - gridH) / 2);

    this.board = {
      frameX,
      frameY,
      frameW,
      frameH,
      gridX,
      gridY,
      cellSize,
      gap
    };
    this.tableCacheKey = '';
    this.rebuildSettledCache();
  }

  /**
   * @param {number} lx
   * @param {number} ly
   * @returns {number}
   */
  hitTestCell(lx, ly) {
    const { W, H } = this.engine.currentLevel();
    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;
    const rx = lx - gridX + gap * 0.5;
    const ry = ly - gridY + gap * 0.5;
    if (rx < 0 || ry < 0) return -1;
    const x = Math.floor(rx / step);
    const y = Math.floor(ry / step);
    if (x < 0 || x >= W || y < 0 || y >= H) return -1;
    return y * W + x;
  }

  /**
   * Smart standing-domino hit-test for compact 14x14-16x16 phone grids:
   * prefers an exact hit on a standing domino, and falls back to snapping onto the nearest
   * standing domino within a tight edge margin (`<= 0.45 * step`) when touching gaps/corners.
   * @param {number} lx
   * @param {number} ly
   * @returns {number}
   */
  hitTestStandingCell(lx, ly) {
    const level = this.engine.currentLevel();
    const { W, H, present, types } = level;
    const fallen = this.engine.fallen;
    const direct = this.hitTestCell(lx, ly);
    if (direct >= 0 && present[direct] && fallen[direct] !== 1) {
      return direct;
    }

    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;
    const maxMargin = Math.max(5, Math.min(11, step * 0.45));
    const maxDist2 = maxMargin * maxMargin;
    const approxX = Math.floor((lx - gridX) / step);
    const approxY = Math.floor((ly - gridY) / step);
    const minX = Math.max(0, approxX - 1);
    const maxX = Math.min(W - 1, approxX + 1);
    const minY = Math.max(0, approxY - 1);
    const maxY = Math.min(H - 1, approxY + 1);

    let bestIdx = -1;
    let bestD2 = maxDist2 + 1;
    for (let y = minY; y <= maxY; y++) {
      const by = gridY + y * step;
      const dy = ly < by ? (by - ly) : (ly > by + cellSize ? (ly - (by + cellSize)) : 0);
      for (let x = minX; x <= maxX; x++) {
        const idx = y * W + x;
        if (!present[idx] || fallen[idx] === 1 || types[idx] === '=') continue;
        const bx = gridX + x * step;
        const dx = lx < bx ? (bx - lx) : (lx > bx + cellSize ? (lx - (bx + cellSize)) : 0);
        const d2 = dx * dx + dy * dy;
        if (d2 <= maxDist2 && d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }
    return bestIdx;
  }

  /**
   * @param {string} id
   * @param {any} [payload]
   * @returns {boolean}
   */
  isHitPressed(id, payload) {
    if (!this.pressedHit || this.pressedHit.id !== id) return false;
    return payload === undefined ? true : this.pressedHit.payload === payload;
  }

  /**
   * Smooth elastic BackOut pop-in state for modal overlays.
   * @param {number} nowMs
   * @returns {{ scale: number; alpha: number }}
   */
  getModalPopState(nowMs) {
    if (this.overlayOpenMs < 0 || nowMs <= 0) return { scale: 1, alpha: 1 };
    const el = nowMs - this.overlayOpenMs;
    if (el < 0 || el >= 195) return { scale: 1, alpha: 1 };
    const t = el / 195;
    const u = t - 1;
    const ease = 1 + 2.45 * u * u * u + 1.45 * u * u;
    return {
      scale: 0.92 + 0.08 * ease,
      alpha: Math.min(1, 0.22 + 0.78 * (1 - Math.pow(1 - t, 2)))
    };
  }

  /**
   * Smooth slide-up pop-in state for inline win / fail panels.
   * @param {number} nowMs
   * @returns {{ offsetY: number; alpha: number }}
   */
  getEndPanelPopState(nowMs) {
    if (this.endPanelOpenMs < 0 || nowMs <= 0) return { offsetY: 0, alpha: 1 };
    const el = nowMs - this.endPanelOpenMs;
    if (el < 0 || el >= 190) return { offsetY: 0, alpha: 1 };
    const t = el / 190;
    const u = t - 1;
    const ease = 1 + 2.2 * u * u * u + 1.2 * u * u;
    return {
      offsetY: (1 - ease) * 14,
      alpha: Math.min(1, 0.22 + 0.78 * (1 - Math.pow(1 - t, 2)))
    };
  }

  /**
   * Highlight the bottom Undo button briefly when hint detects a dead-end state.
   * @param {number} nowMs
   */
  triggerUndoGuide(nowMs) {
    this.undoGuideUntilMs = nowMs + 2400;
  }

  /**
   * @param {number} lx
   * @param {number} ly
   * @returns {HitBox | null}
   */
  hitTestUI(lx, ly) {
    for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
      const b = this.hitBoxes[i];
      if (!b.disabled && lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  /**
   * Seamless win fusion + storybook contour framing is active for all pure 1x1 pixel levels.
   * @param {CompiledLevel | null | undefined} level
   * @returns {boolean}
   */
  isHdMode(level) {
    return Boolean(level);
  }

  /**
   * Trigger a playful visual ripple & mini-mascot bounce on a skin card while its sound preview plays.
   * @param {string} skinId
   * @param {number} nowMs
   */
  triggerSkinPreview(skinId, nowMs) {
    const base = nowMs > 0 ? nowMs : this.lastRenderMs;
    this.skinPreviewAnim = { skinId, startMs: base, untilMs: base + 650 };
  }

  /**
   * @param {number} [nowMs=-1]
   */
  syncLevelVisuals(nowMs = -1) {
    const snap = this.engine.getSnapshot();
    this.visualDown = new Uint8Array(snap.fallen);
    const liveFallen = Math.max(0, snap.level.total - snap.remainingStanding);
    this.visualFallenCount = liveFallen;
    this.progressAnimCount = liveFallen;
    this.progressPulseMs = -9999;
    this.preCascadeBestChain = snap.bestChainInLevel;
    this.fallAnims = [];
    this.undoAnims = [];
    this.wiggleAnim = null;
    this.bridgeFlashes.clear();
    const introBase = nowMs >= 0 ? nowMs : this.lastRenderMs;
    this.boardIntroStartMs = (liveFallen === 0 && introBase > 0) ? introBase : -9999;
    this.winWaveStartMs = 0;
    this.winFusionComplete = snap.ended === 'won' && this.isHdMode(snap.level);
    this.fusedCacheKey = '';
    this.comboCount = 0;
    this.comboLabel = '';
    this.comboTier = 0;
    this.comboHideAtMs = 0;
    this.undoGuideUntilMs = 0;
    this.legendTipOpen = false;
    this.dragVisual = null;
    this.particles.clear();
    this.mascot.pose = 'idle';
    this.mascot.poseUntilMs = 0;
    this.mascot.lookTargetX = 0;
    this.mascot.fx = [];
    this.recomputeBoardMetrics();
  }

  rebuildSettledCache() {
    rebuildSettledCache(this);
  }

  /** @param {number} cellIndex */
  stampSettledTile(cellIndex) {
    stampSettledTile(this, cellIndex);
  }

  /**
   * Visually crack a Heavy ('2') domino upon its 1st hit (switches sprite from '2' to '2c', shakes & bursts stone chips).
   * @param {number} cellIndex
   * @param {number} nowMs
   */
  triggerCrack(cellIndex, nowMs) {
    this.boardIntroStartMs = -9999;
    this.undoGuideUntilMs = 0;
    this.visualDown[cellIndex] = 2;
    this.wiggleAnim = { cellIndex, startMs: nowMs };
    const { W } = this.engine.currentLevel();
    const { gridX, gridY, cellSize, gap } = this.board;
    const tileCx = gridX + (cellIndex % W) * (cellSize + gap) + cellSize / 2;
    const tileCy = gridY + Math.floor(cellIndex / W) * (cellSize + gap) + cellSize / 2;
    this.particles.spawnHeavyCrack(tileCx, tileCy);
  }

  /**
   * Visually illuminate a Bridge ('=') tile as a domino wave crosses over it without stopping.
   * @param {number} cellIndex
   * @param {Dir} dir
   * @param {number} nowMs
   */
  triggerBridgePass(cellIndex, dir, nowMs) {
    this.bridgeFlashes.set(cellIndex, nowMs);
    const { W } = this.engine.currentLevel();
    const { gridX, gridY, cellSize, gap } = this.board;
    const [dy, dx] = DV[dir];
    const tileCx = gridX + (cellIndex % W) * (cellSize + gap) + cellSize / 2;
    const tileCy = gridY + Math.floor(cellIndex / W) * (cellSize + gap) + cellSize / 2;
    this.particles.spawnBridgeShimmer(tileCx, tileCy, dx, dy);
  }

  /**
   * @param {number} cellIndex
   * @param {Dir} dir
   * @param {number} comboN
   * @param {number} nowMs
   */
  triggerFall(cellIndex, dir, comboN, nowMs) {
    this.boardIntroStartMs = -9999;
    this.undoGuideUntilMs = 0;
    const level = this.engine.currentLevel();
    if (this.visualDown[cellIndex] !== 1) {
      this.visualDown[cellIndex] = 1;
      this.visualFallenCount = Math.min(level.total, this.visualFallenCount + 1);
      this.progressPulseMs = nowMs;
    }
    const col = level.colors[cellIndex] || 'O';
    const tp = level.types[cellIndex];
    this.fallAnims.push({ cellIndex, dir, startMs: nowMs, color: col, tp });

    const { W } = level;
    const { gridX, gridY, cellSize, gap } = this.board;
    const [dy, dx] = DV[dir];
    const tileCx = gridX + (cellIndex % W) * (cellSize + gap) + cellSize / 2;
    const tileCy = gridY + Math.floor(cellIndex / W) * (cellSize + gap) + cellSize / 2;
    const cx = tileCx + dx * cellSize * 0.45;
    const cy = tileCy + dy * cellSize * 0.45;
    const skinColors = this.getSkin().particleColors;
    if (tp === '+') {
      this.particles.spawnSplitBurst(tileCx, tileCy, skinColors);
    } else if (tp === '^' || tp === '>' || tp === 'v' || tp === '<') {
      this.particles.spawnTurnSpark(tileCx, tileCy, dx, dy);
    } else if (tp === '2') {
      this.particles.spawnHeavyCrack(tileCx, tileCy);
      this.particles.spawnDust(cx, cy, dx, dy, skinColors);
    } else {
      this.particles.spawnDust(cx, cy, dx, dy, skinColors);
    }

    this.comboCount = comboN;
    this.comboLabel = `×${comboN}`;
    this.comboTier = comboN >= 130 ? 3 : (comboN >= 80 ? 2 : (comboN >= 40 ? 1 : 0));
    this.comboBumpMs = nowMs;
    this.comboHideAtMs = nowMs + 99999;
  }

  /**
   * @param {number} chainSize
   * @param {number} nowMs
   */
  onCascadeFinishedVisual(chainSize, nowMs) {
    const snap = this.engine.getSnapshot();
    this.visualFallenCount = Math.max(0, snap.level.total - snap.remainingStanding);
    this.preCascadeBestChain = Math.max(this.preCascadeBestChain, snap.bestChainInLevel, chainSize);
    if (chainSize >= 12) {
      const praise = chainSize >= 130
        ? '绝美大连锁！'
        : (chainSize >= 80
          ? '超强连锁！'
          : (chainSize >= 40 ? '超级连锁！' : (chainSize >= 25 ? '太爽了！' : '漂亮！')));
      this.comboTier = chainSize >= 130 ? 3 : (chainSize >= 80 ? 2 : (chainSize >= 40 ? 1 : 0));
      this.comboLabel = `×${chainSize} ${praise}`;
      this.comboBumpMs = nowMs;
      this.comboHideAtMs = nowMs + (chainSize >= 80 ? 1600 : 1350);
      this.shakeEndMs = nowMs + (chainSize >= 80 ? 250 : 210);
    } else {
      this.comboHideAtMs = nowMs + 550;
    }
  }

  /** @param {number} nowMs */
  triggerWinCelebration(nowMs) {
    this.winWaveStartMs = nowMs + 120;
    this.winFusionComplete = false;
    this.particles.spawnConfetti(
      this.board.frameX,
      this.board.frameY + this.board.frameH,
      this.board.frameW, this.board.frameH,
      Object.values(ART_PALETTE), victoryTier(this.engine)
    );
  }

  /**
   * @param {number[]} restoredCells
   * @param {number} nowMs
   */
  triggerUndoVisual(restoredCells, nowMs) {
    this.undoGuideUntilMs = 0;
    this.bridgeFlashes.clear();
    const level = this.engine.currentLevel();
    for (const i of restoredCells) {
      this.visualDown[i] = this.engine.fallen[i] || 0;
      this.undoAnims.push({ cellIndex: i, startMs: nowMs, delayMs: Math.random() * 110 });
    }
    let cnt = 0;
    for (let i = 0; i < level.present.length; i++) {
      if (level.present[i] && level.types[i] !== '=' && this.visualDown[i] === 1) cnt++;
    }
    this.visualFallenCount = cnt;
    this.preCascadeBestChain = this.engine.bestChainInLevel;
    this.fallAnims = [];
    this.winWaveStartMs = 0;
    this.winFusionComplete = false;
    this.rebuildSettledCache();
  }

  /**
   * @param {number} cellIndex
   * @param {number} nowMs
   */
  triggerWiggle(cellIndex, nowMs) {
    this.wiggleAnim = { cellIndex, startMs: nowMs };
  }

  /**
   * @param {string} msg
   * @param {number} nowMs
   */
  showToast(msg, nowMs) {
    this.toastMsg = msg;
    this.toastHideAtMs = nowMs + 1650;
  }

  /** @param {SkinDef} skin */
  ensureTableCache(skin) {
    ensureTableCache(this, skin);
  }

  /** @param {SkinDef} skin */
  getMascotAnchor(skin) {
    return getMascotAnchor(this, skin);
  }

  /**
   * @param {number} cellIndex
   * @param {number} nowMs
   */
  onMascotPushStart(cellIndex, nowMs) {
    onMascotPushStart(this, cellIndex, nowMs);
  }

  /**
   * @param {number} cellIndex
   * @param {number} comboN
   * @param {number} nowMs
   * @returns {boolean}
   */
  onMascotCascadeStep(cellIndex, comboN, nowMs) {
    return onMascotCascadeStep(this, cellIndex, comboN, nowMs);
  }

  /** @param {number} nowMs */
  onMascotWin(nowMs) {
    onMascotWin(this, nowMs);
  }

  /** @param {number} nowMs */
  onMascotFail(nowMs) {
    onMascotFail(this, nowMs);
  }

  /** @param {number} nowMs */
  triggerMascotPet(nowMs) {
    triggerMascotPet(this, nowMs);
  }

  /** @param {number} nowMs */
  onMascotUndo(nowMs) {
    onMascotUndo(this, nowMs);
  }

  /**
   * @param {number} col
   * @param {number} nowMs
   */
  onMascotHint(col, nowMs) {
    onMascotHint(this, col, nowMs);
  }

  /** @param {number} nowMs */
  onMascotAppear(nowMs) {
    onMascotAppear(this, nowMs);
  }

  /**
   * Master per-frame render entry.
   * @param {number} nowMs
   * @param {number} dtSec
   */
  render(nowMs, dtSec) {
    this.lastRenderMs = nowMs;
    this.particles.update(dtSec);
    this.stepScrollPhysics(dtSec);
    this.hitBoxes = [];
    this.feedbackRect = null;
    this.userInfoRect = null;

    // Smoothly ease displayed painting progress in sync with live falling / undone dominoes
    const progDiff = this.visualFallenCount - this.progressAnimCount;
    if (Math.abs(progDiff) < 0.015) {
      this.progressAnimCount = this.visualFallenCount;
    } else {
      const ease = 1 - Math.exp(-13 * dtSec);
      this.progressAnimCount += progDiff * ease;
    }

    // Auto-advance C01 splash screen after SPLASH_DURATION_MS
    if (this.screen === 'splash') {
      if (this.splashStartMs < 0 && nowMs > 0) this.splashStartMs = nowMs;
      if (this.splashStartMs >= 0 && nowMs - this.splashStartMs >= SPLASH_DURATION_MS) {
        this.screen = 'select';
        this.galleryNeedsAutoScroll = true;
      }
    }

    const ctx = this.ctx;
    const skin = this.getSkin();
    const snap = this.engine.getSnapshot();
    const dpr = this.vp.dpr;

    // Track modal & end-panel transitions for smooth elastic pop-in animations
    if (this.overlay !== this._prevOverlay) {
      this.overlayOpenMs = this.overlay !== 'none' ? nowMs : -9999;
      this._prevOverlay = this.overlay;
    }
    if (snap.ended !== this._prevEnded) {
      this.endPanelOpenMs = snap.ended !== 'playing' ? nowMs : -9999;
      this._prevEnded = snap.ended;
    }

    // Physical backdrop
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      try {
        ctx.imageSmoothingQuality = 'high';
      } catch {
        // ignore read-only property
      }
    }
    ctx.fillStyle = UI_COLORS.backdrop.physical;
    ctx.fillRect(0, 0, this.vp.width, this.vp.height);

    // Logical transform
    ctx.save();
    ctx.translate(this.offsetX, 0);
    ctx.scale(this.scale, this.scale);

    // Shared AI fairytale night village background + per-skin procedural ambient veil & motes
    this.atlas.drawBgCover(ctx, this.logicalW, this.logicalH);
    const ambientIntensity = this.screen === 'play' ? 1.0 : (this.screen === 'select' ? 0.65 : 0.45);
    drawSkinAmbientBackdrop(ctx, skin, this.logicalW, this.logicalH, nowMs, ambientIntensity);

    if (this.screen === 'splash') {
      drawSplashScreen(this, ctx, nowMs);
    } else if (this.screen === 'select') {
      drawLevelSelectScreen(this, ctx, skin);
      drawComplianceFooter(this, ctx);
    } else {
      const pxScale = dpr * this.scale;
      this.dominoCache.ensure(this.board.cellSize, pxScale, skin, this.atlas);
      ensureTableCache(this, skin);

      let shakeX = 0;
      let shakeY = 0;
      if (nowMs < this.shakeEndMs) {
        const p = (this.shakeEndMs - nowMs) / 220;
        shakeX = Math.sin(nowMs * 0.08) * 3 * p;
        shakeY = Math.cos(nowMs * 0.11) * 2 * p;
      }

      // ===== LAYER 0: THEMED FRAME + MASCOT AWNING + RECESSED FELT TABLE =====
      ctx.save();
      ctx.translate(shakeX, shakeY);
      if (this.tableCache) {
        const tblW = this.tableCache.width > 0 && pxScale > 0
          ? this.tableCache.width / pxScale
          : (this.board.frameW + TABLE_SIDE_OVER * 2);
        const tblH = this.tableCache.height > 0 && pxScale > 0
          ? this.tableCache.height / pxScale
          : (this.board.frameH + TABLE_TOP_OVER + TABLE_BOT_OVER);
        ctx.drawImage(
          /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.tableCache)),
          this.board.frameX - TABLE_SIDE_OVER,
          this.board.frameY - TABLE_TOP_OVER,
          tblW,
          tblH
        );
      }

      // ===== LAYER 1: SETTLED PIXEL-ART TILES OR FUSED HD MASTERPIECE =====
      if (this.winWaveStartMs > 0 && nowMs >= this.winWaveStartMs) {
        drawWinRippleTiles(this, ctx, snap, nowMs, skin);
      } else if (this.winFusionComplete && this.isHdMode(snap.level)) {
        drawTableWinBackdrop(this, ctx, skin, 1);
        drawFramedMasterpiece(this, ctx, snap.level, skin, 1, 1);
      } else if (this.settledCache) {
        const { W, H } = snap.level;
        const { gridX, gridY, cellSize, gap } = this.board;
        const settledW = this.settledCache.width > 0 && pxScale > 0
          ? this.settledCache.width / pxScale
          : (W * cellSize + (W - 1) * gap);
        const settledH = this.settledCache.height > 0 && pxScale > 0
          ? this.settledCache.height / pxScale
          : (H * cellSize + (H - 1) * gap);
        ctx.drawImage(
          /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.settledCache)),
          gridX,
          gridY,
          settledW,
          settledH
        );
      }

      // ===== LAYER 2: STANDING PRE-BAKED DOMINOES =====
      drawStandingDominoes(this, ctx, snap, nowMs);

      // ===== LAYER 3: FALLING ANIMS + SWIPE PREVIEW + PARTICLES =====
      drawFallingAnims(this, ctx, nowMs);
      drawSwipePreview(this, ctx, snap);
      drawGuideHand(this, ctx, snap, nowMs);
      this.particles.draw(ctx);
      drawLiveMascot(this, ctx, skin, snap, nowMs, dtSec);

      ctx.restore();

      // ===== LAYER 4: HUD, INLINE PANELS & COMBO =====
      drawTopHud(this, ctx, snap, skin);
      drawComboBanner(this, ctx, nowMs);

      if (snap.ended === 'playing') {
        drawBottomToolbar(this, ctx, snap, skin, nowMs);
      } else if (snap.ended === 'won') {
        drawWinPanel(this, ctx, snap, skin, nowMs);
      } else {
        drawFailPanel(this, ctx, snap, skin, nowMs);
      }

      drawComplianceFooter(this, ctx);
    }

    // Active full-canvas modal overlays with unified elastic pop-in & smooth backdrop dim
    if (this.overlay !== 'none') {
      const pop = this.getModalPopState(nowMs);
      ctx.save();
      ctx.fillStyle = rgba(UI_RGB.modalScrim, 0.64 * pop.alpha);
      ctx.fillRect(0, 0, this.logicalW, this.logicalH);
      ctx.globalAlpha = pop.alpha;
      if (Math.abs(pop.scale - 1) > 0.001) {
        ctx.translate(this.logicalW * 0.5, this.logicalH * 0.5);
        ctx.scale(pop.scale, pop.scale);
        ctx.translate(-this.logicalW * 0.5, -this.logicalH * 0.5);
      }
      if (this.overlay === 'leaderboard') drawLeaderboardOverlay(this, ctx, skin);
      else if (this.overlay === 'skins') drawSkinsOverlay(this, ctx, skin, nowMs);
      else if (this.overlay === 'collage') drawCollageOverlay(this, ctx, skin);
      else if (this.overlay === 'info') drawInfoOverlay(this, ctx, skin);
      ctx.restore();
    }

    drawToast(this, ctx, nowMs);
    ctx.restore();
  }

  /**
   * Generate an offscreen high-res Graduation Collage canvas for the active milestone set ready for saving to photo album.
   * @returns {CanvasLike}
   */
  renderCollageExportCanvas() {
    return renderCollageExportCanvas(this);
  }
}
