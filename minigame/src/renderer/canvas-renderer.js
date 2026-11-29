// @ts-check
import {
  ART_PALETTE,
  CELL_GAP_PX,
  COLLAGE_MILESTONE_STEP,
  DIR_RAD,
  DV,
  FALL_DOMINO_MS,
  FALL_TILE_MS,
  FeatureFlags,
  GAME_TITLE,
  GAME_VERSION,
  MAX_CELL_PX,
  MIN_CELL_PX,
  SKINS,
  getSkinById
} from '../core/constants.js';
import { buildLeaderboard } from '../core/leaderboard.js';
import { DominoCache, roundRectPath } from './domino-cache.js';
import { ParticlePool } from './particle-pool.js';
import { UIAtlas, drawOutlinedText, fontSpec } from './ui-atlas.js';

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').EngineSnapshot} EngineSnapshot */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/domain.d.ts').LeaderboardTab} LeaderboardTab */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').ViewportMetrics} ViewportMetrics */
/** @typedef {import('../../../types/platform.d.ts').CanvasLike} CanvasLike */
/** @typedef {import('../core/engine.js').GameEngine} GameEngine */
/** @typedef {import('../core/cloud-sync.js').CloudSyncService} CloudSyncService */

/**
 * @typedef {{ id: string; x: number; y: number; w: number; h: number; payload?: any; disabled?: boolean }} HitBox
 * @typedef {{ cellIndex: number; dir: Dir; startMs: number; color: string; tp: any }} FallAnim
 * @typedef {{ cellIndex: number; startMs: number; delayMs: number }} UndoAnim
 */

const SPLASH_DURATION_MS = 1850;
const TABLE_TOP_OVER = 104;
const TABLE_BOT_OVER = 14;
const TABLE_SIDE_OVER = 12;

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
    this.particles = new ParticlePool(256);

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
    this.hdArtEnabled = true;

    /** @type {Uint8Array} */
    this.visualDown = new Uint8Array(0);
    /** @type {FallAnim[]} */
    this.fallAnims = [];
    /** @type {UndoAnim[]} */
    this.undoAnims = [];
    /** @type {{ cellIndex: number; startMs: number } | null} */
    this.wiggleAnim = null;
    this.winWaveStartMs = 0;
    this.winFusionComplete = false;
    this.shakeEndMs = 0;

    this.comboCount = 0;
    this.comboLabel = '';
    this.comboHideAtMs = 0;
    this.comboBumpMs = 0;
    this.visualFallenCount = 0;
    this.progressAnimCount = 0;
    this.progressPulseMs = -9999;
    this.preCascadeBestChain = 0;
    this.toastMsg = '';
    this.toastHideAtMs = 0;

    /** @type {{ cellIndex: number; dir: Dir | null } | null} */
    this.dragVisual = null;

    // Top-level screen flow: 'splash' (Health Game Advice ~1.45s) -> 'select' (Home Level Select) <-> 'play'
    /** @type {'splash' | 'select' | 'play'} */
    this.screen = 'splash';
    this.splashStartMs = -1;

    /** @type {'none' | 'leaderboard' | 'skins' | 'collage' | 'info'} */
    this.overlay = 'none';

    /** @type {LeaderboardTab} */
    this.rankTab = 'progress';
    this.rankScrollY = 0;
    this.rankMaxScrollY = 0;
    this.rankListRect = { x: 26, y: 174, w: 308, h: 240 };

    // Vertical-scroll level gallery state (no pagination/chapters; auto-centers on current progress)
    this.galleryScrollY = 0;
    this.galleryMaxScrollY = 0;
    this.galleryListRect = { x: 20, y: 180, w: 320, h: 360 };
    this.galleryRowPitch = 78;
    this.galleryPadTop = 6;
    this.galleryNeedsAutoScroll = true;

    /** Selected collage milestone poster page index (0 = Lv.1~20, 1 = Lv.21~40, ...). */
    this.collagePageIndex = 0;

    /** Dynamic interactive skin mascot state (idle / watch / combo / pet + thematic floating particles). */
    this.mascot = {
      /** @type {'idle' | 'watch' | 'combo' | 'pet'} */
      pose: 'idle',
      poseUntilMs: 0,
      springStartMs: -9999,
      springStrength: 0,
      lookTargetX: 0,
      lookCurrentX: 0,
      petCount: 0,
      lastComboChimeMs: -9999,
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

  /** @returns {string | undefined} */
  getTodayDateKey() {
    return this.cloudSync ? this.cloudSync.getTodayDateKey() : undefined;
  }

  /** @returns {boolean} */
  hasWeChatFriendsRank() {
    return Boolean(this.platform.getOpenDataCanvas && this.platform.getOpenDataCanvas());
  }

  /**
   * Compute canonical leaderboard modal & list viewport coordinates (single source of truth
   * shared by openLeaderboard, resize, and drawLeaderboardOverlay).
   */
  computeLeaderboardLayout() {
    const mx = 14;
    const my = 56;
    const mw = this.logicalW - 28;
    const mh = this.logicalH - 94;
    const tabY = my + 78;
    const tabH = 29;
    const shareH = 38;
    const shareY = my + mh - 16 - shareH;
    const myCardH = 46;
    const myCardY = shareY - 8 - myCardH;
    const listX = mx + 16;
    const listY = tabY + tabH + 10;
    const listW = mw - 32;
    const listH = Math.max(120, myCardY - 10 - listY);
    return { mx, my, mw, mh, tabY, tabH, shareH, shareY, myCardH, myCardY, listX, listY, listW, listH };
  }

  /**
   * Resize WeChat's OpenDataContext `sharedCanvas` from the MAIN domain (the only domain
   * permitted by WeChat Mini-Game runtime to change sharedCanvas.width / .height).
   * @param {{ w: number; h: number }} rect
   * @returns {{ resized: boolean; dpr: number }}
   */
  syncOpenDataCanvasSize(rect) {
    const dpr = Math.min(2, Math.max(1, this.vp.dpr * this.scale));
    const shared = this.platform.getOpenDataCanvas ? this.platform.getOpenDataCanvas() : null;
    if (!shared) return { resized: false, dpr };
    const targetW = Math.max(1, Math.round(rect.w * dpr));
    const targetH = Math.max(1, Math.round(rect.h * dpr));
    if (shared.width !== targetW || shared.height !== targetH) {
      shared.width = targetW;
      shared.height = targetH;
      return { resized: true, dpr };
    }
    return { resized: false, dpr };
  }

  /**
   * Post current viewport & level count to WeChat openDataContext after syncing sharedCanvas size.
   */
  postOpenDataShowRank() {
    if (!this.platform.postOpenDataMessage) return;
    const layout = this.computeLeaderboardLayout();
    this.rankListRect = { x: layout.listX, y: layout.listY, w: layout.listW, h: layout.listH };
    const { dpr } = this.syncOpenDataCanvasSize(this.rankListRect);
    this.platform.postOpenDataMessage({
      type: 'SHOW_RANK',
      tab: 'progress',
      width: this.rankListRect.w,
      height: this.rankListRect.h,
      dpr,
      totalLevels: this.engine.levels.length
    });
  }

  /** @param {LeaderboardTab} [tab] */
  openLeaderboard(tab) {
    if (tab) this.rankTab = tab;
    if (this.rankTab === 'friends' && !this.hasWeChatFriendsRank()) {
      this.rankTab = 'progress';
    }
    const layout = this.computeLeaderboardLayout();
    this.rankListRect = { x: layout.listX, y: layout.listY, w: layout.listW, h: layout.listH };
    this.rankScrollY = 0;
    this.overlay = 'leaderboard';
    if (this.rankTab === 'friends') {
      this.postOpenDataShowRank();
    }
  }

  /** @param {number} deltaY */
  scrollLeaderboard(deltaY) {
    if (this.overlay !== 'leaderboard') return;
    if (this.rankTab === 'friends' && this.platform.postOpenDataMessage) {
      this.platform.postOpenDataMessage({ type: 'SCROLL', deltaY });
      return;
    }
    this.rankScrollY = Math.max(0, Math.min(this.rankMaxScrollY, this.rankScrollY + deltaY));
  }

  /**
   * Level ID representing the player's current uncleared progress frontier.
   * @returns {number}
   */
  getCurrentProgressLevelId() {
    const total = this.engine.levels.length;
    const cleared = this.engine.save.data.clearedLevels;
    const nextPlayId = Math.min(total, Math.max(1, this.engine.save.data.highestUnlockedLevel));
    if (!cleared[nextPlayId]) return nextPlayId;
    const firstUncleared = this.engine.levels.find(lv => !cleared[lv.def.levelId]);
    return firstUncleared ? firstUncleared.def.levelId : total;
  }

  /**
   * Compute target gallery vertical scroll offset showing the current progress row with context.
   * @returns {number}
   */
  getProgressTargetScrollY() {
    const cols = 4;
    const targetId = this.getCurrentProgressLevelId();
    const row = Math.floor(Math.max(0, targetId - 1) / cols);
    const viewH = Math.max(1, this.galleryListRect.h);
    const rowTop = this.galleryPadTop + row * this.galleryRowPitch;
    // Place current progress around upper-middle (~1 row below top edge) for instant orientation
    const desired = rowTop - Math.min(this.galleryRowPitch, Math.max(0, (viewH - this.galleryRowPitch) * 0.35));
    return Math.max(0, Math.min(this.galleryMaxScrollY, desired));
  }

  /** Jump gallery scroll position directly to the player's current uncleared progress. */
  scrollGalleryToProgress() {
    this.galleryScrollY = this.getProgressTargetScrollY();
    this.galleryNeedsAutoScroll = false;
  }

  /**
   * Scroll the vertical level gallery by `deltaY` logical pixels.
   * @param {number} deltaY
   */
  scrollGallery(deltaY) {
    if (this.screen !== 'select' || this.overlay !== 'none') return;
    this.galleryNeedsAutoScroll = false;
    this.galleryScrollY = Math.max(0, Math.min(this.galleryMaxScrollY, this.galleryScrollY + deltaY));
  }

  /**
   * Whether the player's current progress level row is already fully visible inside the gallery viewport.
   * @returns {boolean}
   */
  isGalleryProgressVisible() {
    const cols = 4;
    const targetId = this.getCurrentProgressLevelId();
    const row = Math.floor(Math.max(0, targetId - 1) / cols);
    const rowTop = this.galleryPadTop + row * this.galleryRowPitch - this.galleryScrollY;
    const rowBot = rowTop + this.galleryRowPitch - 6;
    return rowTop >= 0 && rowBot <= this.galleryListRect.h;
  }

  /**
   * Partition all levels into milestone collage sets (every 20 paintings per docs/02 §7.2, plus final pack).
   */
  getCollageSets() {
    const step = COLLAGE_MILESTONE_STEP;
    const all = this.engine.levels;
    const clearedMap = this.engine.save.data.clearedLevels;
    /** @type {{ index: number; startId: number; endId: number; label: string; title: string; levels: CompiledLevel[]; clearedCount: number; goldCount: number; unlocked: boolean }[]} */
    const sets = [];
    for (let offset = 0; offset < all.length; offset += step) {
      const slice = all.slice(offset, offset + step);
      if (!slice.length) continue;
      const startId = slice[0].def.levelId;
      const endId = slice[slice.length - 1].def.levelId;
      let clearedCount = 0;
      let goldCount = 0;
      for (const lv of slice) {
        const rec = clearedMap[lv.def.levelId];
        if (rec) {
          clearedCount++;
          if (rec.perfect) goldCount++;
        }
      }
      sets.push({
        index: sets.length,
        startId,
        endId,
        label: `${startId}~${endId}画`,
        title: `第 ${startId}~${endId} 关全家福`,
        levels: slice,
        clearedCount,
        goldCount,
        unlocked: clearedCount >= slice.length
      });
    }
    return sets;
  }

  /**
   * Open the graduation collage poster modal, selecting either the requested page or the latest unlocked set.
   * @param {number} [pageIndex]
   */
  openCollage(pageIndex) {
    const sets = this.getCollageSets();
    if (typeof pageIndex === 'number' && pageIndex >= 0 && pageIndex < sets.length) {
      this.collagePageIndex = pageIndex;
    } else {
      let latestUnlocked = 0;
      for (let i = 0; i < sets.length; i++) {
        if (sets[i].unlocked) latestUnlocked = i;
      }
      this.collagePageIndex = latestUnlocked;
    }
    this.overlay = 'collage';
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
    this.vp = vp;
    const physW = Math.max(1, Math.floor(vp.width * vp.dpr));
    const physH = Math.max(1, Math.floor(vp.height * vp.dpr));
    this.canvas.width = physW;
    this.canvas.height = physH;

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
    const bottomReserve = (this.logicalH < 700 ? 136 : 152) + safeBotLogical;

    const frameMarginX = 6;
    const sideInset = 13; // wood rim + felt inner margin (360 - 38 = 322 >= 12*24 + 11*3 = 321)
    const awningPadTop = 28;
    const padBot = 14;
    const availW = this.logicalW - (frameMarginX + sideInset) * 2;
    const maxFrameH = Math.max(252, this.logicalH - headerBottom - mascotGap - bottomReserve + 10);
    const availH = Math.max(200, maxFrameH - awningPadTop - padBot);

    const csW = Math.floor((availW - (W - 1) * CELL_GAP_PX) / W);
    const csH = Math.floor((availH - (H - 1) * CELL_GAP_PX) / H);
    const cellSize = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, Math.min(csW, csH)));

    const gridW = W * cellSize + (W - 1) * CELL_GAP_PX;
    const gridH = H * cellSize + (H - 1) * CELL_GAP_PX;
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
      gap: CELL_GAP_PX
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
    const rx = lx - gridX;
    const ry = ly - gridY;
    if (rx < 0 || ry < 0) return -1;
    const x = Math.floor(rx / step);
    const y = Math.floor(ry / step);
    if (x < 0 || x >= W || y < 0 || y >= H) return -1;
    return y * W + x;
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
   * Whether 2x2 HD sub-pixel art + seamless win fusion is active for `level`.
   * @param {CompiledLevel | null | undefined} level
   * @returns {boolean}
   */
  isHdMode(level) {
    return Boolean(this.hdArtEnabled && level && level.hdScale === 2);
  }

  /**
   * Toggle HD 2x2 sub-pixel + win fusion mode (used for live before/after previews).
   * @param {boolean} enabled
   */
  setHdArtEnabled(enabled) {
    this.hdArtEnabled = Boolean(enabled);
    this.fusedCacheKey = '';
    const snap = this.engine.getSnapshot();
    this.winFusionComplete = snap.ended === 'won' && this.isHdMode(snap.level) && this.winWaveStartMs === 0;
    this.rebuildSettledCache();
  }

  syncLevelVisuals() {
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
    this.winWaveStartMs = 0;
    this.winFusionComplete = snap.ended === 'won' && this.isHdMode(snap.level);
    this.fusedCacheKey = '';
    this.comboCount = 0;
    this.comboLabel = '';
    this.comboHideAtMs = 0;
    this.dragVisual = null;
    this.particles.clear();
    this.mascot.pose = 'idle';
    this.mascot.poseUntilMs = 0;
    this.mascot.lookTargetX = 0;
    this.mascot.fx = [];
    this.recomputeBoardMetrics();
  }

  rebuildSettledCache() {
    const level = this.engine.currentLevel();
    const { W, H, present } = level;
    const { cellSize, gap } = this.board;
    const gridW = W * cellSize + (W - 1) * gap;
    const gridH = H * cellSize + (H - 1) * gap;
    const dpr = this.vp.dpr * this.scale;
    this.settledCache = this.platform.createOffscreenCanvas(
      Math.max(1, Math.ceil(gridW * dpr)),
      Math.max(1, Math.ceil(gridH * dpr))
    );
    this.settledCtx = this.settledCache.getContext('2d');
    if (!this.settledCtx) return;
    this.settledCtx.save();
    this.settledCtx.scale(dpr, dpr);
    this.settledCtx.clearRect(0, 0, gridW, gridH);
    for (let i = 0; i < W * H; i++) {
      if (present[i] && this.visualDown[i]) {
        const x = (i % W) * (cellSize + gap);
        const y = Math.floor(i / W) * (cellSize + gap);
        this.drawCellTile(this.settledCtx, level, i, x, y, cellSize, 0);
      }
    }
    this.settledCtx.restore();
  }

  /** @param {number} cellIndex */
  stampSettledTile(cellIndex) {
    if (!this.settledCtx) return;
    const level = this.engine.currentLevel();
    const { W } = level;
    const { cellSize, gap } = this.board;
    const dpr = this.vp.dpr * this.scale;
    const x = (cellIndex % W) * (cellSize + gap);
    const y = Math.floor(cellIndex / W) * (cellSize + gap);
    this.settledCtx.save();
    this.settledCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawCellTile(this.settledCtx, level, cellIndex, x, y, cellSize, 0);
    this.settledCtx.restore();
  }

  /**
   * Draw one domino's revealed tile: either 2x2 HD sub-pixels (Scheme A) or legacy 1x1 glossy tile.
   * When `fusionT > 0` (0..1), expands symmetrically into adjacent cell gaps and dissolves inner tile rims.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CompiledLevel} level
   * @param {number} cellIndex
   * @param {number} x
   * @param {number} y
   * @param {number} cs
   * @param {number} [fusionT=0]
   */
  drawCellTile(ctx, level, cellIndex, x, y, cs, fusionT = 0) {
    if (!this.isHdMode(level)) {
      this.drawPixelTile(ctx, x, y, cs, level.colors[cellIndex]);
      return;
    }

    const gx = cellIndex % level.W;
    const gy = Math.floor(cellIndex / level.W);
    const gap = this.board.gap;
    const expand = gap * fusionT;
    const bx = x - expand * 0.5;
    const by = y - expand * 0.5;
    const bw = cs + expand;
    const bh = cs + expand;
    const halfW = bw * 0.5;
    const halfH = bh * 0.5;

    const baseX = gx * 2;
    const baseY = gy * 2;
    const hdW = level.hdW;
    const c00 = level.hdColors[baseY * hdW + baseX];
    const c10 = level.hdColors[baseY * hdW + baseX + 1];
    const c01 = level.hdColors[(baseY + 1) * hdW + baseX];
    const c11 = level.hdColors[(baseY + 1) * hdW + baseX + 1];
    const subCols = [c00, c10, c01, c11];

    ctx.save();
    // Subtle dark ink rim around filled sub-pixels while in tiled domino mode (fades cleanly to 0 during fusion)
    const rimAlpha = Math.max(0, 1 - fusionT);
    if (rimAlpha > 0.04) {
      const rimPad = Math.max(1, cs * 0.04);
      ctx.fillStyle = `rgba(58, 30, 14, ${(0.48 * rimAlpha).toFixed(3)})`;
      for (let idx = 0; idx < 4; idx++) {
        if (!subCols[idx]) continue;
        const dx = idx & 1;
        const dy = idx >> 1;
        roundRectPath(
          ctx,
          bx + dx * halfW - rimPad,
          by + dy * halfH - rimPad,
          halfW + rimPad * 2,
          halfH + rimPad * 2,
          Math.max(2, rimPad * 1.6)
        );
        ctx.fill();
      }
    }

    // Draw the 4 crisp sub-pixels with zero inner hairline seam
    for (let idx = 0; idx < 4; idx++) {
      const ch = subCols[idx];
      if (!ch) continue;
      const dx = idx & 1;
      const dy = idx >> 1;
      const sx = bx + dx * halfW;
      const sy = by + dy * halfH;
      const bleedX = dx === 0 && subCols[idx + 1] ? 0.55 : (fusionT > 0.05 ? 0.35 : 0);
      const bleedY = dy === 0 && subCols[idx + 2] ? 0.55 : (fusionT > 0.05 ? 0.35 : 0);
      ctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
      ctx.fillRect(sx, sy, halfW + bleedX, halfH + bleedY);
    }

    // Subtle tactile porcelain tile sheen while playing (dissolves smoothly into crisp flat pixel art on fusion)
    if (rimAlpha > 0.04) {
      const hiH = Math.max(1.5, halfH * 0.16);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.24 * rimAlpha).toFixed(3)})`;
      if (c00) ctx.fillRect(bx + 1, by + 0.5, halfW - 1.5, hiH);
      if (c10) ctx.fillRect(bx + halfW + 0.5, by + 0.5, halfW - 1.5, hiH);
      ctx.fillStyle = `rgba(42, 16, 12, ${(0.15 * rimAlpha).toFixed(3)})`;
      if (c01) ctx.fillRect(bx, by + bh - hiH, halfW, hiH);
      if (c11) ctx.fillRect(bx + halfW, by + bh - hiH, halfW, hiH);
    }
    ctx.restore();
  }

  /**
   * Pre-bake seamless fused HD pixel painting with storybook dark-brown contour and soft drop shadow (Scheme B).
   * @param {CompiledLevel} level
   * @returns {number} logical padding around seamless grid box
   */
  ensureFusedCache(level) {
    const pad = 12;
    const { cellSize, gap } = this.board;
    const step = cellSize + gap;
    const subSize = step * 0.5;
    const dpr = this.vp.dpr * this.scale;
    const key = `${level.def.levelId}_${level.hdW}x${level.hdH}_${cellSize}_${gap}_${dpr.toFixed(2)}`;
    if (this.fusedCache && this.fusedCacheKey === key) return pad;
    this.fusedCacheKey = key;

    const totalW = level.W * step + pad * 2;
    const totalH = level.H * step + pad * 2;
    this.fusedCache = this.platform.createOffscreenCanvas(
      Math.max(1, Math.ceil(totalW * dpr)),
      Math.max(1, Math.ceil(totalH * dpr))
    );
    const fctx = this.fusedCache.getContext('2d');
    if (!fctx) return pad;

    fctx.save();
    fctx.scale(dpr, dpr);
    fctx.clearRect(0, 0, totalW, totalH);

    // Precompute integer-snapped sub-pixel boundaries -> 0.0px seams at every DPR
    /** @type {number[]} */
    const px = [];
    /** @type {number[]} */
    const py = [];
    for (let i = 0; i <= level.hdW; i++) px[i] = Math.round(pad + i * subSize);
    for (let j = 0; j <= level.hdH; j++) py[j] = Math.round(pad + j * subSize);

    const outPx = Math.max(2, Math.round(subSize * 0.24));

    // Pass 1: Soft grounded drop-shadow beneath finished sticker
    fctx.fillStyle = 'rgba(34, 20, 10, 0.24)';
    for (let hy = 0; hy < level.hdH; hy++) {
      for (let hx = 0; hx < level.hdW; hx++) {
        if (!level.hdColors[hy * level.hdW + hx]) continue;
        roundRectPath(
          fctx,
          px[hx] - outPx + 1,
          py[hy] - outPx + 4,
          (px[hx + 1] - px[hx]) + outPx * 2,
          (py[hy + 1] - py[hy]) + outPx * 2,
          outPx + 1
        );
        fctx.fill();
      }
    }

    // Pass 2: Unified storybook dark-brown ink contour (#3b2216 matching wood/tile UI ink)
    fctx.fillStyle = '#3b2216';
    for (let hy = 0; hy < level.hdH; hy++) {
      for (let hx = 0; hx < level.hdW; hx++) {
        if (!level.hdColors[hy * level.hdW + hx]) continue;
        roundRectPath(
          fctx,
          px[hx] - outPx,
          py[hy] - outPx,
          (px[hx + 1] - px[hx]) + outPx * 2,
          (py[hy + 1] - py[hy]) + outPx * 2,
          Math.max(2, outPx)
        );
        fctx.fill();
      }
    }

    // Pass 3: Crisp zero-seam sub-pixel artwork (extend interior shared edges by +0.6px to prevent fractional-DPR hairlines)
    for (let hy = 0; hy < level.hdH; hy++) {
      for (let hx = 0; hx < level.hdW; hx++) {
        const ch = level.hdColors[hy * level.hdW + hx];
        if (!ch) continue;
        const rightFilled = hx + 1 < level.hdW && Boolean(level.hdColors[hy * level.hdW + (hx + 1)]);
        const botFilled = hy + 1 < level.hdH && Boolean(level.hdColors[(hy + 1) * level.hdW + hx]);
        fctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
        fctx.fillRect(
          px[hx],
          py[hy],
          (px[hx + 1] - px[hx]) + (rightFilled ? 0.65 : 0),
          (py[hy + 1] - py[hy]) + (botFilled ? 0.65 : 0)
        );
      }
    }

    // Pass 4: Whisper-thin outer edge rim highlight & bottom grounding bevel on silhouette boundary only
    for (let hy = 0; hy < level.hdH; hy++) {
      for (let hx = 0; hx < level.hdW; hx++) {
        if (!level.hdColors[hy * level.hdW + hx]) continue;
        const w = px[hx + 1] - px[hx];
        const h = py[hy + 1] - py[hy];
        const topEmpty = hy === 0 || !level.hdColors[(hy - 1) * level.hdW + hx];
        const botEmpty = hy === level.hdH - 1 || !level.hdColors[(hy + 1) * level.hdW + hx];
        if (topEmpty) {
          fctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          fctx.fillRect(px[hx], py[hy], w, Math.max(1.5, Math.min(2.5, h * 0.16)));
        }
        if (botEmpty) {
          fctx.fillStyle = 'rgba(38, 12, 16, 0.16)';
          const bh = Math.max(1.5, Math.min(2.5, h * 0.16));
          fctx.fillRect(px[hx], py[hy + 1] - bh, w, bh);
        }
      }
    }

    fctx.restore();
    return pad;
  }

  /**
   * Soft gallery felt mat that gently melts away empty recessed grid slots on victory (Scheme B).
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} skin
   * @param {number} alpha
   */
  drawTableWinBackdrop(ctx, skin, alpha) {
    if (alpha <= 0.01) return;
    const { frameX, frameY, frameW, frameH } = this.board;
    const inset = 11;
    const ix = frameX + inset;
    const iy = frameY + inset;
    const iw = frameW - inset * 2;
    const ih = frameH - inset * 2;

    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha) * 0.96;
    const grad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
    if (skin.id === 'warm_wood') {
      grad.addColorStop(0, '#acc491');
      grad.addColorStop(0.55, '#9ab680');
      grad.addColorStop(1, '#87a36e');
    } else {
      grad.addColorStop(0, skin.feltBg);
      grad.addColorStop(1, skin.feltBgBot || skin.feltBg);
    }
    ctx.fillStyle = grad;
    roundRectPath(ctx, ix, iy, iw, ih, 10);
    ctx.fill();

    // Subtle warm gallery inner border framing the finished painting
    ctx.strokeStyle = skin.id === 'starlight_whale'
      ? 'rgba(244, 214, 138, 0.45)'
      : (skin.id === 'sakura_cat' ? 'rgba(255, 236, 240, 0.48)' : 'rgba(255, 246, 214, 0.48)');
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, ix + 6, iy + 22, iw - 12, ih - 28, 8);
    ctx.stroke();
    ctx.restore();

    // Re-stamp themed scalloped awning & mascot cleanly over top edge of the felt mat
    this.drawSkinAwning(ctx, skin, frameX, frameY, frameW);
  }

  /**
   * Draw one glossy outlined 1x1 colored pixel tile (directly from master spritesheet when ready).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} cs
   * @param {string | null} code
   */
  drawPixelTile(ctx, x, y, cs, code) {
    if (!code) return;
    const spName = `tile_${code}`;
    if (this.atlas.has(spName)) {
      this.atlas.drawSprite(ctx, spName, x - 1, y - 1, cs + 2, cs + 3);
      return;
    }
    const col = ART_PALETTE[code] || '#f59d45';
    const pad = Math.max(0.5, cs * 0.02);
    const w = cs - pad * 2;
    const h = cs - pad * 2;
    const r = Math.max(4, w * 0.22);

    ctx.save();
    ctx.fillStyle = col;
    roundRectPath(ctx, x + pad, y + pad, w, h, r);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    roundRectPath(ctx, x + pad, y + pad + h - Math.max(2.5, h * 0.13), w, Math.max(2.5, h * 0.13), r * 0.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    roundRectPath(ctx, x + pad + 2, y + pad + 1.5, w - 4, Math.max(2, h * 0.14), r * 0.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,30,14,0.55)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, x + pad + 0.5, y + pad + 0.5, w - 1, h - 1, r);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * @param {number} cellIndex
   * @param {Dir} dir
   * @param {number} comboN
   * @param {number} nowMs
   */
  triggerFall(cellIndex, dir, comboN, nowMs) {
    const level = this.engine.currentLevel();
    if (!this.visualDown[cellIndex]) {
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
    const cx = gridX + (cellIndex % W) * (cellSize + gap) + cellSize / 2 + dx * cellSize * 0.45;
    const cy = gridY + Math.floor(cellIndex / W) * (cellSize + gap) + cellSize / 2 + dy * cellSize * 0.45;
    this.particles.spawnDust(cx, cy, dx, dy, this.getSkin().particleColors);

    this.comboCount = comboN;
    this.comboLabel = `×${comboN}`;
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
      const praise = chainSize >= 40 ? '超级连锁！' : (chainSize >= 25 ? '太爽了！' : '漂亮！');
      this.comboLabel = `×${chainSize} ${praise}`;
      this.comboBumpMs = nowMs;
      this.comboHideAtMs = nowMs + 1350;
      this.shakeEndMs = nowMs + 220;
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
      this.board.frameW,
      this.board.frameH,
      Object.values(ART_PALETTE)
    );
  }

  /**
   * @param {number[]} restoredCells
   * @param {number} nowMs
   */
  triggerUndoVisual(restoredCells, nowMs) {
    const level = this.engine.currentLevel();
    for (const i of restoredCells) {
      this.visualDown[i] = 0;
      this.undoAnims.push({ cellIndex: i, startMs: nowMs, delayMs: Math.random() * 110 });
    }
    let cnt = 0;
    for (let i = 0; i < level.present.length; i++) {
      if (level.present[i] && this.visualDown[i]) cnt++;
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

  /**
   * Layer 0 offscreen cache: themed board frame + recessed grid wells + embossed motifs + corner decor + mascot awning.
   * @param {SkinDef} skin
   */
  ensureTableCache(skin) {
    const { W, H } = this.engine.currentLevel();
    const { frameX, frameY, frameW, frameH, gridX, gridY, cellSize, gap } = this.board;
    const dpr = this.vp.dpr * this.scale;
    const key = `${skin.id}_v5_${W}x${H}_${frameW}_${frameH}_${cellSize}_${dpr.toFixed(2)}_${this.atlas.loaded ? 1 : 0}`;
    if (this.tableCache && this.tableCacheKey === key) return;
    this.tableCacheKey = key;

    const ox = TABLE_SIDE_OVER;
    const oy = TABLE_TOP_OVER;
    this.tableCache = this.platform.createOffscreenCanvas(
      Math.max(1, Math.ceil((frameW + TABLE_SIDE_OVER * 2) * dpr)),
      Math.max(1, Math.ceil((frameH + TABLE_TOP_OVER + TABLE_BOT_OVER) * dpr))
    );
    const tctx = this.tableCache.getContext('2d');
    if (!tctx) return;

    tctx.save();
    tctx.scale(dpr, dpr);

    // 1) Protruding bamboo pole stubs (drawn behind frame corners for Bamboo Panda skin)
    if (skin.id === 'bamboo_panda') {
      this.drawBambooCornerStubs(tctx, ox, oy, frameW, frameH);
    }

    // 2) Themed 9-slice frame + inner felt mat
    if (this.atlas.loaded && this.atlas.has(skin.frameSprite)) {
      this.atlas.drawNineSlice(tctx, skin.frameSprite, ox, oy, frameW, frameH, 0.36);
    } else {
      tctx.fillStyle = skin.frameShadow;
      roundRectPath(tctx, ox, oy + 4, frameW, frameH, 18);
      tctx.fill();
      tctx.fillStyle = skin.frameOuter;
      roundRectPath(tctx, ox, oy, frameW, frameH, 18);
      tctx.fill();
      tctx.strokeStyle = '#3a1e0e';
      tctx.lineWidth = 2;
      tctx.stroke();
      const b = 9;
      const feltG = tctx.createLinearGradient(ox, oy + b, ox, oy + frameH - b);
      feltG.addColorStop(0, skin.feltBg);
      feltG.addColorStop(1, skin.feltBgBot || skin.feltBg);
      tctx.fillStyle = feltG;
      roundRectPath(tctx, ox + b, oy + b, frameW - b * 2, frameH - b * 2, 12);
      tctx.fill();
    }

    // 3) Soft recessed felt depressions + subtle embossed theme watermark (zero per-frame cost)
    const localGx = gridX - frameX + ox;
    const localGy = gridY - frameY + oy;
    const step = cellSize + gap;
    const slotR = Math.max(4, cellSize * 0.22);
    tctx.fillStyle = skin.slotFill || 'rgba(0, 0, 0, 0.08)';
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const cx = localGx + c * step;
        const cy = localGy + r * step;
        roundRectPath(tctx, cx, cy, cellSize, cellSize, slotR);
        tctx.fill();
      }
    }
    if (skin.slotMotif && skin.slotMotif !== 'none') {
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const cx = localGx + c * step + cellSize / 2;
          const cy = localGy + r * step + cellSize / 2;
          this.drawRecessedSlotMotif(tctx, skin.slotMotif, cx, cy, cellSize);
        }
      }
    }

    // 4) Bespoke frame accents (humble brass nails / sakura studs / gold L-brackets / bamboo joints + rope knots)
    this.drawSkinFrameDecor(tctx, skin, ox, oy, frameW, frameH);

    // 5) Themed scalloped awning perched cleanly on top
    this.drawSkinAwning(tctx, skin, ox, oy, frameW);

    tctx.restore();
  }

  /**
   * Subtle embossed watermark inside empty recessed board slots matching the 4 skin designs.
   * @param {CanvasRenderingContext2D} ctx
   * @param {'dot' | 'paw' | 'star' | 'bamboo'} motif
   * @param {number} cx
   * @param {number} cy
   * @param {number} cs
   */
  drawRecessedSlotMotif(ctx, motif, cx, cy, cs) {
    ctx.save();
    ctx.translate(cx, cy);
    if (motif === 'dot') {
      // Humble classic atelier pin-dot recessed dimple matching skin_00_warm_wood.jpg
      const r = Math.max(1.5, cs * 0.068);
      ctx.fillStyle = 'rgba(42, 66, 30, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 250, 224, 0.16)';
      ctx.beginPath();
      ctx.arc(0, r * 0.42, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    } else if (motif === 'paw') {
      ctx.fillStyle = 'rgba(78, 32, 48, 0.14)';
      const r = cs * 0.145;
      // Main soft heart-oval pad
      ctx.beginPath();
      ctx.arc(0, r * 0.55, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      // 4 tiny toe beans in an arc above
      const toes = [
        [-r * 1.15, -r * 0.25, r * 0.36],
        [-r * 0.42, -r * 0.88, r * 0.40],
        [r * 0.42, -r * 0.88, r * 0.40],
        [r * 1.15, -r * 0.25, r * 0.36]
      ];
      for (const [tx, ty, tr] of toes) {
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (motif === 'star') {
      ctx.fillStyle = 'rgba(22, 32, 74, 0.18)';
      const arm = cs * 0.23;
      const waist = cs * 0.068;
      ctx.beginPath();
      ctx.moveTo(0, -arm);
      ctx.lineTo(waist, -waist);
      ctx.lineTo(arm, 0);
      ctx.lineTo(waist, waist);
      ctx.lineTo(0, arm);
      ctx.lineTo(-waist, waist);
      ctx.lineTo(-arm, 0);
      ctx.lineTo(-waist, -waist);
      ctx.closePath();
      ctx.fill();
      // Tiny diagonal starlight micro-dots
      const d = cs * 0.22;
      const dr = Math.max(0.8, cs * 0.028);
      for (const [dx, dy] of [[-d, -d], [d, -d], [-d, d], [d, d]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, dr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (motif === 'bamboo') {
      ctx.strokeStyle = 'rgba(24, 62, 52, 0.16)';
      ctx.fillStyle = 'rgba(24, 62, 52, 0.15)';
      ctx.lineWidth = Math.max(1.1, cs * 0.042);
      ctx.lineCap = 'round';
      const h = cs * 0.24;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, -h * 0.85);
      ctx.stroke();
      // 3 dainty bamboo leaves branching off stem
      const drawLeaf = (lx, ly, ang, len) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len * 0.5, -len * 0.24);
        ctx.lineTo(len, 0);
        ctx.lineTo(len * 0.5, len * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawLeaf(0, -h * 0.25, -0.55, cs * 0.22);
      drawLeaf(0, 0.05 * h, Math.PI + 0.52, cs * 0.21);
      drawLeaf(0, -h * 0.65, -1.15, cs * 0.18);
    }
    ctx.restore();
  }

  /**
   * Draw one humble antique-brass round pin stud on the classic warm_wood board corners.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   */
  drawBrassPinStud(ctx, cx, cy) {
    ctx.save();
    ctx.fillStyle = 'rgba(42, 18, 10, 0.36)';
    ctx.beginPath();
    ctx.arc(cx, cy + 1.0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createLinearGradient(cx, cy - 3.2, cx, cy + 3.2);
    g.addColorStop(0, '#f5d280');
    g.addColorStop(0.55, '#d69e46');
    g.addColorStop(1, '#9d6822');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#472112';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 226, 0.72)';
    ctx.beginPath();
    ctx.arc(cx - 1.0, cy - 1.0, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Draw protruding cut bamboo pole ends at the 4 frame corners for Bamboo Panda skin.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} ox
   * @param {number} oy
   * @param {number} fw
   * @param {number} fh
   */
  drawBambooCornerStubs(ctx, ox, oy, fw, fh) {
    ctx.save();
    const stubs = [
      [ox - 6, oy + fh - 12, 14, 9],
      [ox + fw - 8, oy + fh - 12, 14, 9],
      [ox + 3, oy + fh - 6, 9, 13],
      [ox + fw - 12, oy + fh - 6, 9, 13],
      [ox - 6, oy + 20, 14, 9],
      [ox + fw - 8, oy + 20, 14, 9]
    ];
    for (const [sx, sy, sw, sh] of stubs) {
      ctx.fillStyle = '#7bb84d';
      roundRectPath(ctx, sx, sy, sw, sh, 4);
      ctx.fill();
      ctx.strokeStyle = '#2d4217';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw corner hardware, bamboo node joints, and floating accents matching each approved skin sheet.
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} skin
   * @param {number} ox
   * @param {number} oy
   * @param {number} fw
   * @param {number} fh
   */
  drawSkinFrameDecor(ctx, skin, ox, oy, fw, fh) {
    if (skin.id === 'warm_wood') {
      // Humble classic antique-brass round pin studs at the bottom two wooden frame corners
      // (top two brass pins are stamped directly below the scalloped awning in drawSkinAwning)
      this.drawBrassPinStud(ctx, ox + 7.5, oy + fh - 8.5);
      this.drawBrassPinStud(ctx, ox + fw - 7.5, oy + fh - 8.5);
      return;
    }
    if (skin.id === 'sakura_cat') {
      // Bottom golden 5-petal sakura corner studs + dainty floating pink sakura petals along sides
      const sz = 14;
      const pts = [
        [ox + 1.5, oy + fh - sz - 2.5],
        [ox + fw - sz - 1.5, oy + fh - sz - 2.5]
      ];
      for (const [px, py] of pts) {
        this.atlas.drawSprite(ctx, 'ornament_sakura_flower', px, py, sz, sz);
      }
      ctx.save();
      ctx.translate(ox - 1, oy + 48);
      ctx.rotate(-0.45);
      this.atlas.drawSprite(ctx, 'ornament_sakura_petal', -7, -7, 14, 14);
      ctx.restore();
      ctx.save();
      ctx.translate(ox + fw + 1, oy + 44);
      ctx.rotate(0.72);
      this.atlas.drawSprite(ctx, 'ornament_sakura_petal', -7, -7, 14, 14);
      ctx.restore();
    } else if (skin.id === 'starlight_whale') {
      // 4 antique brushed-gold crescent L-brackets on corners (top-left mirrored symmetrically)
      const sz = 23;
      const corners = [
        { cx: ox - 1 + sz / 2, cy: oy - 1 + sz / 2, sx: 1, sy: 1 },
        { cx: ox + fw + 1 - sz / 2, cy: oy - 1 + sz / 2, sx: -1, sy: 1 },
        { cx: ox - 1 + sz / 2, cy: oy + fh + 1 - sz / 2, sx: 1, sy: -1 },
        { cx: ox + fw + 1 - sz / 2, cy: oy + fh + 1 - sz / 2, sx: -1, sy: -1 }
      ];
      for (const c of corners) {
        ctx.save();
        ctx.translate(c.cx, c.cy);
        ctx.scale(c.sx, c.sy);
        this.atlas.drawSprite(ctx, 'ornament_whale_corner', -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
    } else if (skin.id === 'bamboo_panda') {
      // Segmented bamboo node joint rings along left, right, and bottom rails
      ctx.save();
      const sideSegs = 4;
      for (let i = 1; i < sideSegs; i++) {
        const ny = oy + 30 + ((fh - 50) * i) / sideSegs;
        for (const nx of [ox + 1, ox + fw - 10]) {
          ctx.fillStyle = '#477328';
          roundRectPath(ctx, nx, ny - 2, 9, 4.2, 2);
          ctx.fill();
          ctx.fillStyle = '#c2ec94';
          roundRectPath(ctx, nx + 1, ny - 1.2, 7, 1.5, 1);
          ctx.fill();
        }
      }
      const botSegs = 3;
      for (let i = 1; i < botSegs; i++) {
        const nx = ox + 28 + ((fw - 56) * i) / botSegs;
        const ny = oy + fh - 10;
        ctx.fillStyle = '#477328';
        roundRectPath(ctx, nx - 2, ny, 4.2, 9, 2);
        ctx.fill();
        ctx.fillStyle = '#c2ec94';
        roundRectPath(ctx, nx - 1.2, ny + 1, 1.5, 7, 1);
        ctx.fill();
      }
      ctx.restore();

      // Bottom cream braided hemp-rope X-lashed bamboo corner knots
      const ksz = 20;
      const botKnots = [
        [ox - 4, oy + fh - ksz + 3],
        [ox + fw - ksz + 4, oy + fh - ksz + 3]
      ];
      for (const [kx, ky] of botKnots) {
        this.atlas.drawSprite(ctx, 'ornament_panda_knot', kx, ky, ksz, ksz);
      }
    }
  }

  /**
   * Draw the active skin's scalloped awning and sitting animal mascot cleanly aligned to the board top.
   * Also stamps foreground top corner studs/knots that sit right beneath the awning rim.
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} skin
   * @param {number} frameX
   * @param {number} frameY
   * @param {number} frameW
   */
  drawSkinAwning(ctx, skin, frameX, frameY, frameW) {
    if (skin.id === 'sakura_cat' && this.atlas.has('skin_awning_sakura_cat')) {
      const f = this.atlas.frames['skin_awning_sakura_cat'];
      const dw = frameW + 8;
      const dh = Math.round(dw * (f.h / f.w));
      const ax = frameX - 4;
      const ay = frameY + 25 - dh;
      this.atlas.drawSprite(ctx, 'skin_awning_sakura_cat', ax, ay, dw, dh);
      // Top-left & top-right golden 5-petal sakura studs peeking right below the pink awning scallops
      const sz = 14;
      this.atlas.drawSprite(ctx, 'ornament_sakura_flower', frameX + 1.5, frameY + 20, sz, sz);
      this.atlas.drawSprite(ctx, 'ornament_sakura_flower', frameX + frameW - sz - 1.5, frameY + 20, sz, sz);
      return;
    }
    if (skin.id === 'starlight_whale' && this.atlas.has('skin_awning_starlight_whale')) {
      const f = this.atlas.frames['skin_awning_starlight_whale'];
      const dw = frameW - 10;
      const dh = Math.round(dw * (f.h / f.w));
      const ax = frameX + 5;
      const ay = frameY + 25 - dh;
      this.atlas.drawSprite(ctx, 'skin_awning_starlight_whale', ax, ay, dw, dh);
      return;
    }
    if (skin.id === 'bamboo_panda' && this.atlas.has('skin_awning_bamboo_panda')) {
      const f = this.atlas.frames['skin_awning_bamboo_panda'];
      const dw = frameW + 8;
      const dh = Math.round(dw * (f.h / f.w));
      const ax = frameX - 4;
      const ay = frameY + 26 - dh;
      this.atlas.drawSprite(ctx, 'skin_awning_bamboo_panda', ax, ay, dw, dh);
      // Top-left & top-right hemp-rope X-knots lashing the bamboo roof to the side poles
      const ksz = 18;
      this.atlas.drawSprite(ctx, 'ornament_panda_knot', frameX - 4, frameY + 16, ksz, ksz);
      this.atlas.drawSprite(ctx, 'ornament_panda_knot', frameX + frameW - ksz + 4, frameY + 16, ksz, ksz);
      return;
    }

    if (skin.id === 'warm_wood' && this.atlas.has('skin_awning_warm_wood')) {
      const f = this.atlas.frames['skin_awning_warm_wood'];
      const dw = frameW + 4;
      const dh = Math.round(dw * (f.h / f.w));
      const ax = frameX - 2;
      const ay = frameY + 28 - dh;
      this.atlas.drawSprite(ctx, 'skin_awning_warm_wood', ax, ay, dw, dh);
      // Humble antique-brass round pin studs nestled cleanly below the scalloped awning corners
      this.drawBrassPinStud(ctx, frameX + 7.5, frameY + 32.5);
      this.drawBrassPinStud(ctx, frameX + frameW - 7.5, frameY + 32.5);
      return;
    }

    if (this.atlas.has('awning_strip_red_cream')) {
      this.atlas.drawSprite(ctx, 'awning_strip_red_cream', frameX + 12, frameY - 7, frameW - 24, 34);
    } else {
      this.drawFallbackAwning(ctx, frameX + 14, frameY - 6, frameW - 28, 28, 11);
    }
  }

  /**
   * Compute 1:1 un-squashed anchor rect for the active skin's live mascot perched on top of the awning.
   * @param {SkinDef} skin
   * @returns {{ cx: number; baseY: number; size: number } | null}
   */
  getMascotAnchor(skin) {
    if (skin.id === 'warm_wood') return null;
    const { frameX, frameY, frameW } = this.board;
    const baseSize = this.logicalH < 700 ? 72 : 86;
    const size = Math.min(baseSize, Math.max(64, Math.round(frameW * 0.245)));
    if (skin.id === 'sakura_cat') {
      return { cx: frameX + frameW * 0.50, baseY: frameY - 12, size };
    }
    if (skin.id === 'starlight_whale') {
      return { cx: frameX + frameW * 0.44, baseY: frameY - 10, size: Math.round(size * 1.04) };
    }
    if (skin.id === 'bamboo_panda') {
      return { cx: frameX + frameW * 0.44, baseY: frameY - 4, size: Math.round(size * 1.02) };
    }
    return null;
  }

  /**
   * Spawn thematic floating emotion particles (hearts / stars / droplets / petals / leaves / notes)
   * directly above the live mascot. Uses pure Canvas 2D paths (zero shadowBlur / radialGradient).
   * @param {string} skinId
   * @param {'push' | 'combo' | 'pet' | 'win' | 'fail'} mode
   * @param {number} count
   */
  spawnMascotFx(skinId, mode, count) {
    const anchor = this.getMascotAnchor(this.getSkin());
    if (!anchor) return;
    const originX = anchor.cx;
    const originY = anchor.baseY - anchor.size * 0.90;
    /** @type {('heart' | 'star' | 'note' | 'drop' | 'leaf')[]} */
    const kinds = mode === 'pet'
      ? (skinId === 'starlight_whale' ? ['heart', 'star', 'drop'] : ['heart', 'note', 'heart'])
      : mode === 'fail'
      ? ['heart']
      : skinId === 'sakura_cat'
      ? ['heart', 'leaf', 'star']
      : skinId === 'starlight_whale'
      ? ['star', 'drop', 'star']
      : ['leaf', 'note', 'star'];
    const colors = skinId === 'sakura_cat'
      ? ['#ff7aa2', '#ffb6cc', '#ffd966']
      : skinId === 'starlight_whale'
      ? ['#ffd966', '#7fd4ff', '#ff94b8']
      : ['#74c958', '#ffd966', '#ff85a8'];

    for (let i = 0; i < count; i++) {
      if (this.mascot.fx.length >= 24) this.mascot.fx.shift();
      const side = (i % 2 === 0 ? -1 : 1);
      const spread = side * (16 + Math.floor(i / 2) * 11 + Math.random() * 8);
      this.mascot.fx.push({
        x: originX + spread,
        y: originY + (Math.random() - 0.5) * 10,
        vx: spread * 0.85 + (Math.random() - 0.5) * 14,
        vy: -(34 + Math.random() * 24),
        kind: kinds[i % kinds.length],
        age: 0,
        life: 0.85 + Math.random() * 0.45,
        size: 5.5 + Math.random() * 3.0,
        color: colors[i % colors.length],
        rot: (Math.random() - 0.5) * 0.6
      });
    }
  }

  /**
   * React when the player pushes a domino: mascot perks up attentively toward the starting column.
   * @param {number} cellIndex
   * @param {number} nowMs
   */
  onMascotPushStart(cellIndex, nowMs) {
    const skin = this.getSkin();
    if (skin.id === 'warm_wood') return;
    const { W } = this.engine.currentLevel();
    const col = cellIndex % W;
    this.mascot.pose = 'watch';
    this.mascot.poseUntilMs = nowMs + 1600;
    this.mascot.springStartMs = nowMs;
    this.mascot.springStrength = 0.20;
    this.mascot.lookTargetX = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;
    this.spawnMascotFx(skin.id, 'push', 2);
  }

  /**
   * React live during a falling cascade: tracks active domino column and cheers on combo milestones.
   * Returns true when a combo milestone mascot voice chime should be played.
   * @param {number} cellIndex
   * @param {number} comboN
   * @param {number} nowMs
   * @returns {boolean}
   */
  onMascotCascadeStep(cellIndex, comboN, nowMs) {
    const skin = this.getSkin();
    if (skin.id === 'warm_wood') return false;
    const { W } = this.engine.currentLevel();
    const col = cellIndex % W;
    this.mascot.lookTargetX = W > 1 ? ((col / (W - 1)) * 2 - 1) : 0;

    if (comboN >= 6) {
      const isMilestone = comboN === 6 || comboN === 14 || comboN === 26 || comboN === 42 || comboN === 65;
      if (this.mascot.pose !== 'combo' || isMilestone) {
        this.mascot.pose = 'combo';
        this.mascot.poseUntilMs = Math.max(this.mascot.poseUntilMs, nowMs + 1500);
      }
      if (isMilestone) {
        this.mascot.springStartMs = nowMs;
        this.mascot.springStrength = 0.32;
        this.spawnMascotFx(skin.id, 'combo', 4);
        if (nowMs - this.mascot.lastComboChimeMs >= 1150) {
          this.mascot.lastComboChimeMs = nowMs;
          return true;
        }
      }
    } else if (this.mascot.pose === 'idle') {
      this.mascot.pose = 'watch';
      this.mascot.poseUntilMs = nowMs + 1200;
    }
    return false;
  }

  /**
   * Celebratory victory reaction when the full painting is revealed.
   * @param {number} nowMs
   */
  onMascotWin(nowMs) {
    const skin = this.getSkin();
    if (skin.id === 'warm_wood') return;
    this.mascot.pose = 'combo';
    this.mascot.poseUntilMs = nowMs + 2800;
    this.mascot.springStartMs = nowMs;
    this.mascot.springStrength = 0.36;
    this.mascot.lookTargetX = 0;
    this.spawnMascotFx(skin.id, 'win', 7);
  }

  /**
   * Gentle comforting reaction when pushes run out before completing the painting.
   * @param {number} nowMs
   */
  onMascotFail(nowMs) {
    const skin = this.getSkin();
    if (skin.id === 'warm_wood') return;
    this.mascot.pose = 'pet';
    this.mascot.poseUntilMs = nowMs + 1400;
    this.mascot.springStartMs = nowMs;
    this.mascot.springStrength = 0.14;
    this.mascot.lookTargetX = 0;
    this.spawnMascotFx(skin.id, 'fail', 2);
  }

  /**
   * Direct player interaction: tapping/petting the mascot perched on top of the board.
   * @param {number} nowMs
   */
  triggerMascotPet(nowMs) {
    const skin = this.getSkin();
    if (skin.id === 'warm_wood') return;
    this.mascot.petCount++;
    this.mascot.pose = 'pet';
    this.mascot.poseUntilMs = nowMs + 1750;
    this.mascot.springStartMs = nowMs;
    this.mascot.springStrength = 0.34;
    this.mascot.lookTargetX = 0;
    this.spawnMascotFx(skin.id, 'pet', 5);
  }

  /**
   * Render floating thematic emotion icons above the mascot.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} dtSec
   */
  updateAndDrawMascotFx(ctx, dtSec) {
    if (this.mascot.fx.length === 0) return;
    ctx.save();
    let i = 0;
    while (i < this.mascot.fx.length) {
      const p = this.mascot.fx[i];
      p.age += dtSec;
      if (p.age >= p.life) {
        this.mascot.fx.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= Math.pow(0.25, dtSec);
      p.vy *= Math.pow(0.55, dtSec);
      const t = p.age / p.life;
      const alpha = t < 0.16 ? (t / 0.16) : Math.max(0, 1 - (t - 0.16) / 0.84);
      const sc = t < 0.22 ? (0.5 + (t / 0.22) * 0.65) : (1.15 - t * 0.25);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot + Math.sin(p.age * 5) * 0.12);
      ctx.scale(sc, sc);
      const s = p.size;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#472518';
      ctx.lineWidth = 1.1;

      if (p.kind === 'heart') {
        const r = s * 0.36;
        ctx.beginPath();
        ctx.arc(-r * 0.85, -r * 0.25, r, Math.PI * 0.82, Math.PI * 1.98);
        ctx.arc(r * 0.85, -r * 0.25, r, Math.PI * 1.02, Math.PI * 0.18);
        ctx.lineTo(0, s * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4 - Math.PI / 2;
          const rad = k % 2 === 0 ? s * 0.82 : s * 0.34;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'drop') {
        const r = s * 0.42;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.82);
        ctx.lineTo(r * 0.92, r * 0.15);
        ctx.arc(0, r * 0.30, r, -0.15, Math.PI + 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        ctx.save();
        ctx.rotate(-0.45);
        ctx.scale(s * 0.78, s * 0.38);
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.restore();
        ctx.fill();
        ctx.stroke();
      } else {
        // Cozy musical eighth note
        ctx.save();
        ctx.translate(-s * 0.18, s * 0.25);
        ctx.rotate(-0.35);
        ctx.scale(s * 0.36, s * 0.28);
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.restore();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s * 0.12, s * 0.18);
        ctx.lineTo(s * 0.12, -s * 0.72);
        ctx.lineTo(s * 0.56, -s * 0.44);
        ctx.lineTo(s * 0.46, -s * 0.18);
        ctx.stroke();
      }
      ctx.restore();
      i++;
    }
    ctx.restore();
  }

  /**
   * Draw the active themed skin's live interactive animal mascot perched on top of the awning
   * at strict 1:1 natural aspect ratio (ZERO squashing) with 60 FPS breathing, spring bounces,
   * domino-tracking gaze lean, and tap-to-pet hit box.
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} skin
   * @param {EngineSnapshot} snap
   * @param {number} nowMs
   * @param {number} dtSec
   */
  drawLiveMascot(ctx, skin, snap, nowMs, dtSec) {
    const anchor = this.getMascotAnchor(skin);
    if (!anchor) return;

    // Return smoothly to idle once timed reaction expires (unless actively cascading)
    if (this.mascot.pose !== 'idle' && nowMs >= this.mascot.poseUntilMs && !snap.busy) {
      this.mascot.pose = 'idle';
      this.mascot.lookTargetX = 0;
    }

    // Smoothly track horizontal domino gaze target
    const gazeEase = 1 - Math.exp(-8 * dtSec);
    this.mascot.lookCurrentX += (this.mascot.lookTargetX - this.mascot.lookCurrentX) * gazeEase;

    // 2-frame cel animation cadence tailored per mood (8 frames total per animal: 4 poses x 2 frames)
    const posePeriodMs = this.mascot.pose === 'combo'
      ? 175
      : (this.mascot.pose === 'watch' ? 240 : (this.mascot.pose === 'pet' ? 260 : 680));
    const celIdx = Math.floor(Math.max(0, nowMs) / posePeriodMs) % 2;
    const spName = `mascot_${skin.id}_${this.mascot.pose}_${celIdx}`;
    const spAlt = `mascot_${skin.id}_${this.mascot.pose}_0`;
    const fallbackName = `mascot_${skin.id}_idle_0`;
    const activeSp = this.atlas.has(spName)
      ? spName
      : (this.atlas.has(spAlt) ? spAlt : (this.atlas.has(fallbackName) ? fallbackName : null));
    if (!activeSp) return;

    // 1) Gentle living idle motion tailored to each animal
    const breath = Math.sin(nowMs * 0.0028);
    let sx = 1 + breath * 0.020;
    let sy = 1 - breath * 0.022;
    let offsetY = 0;
    let rot = this.mascot.lookCurrentX * 0.065;

    if (skin.id === 'starlight_whale') {
      // Dreamy buoyant levitation float above the starry awning
      offsetY = Math.sin(nowMs * 0.0024) * 2.6 - 1.5;
      rot += Math.sin(nowMs * 0.0018) * 0.032;
    } else if (skin.id === 'bamboo_panda') {
      // Cozy gentle side-to-side panda sway
      rot += Math.sin(nowMs * 0.0022) * 0.028;
    }

    // 2) Tactile damped spring squash-and-stretch + hop on push / combo / pet / win
    const springElapsed = (nowMs - this.mascot.springStartMs) / 1000;
    if (springElapsed >= 0 && springElapsed < 0.72 && this.mascot.springStrength > 0) {
      const decay = Math.exp(-6.2 * springElapsed);
      const osc = Math.sin(springElapsed * 17.5);
      const amp = this.mascot.springStrength * decay;
      sx += -osc * amp * 0.42;
      sy += osc * amp * 0.48;
      if (this.mascot.pose === 'combo' || this.mascot.pose === 'pet') {
        offsetY -= Math.max(0, Math.sin(Math.min(1, springElapsed * 2.6) * Math.PI)) * (anchor.size * 0.14 * this.mascot.springStrength * 3.0);
      }
    }

    // 3) Extra joyful rhythm bounce during victory cheer
    if (this.mascot.pose === 'combo' && snap.ended === 'won' && nowMs < this.mascot.poseUntilMs) {
      const hop = Math.abs(Math.sin(nowMs * 0.0095));
      offsetY -= hop * 5.5;
      rot += Math.sin(nowMs * 0.0095) * 0.055;
    }

    const sz = anchor.size;
    // Baseline inside the 160x160 sprite sits at y = 154/160 = 0.9625
    const pivotX = anchor.cx + this.mascot.lookCurrentX * 4;
    const pivotY = anchor.baseY + offsetY;

    ctx.save();
    // Subtle grounded contact shadow beneath mascot on the awning roof (universal arc+scale, zero ctx.ellipse)
    const shadowScale = Math.max(0.68, 1 + offsetY * 0.028);
    ctx.save();
    ctx.fillStyle = 'rgba(32, 18, 28, 0.22)';
    ctx.translate(pivotX, anchor.baseY + 1.5);
    ctx.scale(sz * 0.30 * shadowScale, sz * 0.065 * shadowScale);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Draw sprite anchored strictly at bottom baseline with exact 1:1 natural aspect ratio
    ctx.translate(pivotX, pivotY);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    this.atlas.drawSprite(ctx, activeSp, -sz * 0.5, -sz * 0.9625, sz, sz);
    ctx.restore();

    // Draw thematic floating emotion particles (hearts / stars / petals / leaves / drops)
    this.updateAndDrawMascotFx(ctx, dtSec);

    // Register interactive pettable hit box whenever no modal overlay is covering the board
    if (this.overlay === 'none') {
      const hitW = sz * 0.92;
      const hitH = sz * 0.88;
      this.hitBoxes.push({
        id: 'pet_mascot',
        x: anchor.cx - hitW * 0.5,
        y: anchor.baseY - hitH,
        w: hitW,
        h: hitH
      });
    }
  }

  /**
   * Procedural fallback awning when spritesheet hasn't loaded yet.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} count
   */
  drawFallbackAwning(ctx, x, y, w, h, count) {
    const sw = w / count;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const sx = x + i * sw;
      ctx.fillStyle = i % 2 === 0 ? '#c44237' : '#f4dec0';
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + sw, y);
      ctx.lineTo(sx + sw, y + h - sw * 0.4);
      ctx.arc(sx + sw / 2, y + h - sw * 0.4, sw / 2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#472414';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Master per-frame render entry.
   * @param {number} nowMs
   * @param {number} dtSec
   */
  render(nowMs, dtSec) {
    this.particles.update(dtSec);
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

    // Physical backdrop
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#262b4f';
    ctx.fillRect(0, 0, this.vp.width, this.vp.height);

    // Logical transform
    ctx.save();
    ctx.translate(this.offsetX, 0);
    ctx.scale(this.scale, this.scale);

    // Shared AI fairytale night village background across every screen
    this.atlas.drawBgCover(ctx, this.logicalW, this.logicalH);

    if (this.screen === 'splash') {
      this.drawSplashScreen(ctx, nowMs);
    } else if (this.screen === 'select') {
      this.drawLevelSelectScreen(ctx, skin);
      this.drawComplianceFooter(ctx);
    } else {
      this.dominoCache.ensure(this.board.cellSize, dpr * this.scale, skin, this.atlas);
      this.ensureTableCache(skin);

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
        ctx.drawImage(
          /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.tableCache)),
          this.board.frameX - TABLE_SIDE_OVER,
          this.board.frameY - TABLE_TOP_OVER,
          this.board.frameW + TABLE_SIDE_OVER * 2,
          this.board.frameH + TABLE_TOP_OVER + TABLE_BOT_OVER
        );
      }

      // ===== LAYER 1: SETTLED PIXEL-ART TILES OR FUSED HD MASTERPIECE =====
      if (this.winWaveStartMs > 0 && nowMs >= this.winWaveStartMs) {
        this.drawWinRippleTiles(ctx, snap, nowMs, skin);
      } else if (this.winFusionComplete && this.isHdMode(snap.level)) {
        this.drawTableWinBackdrop(ctx, skin, 1);
        const pad = this.ensureFusedCache(snap.level);
        if (this.fusedCache) {
          const { W, H } = snap.level;
          const { gridX, gridY, cellSize, gap } = this.board;
          const step = cellSize + gap;
          const fw = W * step + pad * 2;
          const fh = H * step + pad * 2;
          const cx = gridX - gap * 0.5 + (W * step) * 0.5;
          const cy = gridY - gap * 0.5 + (H * step) * 0.5 + 5;
          const sc = 0.94;
          ctx.drawImage(
            /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.fusedCache)),
            cx - (fw * sc) * 0.5,
            cy - (fh * sc) * 0.5,
            fw * sc,
            fh * sc
          );
        }
      } else if (this.settledCache) {
        const { W, H } = snap.level;
        const { gridX, gridY, cellSize, gap } = this.board;
        ctx.drawImage(
          /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.settledCache)),
          gridX,
          gridY,
          W * cellSize + (W - 1) * gap,
          H * cellSize + (H - 1) * gap
        );
      }

      // ===== LAYER 2: STANDING PRE-BAKED DOMINOES =====
      this.drawStandingDominoes(ctx, snap, nowMs);

      // ===== LAYER 3: FALLING ANIMS + SWIPE PREVIEW + PARTICLES =====
      this.drawFallingAnims(ctx, nowMs);
      this.drawSwipePreview(ctx, snap);
      this.drawGuideHand(ctx, snap, nowMs);
      this.particles.draw(ctx);
      this.drawLiveMascot(ctx, skin, snap, nowMs, dtSec);

      ctx.restore();

      // ===== LAYER 4: HUD, INLINE PANELS & COMBO =====
      this.drawTopHud(ctx, snap, skin);
      this.drawComboBanner(ctx, nowMs);

      if (snap.ended === 'playing') {
        this.drawBottomToolbar(ctx, snap, skin, nowMs);
      } else if (snap.ended === 'won') {
        this.drawWinPanel(ctx, snap, skin);
      } else {
        this.drawFailPanel(ctx, snap, skin);
      }

      this.drawComplianceFooter(ctx);
    }

    // Active full-canvas modal overlays
    if (this.overlay === 'leaderboard') this.drawLeaderboardOverlay(ctx, skin);
    else if (this.overlay === 'skins') this.drawSkinsOverlay(ctx, skin, nowMs);
    else if (this.overlay === 'collage') this.drawCollageOverlay(ctx, skin);
    else if (this.overlay === 'info') this.drawInfoOverlay(ctx, skin);

    this.drawToast(ctx, nowMs);
    ctx.restore();
  }

  // =========================================================================
  // SCREEN 01: STARTUP SHOWCASE SPLASH (Heart Hero + Bursting Flying Paintings)
  // =========================================================================
  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} nowMs
   */
  drawSplashScreen(ctx, nowMs) {
    const safeTop = Math.max(8, Math.round(this.vp.safeTop / this.scale));
    const safeBot = Math.max(8, Math.round(this.vp.safeBottom / this.scale));
    const elapsed = this.splashStartMs >= 0 ? Math.max(0, nowMs - this.splashStartMs) : 520;
    const progress = this.splashStartMs >= 0
      ? Math.min(1, Math.max(0.18, elapsed / SPLASH_DURATION_MS))
      : 0.78;

    // Smooth outward flying-burst progress (already 74% expanded on frame 1, gliding out to 100%)
    const burstRaw = Math.min(1, elapsed / 720);
    const burstT = 0.74 + 0.26 * (1 - Math.pow(1 - burstRaw, 3));
    const cx = this.logicalW / 2;

    // Adaptive vertical anchors across both compact (640px) and tall iPhone (780-844px) screens
    const titleY = Math.max(safeTop + 52, Math.round(this.logicalH * 0.135));
    const barY = this.logicalH - safeBot - 102;
    const heroCy = Math.round((titleY + 52 + barY - 22) * 0.5);

    // -----------------------------------------------------------------------
    // 1) HERO CENTER AURA + FLYING-OUT PAINTINGS BURSTING FROM BEHIND "爱心"
    // -----------------------------------------------------------------------
    // Soft warm layered starlight glow behind center artwork (zero shadowBlur / radialGradient)
    ctx.save();
    for (const ring of [
      { rad: 158, col: 'rgba(255, 214, 150, 0.06)' },
      { rad: 120, col: 'rgba(255, 178, 178, 0.10)' },
      { rad: 86, col: 'rgba(255, 224, 168, 0.15)' }
    ]) {
      ctx.fillStyle = ring.col;
      ctx.beginPath();
      ctx.arc(cx, heroCy, ring.rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6 vibrant pixel paintings soaring freely outward toward & past the screen edges (no connecting lines!)
    const flyers = [
      { lvIdx: 0,  dx: -136, dy: -128, w: 80, h: 88, rot: -20, phase: 0.4 }, // 小花 (top-left)
      { lvIdx: 4,  dx: 138,  dy: -124, w: 82, h: 90, rot: 19,  phase: 1.5 }, // 蝴蝶 (top-right)
      { lvIdx: 3,  dx: -168, dy: 2,    w: 84, h: 92, rot: -14, phase: 2.3 }, // 小猫 (bursting out left edge)
      { lvIdx: 6,  dx: 168,  dy: 6,    w: 84, h: 92, rot: 15,  phase: 3.1 }, // 草莓 (bursting out right edge)
      { lvIdx: 9,  dx: -126, dy: 132,  w: 80, h: 88, rot: -16, phase: 4.2 }, // 热气球 (bottom-left)
      { lvIdx: 14, dx: 128,  dy: 128,  w: 82, h: 90, rot: 16,  phase: 5.0 }  // 彩虹云 (bottom-right)
    ];

    // Render each flying painting card cleanly with soft ambient drop shadow
    for (const f of flyers) {
      const lv = this.engine.levels[f.lvIdx] || this.engine.levels[0];
      const bob = Math.sin(nowMs * 0.0022 + f.phase) * 3.5;
      const fx = cx + f.dx * burstT;
      const fy = heroCy + f.dy * burstT + bob;
      const sc = 0.88 + 0.12 * burstT;

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(((f.rot + Math.sin(nowMs * 0.0018 + f.phase) * 1.4) * Math.PI) / 180);
      ctx.scale(sc, sc);

      const cw = f.w;
      const ch = f.h;
      ctx.fillStyle = 'rgba(14, 14, 34, 0.30)';
      roundRectPath(ctx, -cw / 2 + 2, -ch / 2 + 6, cw, ch, 12);
      ctx.fill();
      const sp = this.atlas.has('card_level_cleared') ? 'card_level_cleared' : 'card_level_gold';
      if (!this.atlas.drawSprite(ctx, sp, -cw / 2, -ch / 2, cw, ch)) {
        ctx.fillStyle = '#fdf6ea';
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 10);
        ctx.fill();
      }
      this.drawMiniArt(ctx, lv, -cw / 2 + 10, -ch / 2 + 10, cw - 20, ch - 30);
      ctx.fillStyle = '#5c381c';
      ctx.font = fontSpec(9.5, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(lv.def.name, 0, ch / 2 - 7);
      ctx.restore();
    }

    // -----------------------------------------------------------------------
    // 2) CENTRAL HERO MASTERPIECE: "爱心" (Level 2) IN GLEAMING GOLD FRAME
    // -----------------------------------------------------------------------
    const heartLv = this.engine.levels[1] || this.engine.levels[0];
    const heroBob = Math.sin(nowMs * 0.0026) * 3.5;
    const hw = 148;
    const hh = 160;

    ctx.save();
    ctx.translate(cx, heroCy + heroBob);
    ctx.rotate((Math.sin(nowMs * 0.0015) * 1.4 * Math.PI) / 180);

    // Warm soft shadow cushion behind hero gold frame
    ctx.fillStyle = 'rgba(20, 14, 38, 0.36)';
    roundRectPath(ctx, -hw / 2 + 3, -hh / 2 + 9, hw, hh, 18);
    ctx.fill();

    if (!this.atlas.drawSprite(ctx, 'card_level_gold', -hw / 2, -hh / 2, hw, hh)) {
      ctx.fillStyle = '#f5cc58';
      roundRectPath(ctx, -hw / 2, -hh / 2, hw, hh, 16);
      ctx.fill();
      ctx.fillStyle = '#92a878';
      roundRectPath(ctx, -hw / 2 + 12, -hh / 2 + 12, hw - 24, hh - 46, 10);
      ctx.fill();
    }

    // Big crisp HD "爱心" painting centered inside the golden hero frame
    this.drawMiniArt(ctx, heartLv, -hw / 2 + 16, -hh / 2 + 15, hw - 32, hh - 52);

    // Gleaming AI gold star crest at top-right corner of the hero Heart frame
    this.atlas.drawSprite(ctx, 'icon_star_gold', hw / 2 - 22, -hh / 2 - 6, 26, 26);

    // Hero painting nameplate centered cleanly inside the bottom gilded ribbon
    ctx.fillStyle = '#5c2d08';
    ctx.font = fontSpec(13.5, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(heartLv.def.name, 0, hh / 2 - 20);
    ctx.restore();

    // Twinkling starlight sprites & warm sparkle motes around the bursting collage
    const stars = [
      { x: cx - 84, y: heroCy - 72, sz: 16, ph: 0.2 },
      { x: cx + 88, y: heroCy - 66, sz: 14, ph: 1.7 },
      { x: cx - 88, y: heroCy + 64, sz: 13, ph: 2.9 },
      { x: cx + 84, y: heroCy + 68, sz: 15, ph: 4.1 }
    ];
    for (const st of stars) {
      const pulse = 0.85 + 0.18 * Math.sin(nowMs * 0.004 + st.ph);
      const sz = st.sz * pulse;
      this.atlas.drawSprite(ctx, 'icon_star_gold', st.x - sz / 2, st.y - sz / 2, sz, sz);
    }

    // -----------------------------------------------------------------------
    // 3) TOP FLOATING STORYBOOK GAME TITLE (NO WOODEN PLANK BACKGROUND!)
    // -----------------------------------------------------------------------
    const titleChars = Array.from(GAME_TITLE); // ['推','倒','一','幅','画']
    const charStep = 44;
    const totalTitleW = (titleChars.length - 1) * charStep;
    const tilts = [-4.5, 3.0, -2.0, 3.2, -3.5];
    const yOffs = [2, -3, 1, -2.5, 2];

    // Soft glowing starlight ribbon behind floating title
    ctx.save();
    ctx.fillStyle = 'rgba(255, 224, 152, 0.14)';
    roundRectPath(ctx, cx - 122, titleY - 26, 244, 52, 26);
    ctx.fill();
    ctx.restore();

    // Playful bouncing sculpted 3D rounded fairytale characters
    for (let i = 0; i < titleChars.length; i++) {
      const ch = titleChars[i];
      const tx = cx - totalTitleW / 2 + i * charStep;
      const ty = titleY + yOffs[i] + Math.sin(nowMs * 0.003 + i * 0.7) * 1.8;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate((tilts[i] * Math.PI) / 180);
      ctx.font = fontSpec(38, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Extruded warm 3D drop shadow
      ctx.fillStyle = '#3a1a0a';
      ctx.strokeStyle = '#3a1a0a';
      ctx.lineWidth = 8.5;
      ctx.strokeText(ch, 0, 4);
      ctx.fillText(ch, 0, 4);

      // Rich chocolate-amber outer contour
      ctx.strokeStyle = '#5c2b0e';
      ctx.lineWidth = 7.2;
      ctx.strokeText(ch, 0, 0);

      // Luscious warm cream-to-honey-gold vertical gradient fill
      const tg = ctx.createLinearGradient(0, -18, 0, 18);
      tg.addColorStop(0.0, '#fffef6');
      tg.addColorStop(0.45, '#ffefc0');
      tg.addColorStop(1.0, '#ffb952');
      ctx.fillStyle = tg;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }

    // Flanking mini stars beside title
    this.atlas.drawSprite(ctx, 'icon_star_gold', cx - 126, titleY - 12, 18, 18);
    this.atlas.drawSprite(ctx, 'icon_star_gold', cx + 108, titleY - 12, 18, 18);

    // Translucent midnight frosted pill subtitle (clean, airy, zero heavy wood sign)
    const subW = 176;
    const subH = 24;
    const subY = titleY + 38;
    ctx.save();
    ctx.fillStyle = 'rgba(26, 30, 62, 0.56)';
    roundRectPath(ctx, cx - subW / 2, subY - subH / 2, subW, subH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 162, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    ctx.font = fontSpec(11, 'bold');
    drawOutlinedText(ctx, '单指多米诺 · 连锁像素画', cx, subY + 0.5, '#ffefd0', '#24274c', 2.2);

    // -----------------------------------------------------------------------
    // 4) BOTTOM LOADING BAR + CLEAN 2-LINE HEALTH GAME ADVICE + VERSION CAPTION
    // -----------------------------------------------------------------------
    const barX = 56;
    const barW = this.logicalW - 112;
    const barH = 18;
    if (!this.atlas.drawNineSlice(ctx, 'progress_bar_track', barX, barY, barW, barH, 0.4)) {
      ctx.fillStyle = '#4f2a13';
      roundRectPath(ctx, barX, barY, barW, barH, 9);
      ctx.fill();
    }
    const fillW = Math.max(16, Math.round((barW - 8) * progress));
    if (!this.atlas.drawNineSlice(ctx, 'progress_bar_fill', barX + 4, barY + 3, fillW, barH - 6, 0.35)) {
      ctx.fillStyle = '#ff9633';
      roundRectPath(ctx, barX + 4, barY + 3, fillW, barH - 6, 6);
      ctx.fill();
    }

    ctx.font = fontSpec(11, 'bold');
    drawOutlinedText(ctx, `正在摆放骨牌与颜料... ${Math.round(progress * 100)}%`, cx, barY + 29, '#e8ebff', '#23274a', 2.6);

    const adviceY1 = this.logicalH - safeBot - 39;
    const adviceY2 = this.logicalH - safeBot - 26;
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.font = fontSpec(8.8, 'bold');
    drawOutlinedText(
      ctx,
      '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
      cx,
      adviceY1,
      '#dce0f8',
      '#202446',
      2.0,
      'center'
    );
    drawOutlinedText(
      ctx,
      '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
      cx,
      adviceY2,
      '#dce0f8',
      '#202446',
      2.0,
      'center'
    );
    ctx.globalAlpha = 0.68;
    ctx.font = fontSpec(8.8, 'bold');
    drawOutlinedText(ctx, `v${GAME_VERSION} · 点击屏幕直接进入`, cx, this.logicalH - safeBot - 10, '#cfd4f2', '#202446', 2.0);
    ctx.restore();

    this.hitBoxes.push({ id: 'skip_splash', x: 0, y: 0, w: this.logicalW, h: this.logicalH });
  }

  // =========================================================================
  // REUSABLE FAIRYTALE WOOD UI PRIMITIVES (Atlas-Driven + Fallbacks)
  // =========================================================================
  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string} title
   * @param {string} [subtitle]
   */
  /**
   * Render plain or outlined single-line text where every `★` token is rendered with the
   * AI-generated `icon_star_gold` sprite at exact optical font height.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @param {number} fontSize
   * @param {string} fill
   * @param {CanvasTextAlign} [align='left']
   * @param {{ stroke?: string; lineWidth?: number; weight?: 'bold' | '900' | 'normal' }} [opts]
   */
  drawRichText(ctx, text, x, y, fontSize, fill, align = 'left', opts = {}) {
    const { stroke, lineWidth = 0, weight = 'bold' } = opts;
    ctx.save();
    ctx.font = fontSpec(fontSize, weight);
    if (!text.includes('★') || !this.atlas.has('icon_star_gold')) {
      if (stroke && lineWidth > 0) {
        drawOutlinedText(ctx, text, x, y, fill, stroke, lineWidth, align);
      } else {
        ctx.fillStyle = fill;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y);
      }
      ctx.restore();
      return;
    }

    const parts = text.split('★');
    const starSz = Math.max(10, Math.round(fontSize * 1.18));
    const pad = 1.5;
    let totalW = 0;
    /** @type {number[]} */
    const partWidths = [];
    for (let i = 0; i < parts.length; i++) {
      const pw = parts[i] ? ctx.measureText(parts[i]).width : 0;
      partWidths.push(pw);
      totalW += pw;
      if (i < parts.length - 1) totalW += starSz + pad * 2;
    }

    let curX = align === 'center' ? x - totalW / 2 : (align === 'right' ? x - totalW : x);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      if (seg) {
        if (stroke && lineWidth > 0) {
          drawOutlinedText(ctx, seg, curX, y, fill, stroke, lineWidth, 'left');
        } else {
          ctx.fillStyle = fill;
          ctx.fillText(seg, curX, y);
        }
        curX += partWidths[i];
      }
      if (i < parts.length - 1) {
        this.atlas.drawSprite(ctx, 'icon_star_gold', curX + pad, y - starSz / 2 - 0.5, starSz, starSz);
        curX += starSz + pad * 2;
      }
    }
    ctx.restore();
  }

  /**
   * Auto-fitting hanging wooden sign: measures text and scales font size smoothly
   * so even long level titles (e.g. "第14关 · 复古相机", "第18关 · 小企鹅") never overflow the plaque.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string} title
   * @param {string} [subtitle]
   */
  drawHangingWoodSign(ctx, x, y, w, h, title, subtitle) {
    if (!this.atlas.drawSprite(ctx, 'sign_hanging_wood', x, y - h * 0.44, w, h * 1.48)) {
      ctx.save();
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, x, y, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = '#3a1e0e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x + w / 2, y + h * 0.56);
    ctx.rotate((-2.6 * Math.PI) / 180);
    const maxInnerW = Math.max(48, w - 24);
    if (subtitle) {
      let sz = 24;
      ctx.font = fontSpec(sz, '900');
      while (sz > 15 && ctx.measureText(title).width > maxInnerW) {
        sz -= 1;
        ctx.font = fontSpec(sz, '900');
      }
      drawOutlinedText(ctx, title, 0, -7, '#fff7e6', '#3a1e0e', 4.2);
      ctx.font = fontSpec(10, 'bold');
      drawOutlinedText(ctx, subtitle, 0, 14, '#ffe1a6', '#3a1e0e', 2.4);
    } else {
      let sz = 14;
      ctx.font = fontSpec(sz, '900');
      while (sz > 10 && ctx.measureText(title).width > maxInnerW) {
        sz -= 0.5;
        ctx.font = fontSpec(sz, '900');
      }
      drawOutlinedText(ctx, title, 0, 0, '#fff7e6', '#3a1e0e', 3.0);
    }
    ctx.restore();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} r
   * @param {string} spriteName
   * @param {string} id
   * @param {string} [subLabel]
   * @param {boolean} [redDot=false]
   */
  drawWoodCircleBtn(ctx, cx, cy, r, spriteName, id, subLabel, redDot = false) {
    const size = r * 2 + 4;
    if (!this.atlas.drawSprite(ctx, spriteName, cx - size / 2, cy - size / 2 + 1, size, size * 1.05)) {
      ctx.save();
      ctx.fillStyle = '#8b512c';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a1e0e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    if (redDot) {
      if (!this.atlas.drawSprite(ctx, 'badge_red_dot', cx + r - 9, cy - r - 3, 13, 13)) {
        ctx.save();
        ctx.fillStyle = '#e63329';
        ctx.beginPath();
        ctx.arc(cx + r - 3, cy - r + 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    if (subLabel) {
      ctx.font = fontSpec(9, 'bold');
      drawOutlinedText(ctx, subLabel, cx, cy + r + 8, '#e8e2ff', '#25294c', 2.2);
    }
    this.hitBoxes.push({ id, x: cx - r - 2, y: cy - r - 2, w: r * 2 + 4, h: r * 2 + (subLabel ? 14 : 4) });
  }

  /**
   * Seamless vector wooden capsule button strictly synced to `design/ui-screens/00_style_reference.jpeg`.
   * Drawn as a single continuous stadium path so semicircular end caps NEVER show 9-slice seams
   * at any width, height, or DPR, and the top-left corner specular highlight never stretches.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {'wood' | 'orange' | 'green'} variant
   * @param {boolean} disabled
   */
  drawStorybookPill(ctx, x, y, w, h, variant, disabled) {
    const isDis = disabled && variant !== 'green';
    const pal = variant === 'orange' && !isDis
      ? {
          out: '#4a1e08',
          lipTop: '#b04e10', lipBot: '#863506', crease: '#752c04',
          top: '#f7a542', upper: '#ee8b28', mid: '#e2761a', bot: '#d16310',
          rimTop: '#ffd58c', rimBot: 'rgba(130, 48, 6, 0.34)',
          spec: 'rgba(255, 246, 214, 0.44)'
        }
      : variant === 'green'
      ? {
          out: '#1b3d20',
          lipTop: '#2e6b37', lipBot: '#204e26', crease: '#1b4220',
          top: '#6cbd71', upper: '#55a95c', mid: '#47964e', bot: '#3a8241',
          rimTop: '#a9e8ad', rimBot: 'rgba(24, 68, 30, 0.34)',
          spec: 'rgba(234, 255, 236, 0.38)'
        }
      : isDis
      ? {
          out: '#352922',
          lipTop: '#52443b', lipBot: '#3f342d', crease: '#382d27',
          top: '#8a786b', upper: '#7d6b5f', mid: '#716054', bot: '#645449',
          rimTop: '#afa094', rimBot: 'rgba(48, 36, 30, 0.32)',
          spec: 'rgba(242, 234, 224, 0.20)'
        }
      : {
          // Exact RGB-sampled palette from design/ui-screens/00_style_reference.jpeg ("撤销 / 提示 3 / 重摆")
          out: '#3e1d13',
          lipTop: '#713a2a', lipBot: '#5c2c1e', crease: '#5e291a',
          top: '#a56748', upper: '#a06243', mid: '#975b40', bot: '#8a503a',
          rimTop: '#c28a68', rimBot: 'rgba(72, 30, 18, 0.34)',
          spec: 'rgba(255, 224, 196, 0.36)'
        };

    const r = Math.min(w / 2, h / 2);
    const lip = Math.max(2.6, Math.min(4.2, h * 0.105));
    const faceH = Math.max(12, h - lip);
    const faceR = Math.min(w / 2, faceH / 2);

    ctx.save();
    // 1) Soft grounded ambient shadow beneath the wooden pill
    ctx.fillStyle = 'rgba(18, 16, 40, 0.34)';
    roundRectPath(ctx, x + 0.5, y + 3.2, w - 1, h, r);
    ctx.fill();

    // 2) Full 3D wooden underside bevel body (encased within the outer pill contour)
    const lipG = ctx.createLinearGradient(0, y + faceH - 2, 0, y + h);
    lipG.addColorStop(0, pal.lipTop);
    lipG.addColorStop(1, pal.lipBot);
    ctx.fillStyle = lipG;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // Subtle dark crease right beneath the raised top cushion face (exact ref_buttons detail)
    ctx.fillStyle = pal.crease;
    roundRectPath(ctx, x + 0.8, y + 1.2, w - 1.6, faceH + 0.8, faceR);
    ctx.fill();

    // 3) Raised silky-matte cushion top face (one seamless stadium path — ZERO splice seams!)
    const faceG = ctx.createLinearGradient(0, y, 0, y + faceH);
    faceG.addColorStop(0.00, pal.top);
    faceG.addColorStop(0.24, pal.upper);
    faceG.addColorStop(0.64, pal.mid);
    faceG.addColorStop(1.00, pal.bot);
    ctx.fillStyle = faceG;
    roundRectPath(ctx, x + 0.6, y + 0.5, w - 1.2, faceH - 0.5, faceR);
    ctx.fill();

    // 4) Clipped interior craftsmanship: continuous warm upper bevel rim + delicate top-left corner specular
    ctx.save();
    roundRectPath(ctx, x + 1.2, y + 1.1, w - 2.4, faceH - 1.7, Math.max(2, faceR - 0.8));
    ctx.clip();

    // Warm upper inner bevel rim curving smoothly around top & shoulders (sampled #c28a68 from ref)
    ctx.strokeStyle = pal.rimTop;
    ctx.lineWidth = Math.max(1.5, Math.min(2.1, faceH * 0.052));
    roundRectPath(ctx, x + 2.0, y + 2.0, w - 4.0, faceH - 1.2, Math.max(2, faceR - 1.6));
    ctx.stroke();

    // Soft warm underside inner rim along bottom of cushion face
    ctx.strokeStyle = pal.rimBot;
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, x + 1.6, y + 0.4, w - 3.2, faceH - 1.8, Math.max(2, faceR - 1.2));
    ctx.stroke();

    // Iconic fairytale top-left corner specular arc + tiny droplet (anchored to left semicircle so it NEVER stretches!)
    const capR = Math.max(6, faceR - 4.4);
    const capCx = x + faceR;
    const capCy = y + faceR + 0.4;
    const specW = Math.max(1.8, Math.min(2.6, faceH * 0.068));
    ctx.strokeStyle = pal.spec;
    ctx.lineWidth = specW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(capCx, capCy, capR, Math.PI * 1.16, Math.PI * 1.29);
    ctx.stroke();

    // Companion tiny glossy droplet below the left tail of the arc
    const dotAng = Math.PI * 1.07;
    ctx.fillStyle = pal.spec;
    ctx.beginPath();
    ctx.arc(capCx + Math.cos(dotAng) * capR, capCy + Math.sin(dotAng) * capR, specW * 0.42, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 5) Crisp storybook dark espresso outer outline wrapping entire button seamlessly
    ctx.strokeStyle = pal.out;
    ctx.lineWidth = 1.85;
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string} label
   * @param {string} id
   * @param {{ variant?: 'wood' | 'orange' | 'green'; iconSprite?: string; redDot?: boolean; disabled?: boolean; fontSize?: number; payload?: any }} [opts]
   */
  drawWoodBtn(ctx, x, y, w, h, label, id, opts = {}) {
    const { variant = 'wood', iconSprite, redDot = false, disabled = false, fontSize = 13, payload } = opts;

    ctx.save();
    this.drawStorybookPill(ctx, x, y, w, h, variant, disabled);

    ctx.font = fontSpec(fontSize, '900');
    const textW = ctx.measureText(label).width;
    const icSize = iconSprite ? Math.min(20, h * 0.52) : 0;
    const icGap = iconSprite ? 4 : 0;
    const totalW = icSize + icGap + textW;
    const startX = x + (w - totalW) / 2;
    const lip = Math.max(2.6, Math.min(4.2, h * 0.105));
    const cy = y + (h - lip) * 0.5 + 0.5;

    if (iconSprite) {
      this.atlas.drawSprite(ctx, iconSprite, startX, cy - icSize / 2, icSize, icSize);
    }
    const strokeCol = variant === 'orange' && !disabled ? '#4a1f06' : (variant === 'green' ? '#183d1e' : '#3e1d13');
    const textCol = disabled && variant !== 'green' ? '#ded1c4' : '#fffaf0';
    drawOutlinedText(ctx, label, startX + icSize + icGap + textW / 2, cy + 0.5, textCol, strokeCol, 2.8);

    if (redDot && !disabled) {
      if (!this.atlas.drawSprite(ctx, 'badge_red_dot', x + w - 14, y - 4, 16, 16)) {
        ctx.fillStyle = '#e63329';
        ctx.beginPath();
        ctx.arc(x + w - 6, y + 4, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    this.hitBoxes.push({ id, x, y, w, h, disabled, payload });
  }

  // =========================================================================
  // GAMEPLAY LAYERS 2–4 (Standing Dominoes, Falling, Swipe Preview, HUD)
  // =========================================================================
  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {number} nowMs
   */
  drawStandingDominoes(ctx, snap, nowMs) {
    const { W, H, present, types } = snap.level;
    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;

    /** @type {Map<number, number>} */
    const undoScale = new Map();
    this.undoAnims = this.undoAnims.filter(u => {
      const elapsed = nowMs - u.startMs - u.delayMs;
      if (elapsed < 0) {
        undoScale.set(u.cellIndex, 0.01);
        return true;
      }
      if (elapsed >= 260) return false;
      const t = elapsed / 260;
      const sc = t < 0.65 ? (0.4 + (t / 0.65) * 0.72) : (1.12 - ((t - 0.65) / 0.35) * 0.12);
      undoScale.set(u.cellIndex, sc);
      return true;
    });

    for (let i = 0; i < W * H; i++) {
      if (!present[i] || this.visualDown[i]) continue;
      const x = gridX + (i % W) * step;
      const y = gridY + Math.floor(i / W) * step;

      let sx = 1;
      let sy = 1;
      let ox = 0;
      let oy = 0;

      if (undoScale.has(i)) {
        const sc = undoScale.get(i) || 1;
        sx = sc;
        sy = sc;
      }
      if (this.dragVisual && this.dragVisual.cellIndex === i) {
        sx *= 0.94;
        sy *= 0.94;
        oy += 2;
      }
      if (this.wiggleAnim && this.wiggleAnim.cellIndex === i) {
        const el = nowMs - this.wiggleAnim.startMs;
        if (el < 300) {
          ox += Math.sin((el / 300) * Math.PI * 4) * 3;
        } else {
          this.wiggleAnim = null;
        }
      }

      if (snap.activeHint && snap.activeHint.y * W + snap.activeHint.x === i) {
        const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
        ctx.save();
        ctx.strokeStyle = `rgba(255,218,68,${0.6 + pulse * 0.4})`;
        ctx.lineWidth = 3;
        roundRectPath(ctx, x - 1, y - 1, cellSize + 2, cellSize + 2, 8);
        ctx.stroke();
        ctx.restore();
      }

      this.dominoCache.draw(ctx, types[i], x, y, sx, sy, ox, oy, 1);
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} nowMs
   */
  drawFallingAnims(ctx, nowMs) {
    if (!this.fallAnims.length) return;
    const level = this.engine.currentLevel();
    const { W } = level;
    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;

    this.fallAnims = this.fallAnims.filter(a => {
      const el = nowMs - a.startMs;
      const x = gridX + (a.cellIndex % W) * step;
      const y = gridY + Math.floor(a.cellIndex / W) * step;
      const [dy, dx] = DV[a.dir];

      const pt = Math.min(1, el / FALL_TILE_MS);
      const easeOut = 1 - Math.pow(1 - pt, 2);
      const tileScaleX = dx ? (1.3 - 0.3 * easeOut) : (0.78 + 0.22 * easeOut);
      const tileScaleY = dy ? (1.3 - 0.3 * easeOut) : (0.78 + 0.22 * easeOut);
      const overshoot = pt > 0.45 && pt < 0.85 ? 1 + Math.sin(((pt - 0.45) / 0.4) * Math.PI) * 0.08 : 1;
      const tOx = dx * cellSize * 0.35 * (1 - easeOut);
      const tOy = dy * cellSize * 0.35 * (1 - easeOut);

      ctx.save();
      ctx.globalAlpha = 0.3 + 0.7 * easeOut;
      ctx.translate(x + cellSize / 2 + tOx, y + cellSize / 2 + tOy);
      ctx.scale(tileScaleX * overshoot, tileScaleY * overshoot);
      this.drawCellTile(ctx, level, a.cellIndex, -cellSize / 2, -cellSize / 2, cellSize, 0);
      ctx.restore();

      if (el < FALL_DOMINO_MS) {
        const dt = el / FALL_DOMINO_MS;
        const domSx = dx ? Math.max(0.15, 1 - dt * 0.78) : 1;
        const domSy = dy ? Math.max(0.15, 1 - dt * 0.78) : 1;
        this.dominoCache.draw(
          ctx,
          a.tp,
          x,
          y,
          domSx,
          domSy,
          dx * cellSize * 0.42 * dt,
          dy * cellSize * 0.42 * dt,
          1 - dt
        );
      }

      if (el >= FALL_TILE_MS) {
        this.stampSettledTile(a.cellIndex);
        return false;
      }
      return true;
    });
  }

  /**
   * Victory animation:
   * - HD mode (Scheme B): diagonal golden wave melts gaps into seamless 2x2 masterpiece + gallery mat + gloss sweep.
   * - Legacy 1x1 mode: classic diagonal ripple bounce.
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {number} nowMs
   * @param {SkinDef} skin
   */
  drawWinRippleTiles(ctx, snap, nowMs, skin) {
    const level = snap.level;
    const { W, H, present, colors } = level;
    const { gridX, gridY, cellSize, gap, frameX, frameY, frameW, frameH } = this.board;
    const step = cellSize + gap;
    const el = nowMs - this.winWaveStartMs;

    if (this.isHdMode(level)) {
      const waveStepMs = 30;
      const cellFusionMs = 320;
      const maxDiag = (W - 1) + (H - 1);
      const cellsDoneMs = maxDiag * waveStepMs + cellFusionMs; // ~740ms for 8x8
      const totalMs = cellsDoneMs + 480; // ~1220ms including final gloss sheen

      // 1) Gently fade in warm gallery felt mat over recessed empty slots
      const bgT = Math.max(0, Math.min(1, el / 520));
      const bgEase = 1 - Math.pow(1 - bgT, 3);
      this.drawTableWinBackdrop(ctx, skin, bgEase);

      // 2) Pre-bake & smoothly cross-fade unified storybook outline + fused painting
      const pad = this.ensureFusedCache(level);
      const fw = W * step + pad * 2;
      const fh = H * step + pad * 2;
      const settleT = Math.max(0, Math.min(1, (el - (cellsDoneMs - 40)) / 320));
      const settleEase = 1 - Math.pow(1 - settleT, 3);
      const sc = 1 - 0.06 * settleEase;
      const cx = gridX - gap * 0.5 + (W * step) * 0.5;
      const cy = gridY - gap * 0.5 + (H * step) * 0.5 + 5 * settleEase;
      const outlineAlpha = Math.max(0, Math.min(1, (el - cellsDoneMs * 0.48) / 320));
      if (outlineAlpha > 0.01 && this.fusedCache) {
        ctx.save();
        ctx.globalAlpha = outlineAlpha;
        ctx.drawImage(
          /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.fusedCache)),
          cx - (fw * sc) * 0.5,
          cy - (fh * sc) * 0.5,
          fw * sc,
          fh * sc
        );
        ctx.restore();
      }

      // 3) Diagonal wave: close gaps (fusionT: 0 -> 1), elastic pop & warm golden wave flash
      const cellFadeOut = Math.max(0, Math.min(1, 1 - (el - (cellsDoneMs - 80)) / 180));
      if (cellFadeOut > 0.01) {
        for (let i = 0; i < W * H; i++) {
          if (!present[i] || !this.visualDown[i]) continue;
          const gx = i % W;
          const gy = Math.floor(i / W);
          const delay = (gx + gy) * waveStepMs;
          const local = el - delay;
          const cellT = Math.max(0, Math.min(1, local / cellFusionMs));
          const fusionT = 1 - Math.pow(1 - cellT, 3);
          const pop = (local > 0 && local < cellFusionMs)
            ? 1 + Math.sin(cellT * Math.PI) * 0.09
            : 1;
          const x = gridX + gx * step;
          const y = gridY + gy * step;

          ctx.save();
          ctx.globalAlpha = cellFadeOut;
          ctx.translate(x + cellSize / 2, y + cellSize / 2);
          ctx.scale(pop, pop);
          this.drawCellTile(ctx, level, i, -cellSize / 2, -cellSize / 2, cellSize, fusionT);

          // Warm golden-white shimmer crest passing across filled sub-pixels
          if (local > 0 && local < cellFusionMs) {
            const flash = Math.sin(cellT * Math.PI) * 0.42;
            if (flash > 0.02) {
              const expand = gap * fusionT;
              const bw = cellSize + expand;
              const bh = cellSize + expand;
              const halfW = bw * 0.5;
              const halfH = bh * 0.5;
              const bx = -bw * 0.5;
              const by = -bh * 0.5;
              const baseX = gx * 2;
              const baseY = gy * 2;
              ctx.fillStyle = `rgba(255, 250, 214, ${flash.toFixed(3)})`;
              for (let dy = 0; dy < 2; dy++) {
                for (let dx = 0; dx < 2; dx++) {
                  if (level.hdColors[(baseY + dy) * level.hdW + (baseX + dx)]) {
                    ctx.fillRect(bx + dx * halfW, by + dy * halfH, halfW + 0.4, halfH + 0.4);
                  }
                }
              }
            }
          }
          ctx.restore();
        }
      }

      // 4) Final silky diagonal gloss sweep across the newly framed painting
      if (el >= cellsDoneMs - 60 && el < totalMs) {
        const sweepT = Math.max(0, Math.min(1, (el - (cellsDoneMs - 60)) / 500));
        ctx.save();
        roundRectPath(ctx, frameX + 16, frameY + 28, frameW - 32, frameH - 40, 8);
        ctx.clip();
        const diagSpan = frameW + frameH;
        const pos = -frameH * 0.4 + sweepT * (diagSpan * 1.15);
        const bandW = 58;
        ctx.translate(frameX + pos, frameY + 20);
        ctx.rotate((28 * Math.PI) / 180);
        const sheen = ctx.createLinearGradient(-bandW, 0, bandW, 0);
        sheen.addColorStop(0, 'rgba(255, 252, 230, 0)');
        sheen.addColorStop(0.5, 'rgba(255, 252, 230, 0.36)');
        sheen.addColorStop(1, 'rgba(255, 252, 230, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(-bandW, -frameH, bandW * 2, frameH * 3);
        ctx.restore();
      }

      if (el >= totalMs) {
        this.winWaveStartMs = 0;
        this.winFusionComplete = true;
      }
      return;
    }

    // Legacy 1x1 ripple bounce
    let anyActive = false;
    for (let i = 0; i < W * H; i++) {
      if (!present[i] || !this.visualDown[i]) continue;
      const gx = i % W;
      const gy = Math.floor(i / W);
      const delay = (gx + gy) * 32;
      const local = el - delay;
      let sc = 1;
      if (local > 0 && local < 420) {
        sc = 1 + Math.sin((local / 420) * Math.PI) * 0.14;
        anyActive = true;
      } else if (local <= 0) {
        anyActive = true;
      }
      const x = gridX + gx * step;
      const y = gridY + gy * step;
      ctx.save();
      ctx.translate(x + cellSize / 2, y + cellSize / 2);
      ctx.scale(sc, sc);
      this.drawPixelTile(ctx, -cellSize / 2, -cellSize / 2, cellSize, colors[i]);
      ctx.restore();
    }
    if (!anyActive && el > 600) {
      this.winWaveStartMs = 0;
      this.rebuildSettledCache();
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   */
  drawSwipePreview(ctx, snap) {
    if (!this.dragVisual || !this.dragVisual.dir) return;
    const { W } = snap.level;
    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;
    const i = this.dragVisual.cellIndex;
    const cx = gridX + (i % W) * step + cellSize / 2;
    const cy = gridY + Math.floor(i / W) * step + cellSize / 2;
    const rad = DIR_RAD[this.dragVisual.dir];

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.fillStyle = 'rgba(255, 198, 42, 0.96)';
    ctx.strokeStyle = '#4a240a';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cellSize * 0.15, -6);
    ctx.lineTo(cellSize * 0.62, -6);
    ctx.lineTo(cellSize * 0.62, -12);
    ctx.lineTo(cellSize * 0.96, 0);
    ctx.lineTo(cellSize * 0.62, 12);
    ctx.lineTo(cellSize * 0.62, 6);
    ctx.lineTo(cellSize * 0.15, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {number} nowMs
   */
  drawGuideHand(ctx, snap, nowMs) {
    /** @type {{ y: number; x: number; dir: Dir } | null} */
    let target = snap.activeHint;
    if (!target && snap.showFtueHand && snap.ended === 'playing' && !snap.busy) {
      const first = snap.level.def.sol[0];
      if (first) target = { y: first[0], x: first[1], dir: first[2] };
    }
    if (!target) return;

    const tp = snap.level.types[target.y * snap.level.W + target.x];
    /** @type {Dir} */
    const guideDir = (tp && tp !== '.' && tp !== '+') ? tp : target.dir;

    const { gridX, gridY, cellSize, gap } = this.board;
    const step = cellSize + gap;
    const cx = gridX + target.x * step + cellSize / 2;
    const cy = gridY + target.y * step + cellSize / 2;
    const [dy, dx] = DV[guideDir];
    const phase = (nowMs % 1200) / 1200;
    const moveT = phase < 0.7 ? phase / 0.7 : 1;
    const alpha = phase < 0.8 ? 1 : 1 - (phase - 0.8) / 0.2;
    const dist = cellSize * 0.56;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffe052';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * dist * moveT, cy + dy * dist * moveT);
    ctx.stroke();

    const hx = cx + dx * dist * moveT;
    const hy = cy + dy * dist * moveT;
    ctx.fillStyle = '#ffd645';
    ctx.strokeStyle = '#4a2610';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a2610';
    ctx.font = fontSpec(11, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('滑', hx, hy + 0.5);
    ctx.restore();
  }

  /**
   * Gameplay Top HUD matching 04_gameplay_active.png (Back circle + hanging level sign + wood icon buttons + push tokens).
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {SkinDef} _skin
   */
  drawTopHud(ctx, snap, _skin) {
    const safeTop = Math.max(8, Math.round(this.vp.safeTop / this.scale));
    const capsuleMidY = this.vp.capsuleRect
      ? Math.round(((this.vp.capsuleRect.top + this.vp.capsuleRect.bottom) * 0.5) / this.scale)
      : safeTop + 21;
    const capsuleBot = this.vp.capsuleRect
      ? Math.ceil(this.vp.capsuleRect.bottom / this.scale)
      : safeTop + 36;

    // Reserve right half of Row 1 for WeChat capsule [•••|⊙] AND its floating "[🎮 更多游戏]" pill!
    const row1SafeRight = this.vp.capsuleRect
      ? Math.min(204, Math.max(176, Math.floor((this.vp.capsuleRect.left - this.offsetX) / this.scale) - 86))
      : 212;

    // Row 1 (LEFT ONLY): Back button + auto-sized hanging level sign (never collides with "更多游戏")
    this.drawWoodCircleBtn(ctx, 25, capsuleMidY, 15, 'btn_circle_back', 'back_select');

    const def = snap.level.def;
    const cleared = Boolean(this.engine.save.data.clearedLevels[def.levelId]);
    const nameShown = (snap.ended === 'won' || cleared) ? def.name : '??';
    const titleStr = `第${def.levelId}关 · ${nameShown}`;
    ctx.save();
    ctx.font = fontSpec(13.5, '900');
    const neededW = Math.ceil(ctx.measureText(titleStr).width) + 28;
    ctx.restore();
    const maxSignW = Math.max(122, row1SafeRight - 46);
    const signW = Math.min(maxSignW, Math.max(120, neededW));
    this.drawHangingWoodSign(ctx, 46, capsuleMidY - 17, signW, 36, titleStr);

    // Row 2 (BELOW WeChat capsule & "更多游戏"): 3 utility buttons on left + push tokens on right
    const row2Cy = Math.max(safeTop + 62, capsuleBot + 20);
    const r = 14.5;
    const btnStep = 36;
    this.drawWoodCircleBtn(ctx, 26, row2Cy, r, 'btn_circle_trophy', 'open_leaderboard');
    this.drawWoodCircleBtn(
      ctx,
      26 + btnStep,
      row2Cy,
      r,
      'btn_circle_palette',
      'open_skins',
      undefined,
      this.engine.save.hasSkinRedDot(this.getTodayDateKey())
    );
    this.drawWoodCircleBtn(
      ctx,
      26 + btnStep * 2,
      row2Cy,
      r,
      this.engine.save.data.settings.muted ? 'btn_circle_mute' : 'btn_circle_sound',
      'toggle_mute'
    );

    // Push counter neatly aligned on the right side of Row 2
    const tokY = row2Cy;
    const tokSize = 18;
    const tokGap = 5;
    const totalTokW = snap.limit * tokSize + Math.max(0, snap.limit - 1) * tokGap;
    const startX = this.logicalW - 14 - totalTokW;

    ctx.font = fontSpec(13, '900');
    drawOutlinedText(ctx, '推力', startX - 8, tokY, '#fff6e6', '#2b2042', 3, 'right');

    for (let k = 0; k < snap.limit; k++) {
      const tx = startX + k * (tokSize + tokGap);
      const ty = tokY - tokSize / 2;
      const spent = k < snap.used;
      const sp = spent ? 'token_push_spent' : 'token_push_ready';
      if (!this.atlas.drawSprite(ctx, sp, tx - 1, ty - 1, tokSize + 2, tokSize + 3)) {
        ctx.fillStyle = spent ? '#89a1bf' : '#fcead2';
        roundRectPath(ctx, tx, ty, tokSize, tokSize, 4);
        ctx.fill();
        ctx.strokeStyle = spent ? '#445875' : '#734627';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} nowMs
   */
  drawComboBanner(ctx, nowMs) {
    if (this.comboLabel && nowMs < this.comboHideAtMs) {
      const rem = this.comboHideAtMs - nowMs;
      const alpha = rem < 300 ? rem / 300 : 1;
      const bump = Math.max(0, 1 - (nowMs - this.comboBumpMs) / 140);
      const sc = 1 + bump * 0.28;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(this.logicalW / 2, this.board.frameY + 26);
      ctx.scale(sc, sc);
      ctx.font = fontSpec(24, '900');
      drawOutlinedText(ctx, this.comboLabel, 0, 0, '#fffaf0', '#c45208', 5.5);
      ctx.restore();
    }
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} nowMs
   */
  drawToast(ctx, nowMs) {
    if (this.toastMsg && nowMs < this.toastHideAtMs) {
      const rem = this.toastHideAtMs - nowMs;
      const alpha = rem < 250 ? rem / 250 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = fontSpec(12, 'bold');
      const tw = Math.min(this.logicalW - 28, ctx.measureText(this.toastMsg).width + 28);
      const tx = (this.logicalW - tw) / 2;
      const safeTop = Math.max(8, Math.round(this.vp.safeTop / this.scale));
      const ty = (this.screen === 'play' && this.overlay === 'none')
        ? this.board.frameY + this.board.frameH - 36
        : safeTop + 44;
      ctx.fillStyle = 'rgba(54, 30, 16, 0.94)';
      roundRectPath(ctx, tx, ty, tw, 28, 14);
      ctx.fill();
      ctx.strokeStyle = '#f2b75c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff9f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.toastMsg, this.logicalW / 2, ty + 14.5);
      ctx.restore();
    }
  }

  /**
   * Draw a crisp miniature Plan B matte domino tile (used in the bottom legend, level-select cards, and skin swatches).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} size
   * @param {'.' | '>' | '+'} tp
   * @param {SkinDef} skin
   */
  drawMiniDominoIcon(ctx, x, y, size, tp, skin) {
    const depth = Math.max(1.5, Math.min(2.6, size * 0.11));
    const h = Math.max(8, size - depth * 0.6);
    const r = Math.max(3, size * 0.23);
    const isSplit = tp === '+';
    const isTurn = tp === '>';
    const topCol = isSplit ? skin.splitTop : (isTurn ? skin.turnTop : skin.normalTop);
    const botCol = isSplit ? skin.splitBot : (isTurn ? skin.turnBot : skin.normalBot);
    const edgeCol = isSplit ? skin.splitEdge : (isTurn ? skin.turnEdge : skin.normalEdge);

    ctx.save();
    // 3D bottom thickness
    ctx.fillStyle = edgeCol;
    roundRectPath(ctx, x, y + depth, size, h, r);
    ctx.fill();

    // Calm matte face
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, size, h, r);
    ctx.fill();

    // Soft border
    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, size - 1, h - 1, r);
    ctx.stroke();

    const cx = x + size / 2;
    const cy = y + h / 2;
    if (tp === '.') {
      const normalSp = skin.normalEmblem;
      const em = size * 0.78;
      if (!normalSp || !this.atlas.drawSprite(ctx, normalSp, cx - em / 2, cy - em / 2, em, em)) {
        const pr = Math.max(1.5, Math.min(2.8, size * 0.09));
        ctx.fillStyle = skin.pipColor;
        ctx.beginPath();
        ctx.arc(cx, cy, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tp === '>') {
      const em = size * 0.78;
      if (!this.atlas.drawSprite(ctx, 'domino_emblem_right', cx - em / 2, cy - em / 2, em, em)) {
        const tail = -size * 0.24;
        const neck = size * 0.04;
        const tip = size * 0.28;
        const wing = size * 0.22;
        const halfStem = size * 0.105;
        ctx.fillStyle = skin.turnIcon;
        ctx.beginPath();
        ctx.moveTo(cx + tail, cy - halfStem);
        ctx.lineTo(cx + neck, cy - halfStem);
        ctx.lineTo(cx + neck, cy - wing);
        ctx.lineTo(cx + tip, cy);
        ctx.lineTo(cx + neck, cy + wing);
        ctx.lineTo(cx + neck, cy + halfStem);
        ctx.lineTo(cx + tail, cy + halfStem);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const splitSp = (skin.splitEmblem && this.atlas.has(skin.splitEmblem))
        ? skin.splitEmblem
        : 'domino_emblem_split';
      const em = size * 0.86;
      if (!this.atlas.drawSprite(ctx, splitSp, cx - em / 2, cy - em / 2, em, em)) {
        const arm = size * 0.32;
        const waist = size * 0.13;
        ctx.fillStyle = skin.splitIcon;
        ctx.beginPath();
        ctx.moveTo(cx, cy - arm);
        ctx.lineTo(cx + waist, cy - waist);
        ctx.lineTo(cx + arm, cy);
        ctx.lineTo(cx + waist, cy + waist);
        ctx.lineTo(cx, cy + arm);
        ctx.lineTo(cx - waist, cy + waist);
        ctx.lineTo(cx - arm, cy);
        ctx.lineTo(cx - waist, cy - waist);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Gameplay Bottom Zone: adaptive Wooden Progress & Mini-Legend Card + Thumb-Zone 3 Carved Pill Buttons.
   * Automatically adapts cleanly across tall phones (390x780 / 390x844) and compact screens (360x640).
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {SkinDef} skin
   * @param {number} [nowMs=0]
   */
  drawBottomToolbar(ctx, snap, skin, nowMs = 0) {
    const safeBot = Math.max(6, Math.round(this.vp.safeBottom / this.scale));
    const footerTop = this.logicalH - safeBot - 18;
    const boardBottom = this.board.frameY + this.board.frameH;
    const availBelow = footerTop - boardBottom;

    const padX = 12;
    const gap = 8;
    const bw = (this.logicalW - padX * 2 - gap * 2) / 3;
    const bh = 44;

    const total = Math.max(1, snap.level.total);
    const animFallen = Math.min(total, Math.max(0, this.progressAnimCount));
    const fallenCount = Math.min(total, Math.max(0, Math.round(animFallen)));
    const ratio = animFallen / total;
    const pct = Math.round(ratio * 100);
    const liveRemaining = Math.max(0, snap.level.total - fallenCount);
    const liveBestChain = snap.busy
      ? Math.max(this.preCascadeBestChain, this.comboCount)
      : snap.bestChainInLevel;
    const pulseAge = nowMs - this.progressPulseMs;
    const pulseAmt = (pulseAge >= 0 && pulseAge < 420) ? (1 - pulseAge / 420) : 0;

    let barY = boardBottom + 14;
    let tipY = -1;

    if (availBelow >= 136) {
      // Wooden Progress & Mini-Legend Card + thumb-anchored action buttons
      const isTall = availBelow >= 182;
      const cardH = isTall ? 84 : 76;
      const topGap = isTall
        ? Math.min(20, Math.max(14, Math.round((availBelow - 164) * 0.28)))
        : Math.max(8, Math.round((availBelow - cardH - bh - 12) * 0.45));
      const botMargin = isTall ? 14 : 8;
      const cardX = padX;
      const cardW = this.logicalW - padX * 2;
      const cardY = boardBottom + topGap;
      barY = Math.max(cardY + cardH + 10, footerTop - botMargin - bh);

      // Carved wooden parchment container
      if (!this.atlas.drawNineSlice(ctx, 'frame_modal_wood', cardX, cardY, cardW, cardH, 0.28)) {
        ctx.save();
        ctx.fillStyle = '#8b512c';
        roundRectPath(ctx, cardX, cardY, cardW, cardH, 14);
        ctx.fill();
        ctx.fillStyle = '#faf0dc';
        roundRectPath(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 9);
        ctx.fill();
        ctx.restore();
      }

      const innerX = cardX + 14;
      const innerW = cardW - 28;
      const row1Y = cardY + (isTall ? 20 : 18);
      const trackY = cardY + (isTall ? 31 : 28);
      const trackH = isTall ? 10 : 9;
      const legendCy = cardY + (isTall ? 60 : 54);

      ctx.save();
      // Row 1: Painting progress stats + live best chain (ticks up synchronously with falling dominoes)
      ctx.fillStyle = pulseAmt > 0.25 ? '#9c4308' : '#4a2b17';
      ctx.font = fontSpec(11, '900');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`成画进度 ${fallenCount} / ${snap.level.total} · ${pct}%`, innerX, row1Y);

      ctx.textAlign = 'right';
      if (liveBestChain > 0) {
        ctx.fillStyle = '#c75e0c';
        ctx.font = fontSpec(11, '900');
        ctx.fillText(`最长连 ×${liveBestChain}`, innerX + innerW, row1Y);
      } else {
        ctx.fillStyle = '#8a623c';
        ctx.font = fontSpec(10.5, 'bold');
        ctx.fillText(`剩 ${liveRemaining} 块待推`, innerX + innerW, row1Y);
      }

      // Row 2: Warm tactile progress bar with smooth sub-pixel growth & cascade sheen
      ctx.fillStyle = '#e2cfb0';
      roundRectPath(ctx, innerX, trackY, innerW, trackH, trackH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 88, 44, 0.22)';
      ctx.lineWidth = 1;
      roundRectPath(ctx, innerX + 0.5, trackY + 0.5, innerW - 1, trackH - 1, trackH / 2);
      ctx.stroke();

      if (ratio > 0.002) {
        const fillW = Math.min(innerW, Math.max(trackH, innerW * ratio));
        const barGrad = ctx.createLinearGradient(innerX, trackY, innerX + fillW, trackY + trackH);
        barGrad.addColorStop(0, '#f9be55');
        barGrad.addColorStop(0.65, '#f08e29');
        barGrad.addColorStop(1, pulseAmt > 0 ? '#ffcf5c' : '#e07219');
        ctx.fillStyle = barGrad;
        roundRectPath(ctx, innerX, trackY, fillW, trackH, trackH / 2);
        ctx.fill();

        // Top glossy cream highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        roundRectPath(ctx, innerX + 2, trackY + 1.5, Math.max(4, fillW - 4), Math.max(2, trackH * 0.32), 2);
        ctx.fill();

        // Active cascade glow pulse & sliding specular sheen at the bar's growing tip
        if (pulseAmt > 0.02) {
          ctx.save();
          roundRectPath(ctx, innerX, trackY, fillW, trackH, trackH / 2);
          ctx.clip();
          const tipX = innerX + fillW;
          const sheenW = Math.min(34, fillW * 0.45);
          const tipGrad = ctx.createLinearGradient(tipX - sheenW, trackY, tipX, trackY);
          tipGrad.addColorStop(0, 'rgba(255, 250, 210, 0)');
          tipGrad.addColorStop(1, `rgba(255, 252, 224, ${(0.68 * pulseAmt).toFixed(2)})`);
          ctx.fillStyle = tipGrad;
          ctx.fillRect(tipX - sheenW, trackY, sheenW, trackH);
          ctx.restore();

          // Warm bright bead at leading edge while advancing
          ctx.fillStyle = `rgba(255, 248, 200, ${(0.85 * pulseAmt).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(innerX + fillW - trackH * 0.45, trackY + trackH * 0.5, trackH * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Row 3: 3 Plan B mini domino legends matching current skin
      /** @type {readonly { tp: '.' | '>' | '+'; label: string; color: string }[]} */
      const legendItems = [
        { tp: '.', label: '四向滑推', color: '#5c3e24' },
        { tp: '>', label: '强制转向', color: '#1b5a96' },
        { tp: '+', label: '三路分岔', color: '#9a4604' }
      ];
      const slotW = innerW / 3;
      const icSize = isTall ? 17 : 15;
      ctx.save();
      ctx.font = fontSpec(10.5, 'bold');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (let idx = 0; idx < legendItems.length; idx++) {
        const item = legendItems[idx];
        const textW = ctx.measureText(item.label).width;
        const itemTotalW = icSize + 5 + textW;
        const ix = innerX + idx * slotW + (slotW - itemTotalW) / 2;
        this.drawMiniDominoIcon(ctx, ix, legendCy - icSize / 2, icSize, item.tp, skin);
        ctx.fillStyle = item.color;
        ctx.fillText(item.label, ix + icSize + 5, legendCy + 0.5);
      }
      ctx.restore();

      // When extra vertical breathing room exists on tall screens, place a soft 1-line tip between card & buttons
      if (barY - (cardY + cardH) >= 34) {
        tipY = Math.round((cardY + cardH + barY) * 0.5);
      }
    } else {
      // Ultra-compact fallback (< 136px below tall-ratio grid): vertically center buttons + progress caption
      barY = Math.max(boardBottom + 10, boardBottom + Math.round((availBelow - bh - 22) * 0.45));
      tipY = barY + bh + 15;
    }

    const undoDisabled = !snap.canUndo || snap.busy;
    const hintCanRefill = snap.hintsLeft <= 0 && this.engine.canOfferExtraHints();
    const hintLabel = snap.hintsLeft > 0
      ? `提示 ${snap.hintsLeft}`
      : (hintCanRefill ? (FeatureFlags.adEnabled ? '视频+2' : '补提示') : '提示 0');
    const hintDisabled = snap.busy || (snap.hintsLeft <= 0 && !hintCanRefill);

    this.drawWoodBtn(ctx, padX, barY, bw, bh, '撤销', 'undo', {
      variant: 'wood',
      iconSprite: 'icon_undo',
      disabled: undoDisabled
    });
    this.drawWoodBtn(ctx, padX + bw + gap, barY, bw, bh, hintLabel, 'hint', {
      variant: 'wood',
      iconSprite: 'icon_bulb',
      redDot: snap.hintsLeft > 0,
      disabled: hintDisabled
    });
    this.drawWoodBtn(ctx, padX + (bw + gap) * 2, barY, bw, bh, '重摆', 'reset', {
      variant: 'wood',
      iconSprite: 'icon_reset',
      disabled: snap.busy
    });

    if (tipY > 0) {
      ctx.font = fontSpec(11, 'bold');
      const tipText = availBelow < 136
        ? `进度 ${fallenCount}/${snap.level.total} (${pct}%) · 撤销永久免费`
        : (snap.level.def.levelId === 1
            ? '按住一块骨牌朝方向滑动推倒 · 撤销永久免费'
            : '已倒骨牌会挡住后续连锁 · 撤销永久免费');
      drawOutlinedText(ctx, tipText, this.logicalW / 2, tipY, '#d4d8f8', '#22264a', 2.4);
    }
  }

  /**
   * Non-occluding Carved Wood Victory Panel matching 05_gameplay_win.png.
   * Vertically centered comfortably in the bottom thumb zone on tall screens.
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {SkinDef} _skin
   */
  drawWinPanel(ctx, snap, _skin) {
    const safeBot = Math.max(6, Math.round(this.vp.safeBottom / this.scale));
    const footerTop = this.logicalH - safeBot - 22;
    const boardBottom = this.board.frameY + this.board.frameH;
    const availBelow = footerTop - boardBottom;

    const x = 10;
    const w = this.logicalW - 20;
    const h = 122;
    const y = boardBottom + Math.max(10, Math.min(46, Math.round((availBelow - h) * 0.44)));
    const def = snap.level.def;
    const totalLevels = this.engine.levels.length;
    const isLast = def.levelId >= totalLevels;
    const allCleared = this.engine.save.countCleared() >= totalLevels;
    const perfectTag = !snap.usedHelpInRun ? ' · ★ 完美金框' : '';

    if (!this.atlas.drawNineSlice(ctx, 'frame_modal_wood', x, y, w, h, 0.34)) {
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, x, y, w, h, 16);
      ctx.fill();
      ctx.fillStyle = '#fcf2df';
      roundRectPath(ctx, x + 7, y + 7, w - 14, h - 14, 10);
      ctx.fill();
    }

    // Small share circle button in top-right of win panel
    this.drawWoodCircleBtn(ctx, x + w - 26, y + 28, 14, 'btn_circle_share', 'share_win');

    ctx.save();
    ctx.fillStyle = '#9c6b3b';
    ctx.font = fontSpec(11, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(allCleared && isLast ? `全部 ${totalLevels} 关推倒通关！` : '全部推倒！点亮新画作', this.logicalW / 2, y + 20);

    ctx.fillStyle = '#4a2b17';
    ctx.font = fontSpec(19, '900');
    ctx.fillText(def.name, this.logicalW / 2, y + 41);

    ctx.restore();
    this.drawRichText(
      ctx,
      `${snap.used} 推推倒 ${snap.level.total} 块 · 最长连 ×${snap.bestChainInLevel}${perfectTag}`,
      this.logicalW / 2,
      y + 60,
      10.5,
      '#7a5230',
      'center'
    );

    const by = y + 73;
    const bh = 38;
    const gap = 6;
    const innerW = w - 22;
    const wSelect = 66;
    const wReplay = 68;
    const wNext = innerW - wSelect - wReplay - gap * 2;

    this.drawWoodBtn(ctx, x + 11, by, wSelect, bh, '选关', 'back_select', { variant: 'wood', fontSize: 12 });
    this.drawWoodBtn(ctx, x + 11 + wSelect + gap, by, wReplay, bh, '重玩', 'replay', { variant: 'wood', fontSize: 12 });
    if (isLast) {
      this.drawWoodBtn(
        ctx,
        x + 11 + wSelect + wReplay + gap * 2,
        by,
        wNext,
        bh,
        allCleared ? '查看全家福海报' : '返回选关',
        allCleared ? 'open_collage' : 'back_select',
        { variant: 'orange', fontSize: 13 }
      );
    } else {
      this.drawWoodBtn(ctx, x + 11 + wSelect + wReplay + gap * 2, by, wNext, bh, '下一关 →', 'next_level', { variant: 'orange', fontSize: 13 });
    }
  }

  /**
   * Non-occluding Carved Wood Fail / Rescue Panel matching 06_gameplay_fail.png.
   * Vertically centered comfortably in the bottom thumb zone on tall screens.
   * @param {CanvasRenderingContext2D} ctx
   * @param {EngineSnapshot} snap
   * @param {SkinDef} _skin
   */
  drawFailPanel(ctx, snap, _skin) {
    const safeBot = Math.max(6, Math.round(this.vp.safeBottom / this.scale));
    const footerTop = this.logicalH - safeBot - 22;
    const boardBottom = this.board.frameY + this.board.frameH;
    const availBelow = footerTop - boardBottom;

    const x = 10;
    const w = this.logicalW - 20;
    const h = 118;
    const y = boardBottom + Math.max(10, Math.min(46, Math.round((availBelow - h) * 0.44)));
    const canExtra = this.engine.canOfferExtraPush();

    if (!this.atlas.drawNineSlice(ctx, 'frame_modal_wood', x, y, w, h, 0.34)) {
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, x, y, w, h, 16);
      ctx.fill();
      ctx.fillStyle = '#fcf2df';
      roundRectPath(ctx, x + 7, y + 7, w - 14, h - 14, 10);
      ctx.fill();
    }

    // "发给好友出主意" — top-right share circle with a tiny caption on its left (pure help, no reward)
    const helpCx = x + w - 26;
    const helpCy = y + 27;
    this.drawWoodCircleBtn(ctx, helpCx, helpCy, 13, 'btn_circle_share', 'help_share');
    ctx.save();
    ctx.fillStyle = '#9c6b3b';
    ctx.font = fontSpec(9, 'bold');
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('问好友', helpCx - 17, helpCy - 5);
    ctx.fillText('出主意', helpCx - 17, helpCy + 6);
    ctx.restore();
    this.hitBoxes.push({ id: 'help_share', x: helpCx - 50, y: helpCy - 16, w: 66, h: 32 });

    ctx.save();
    ctx.fillStyle = '#4a2b17';
    ctx.font = fontSpec(17, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('推力用完啦', this.logicalW / 2, y + 28);

    ctx.fillStyle = '#855a37';
    ctx.font = fontSpec(11.5, 'bold');
    ctx.fillText(`还有 ${snap.remainingStanding} 块骨牌站着，换个顺序试试？`, this.logicalW / 2, y + 51);
    ctx.restore();

    const by = y + 68;
    const bh = 38;
    const gap = 7;
    if (canExtra) {
      const bw = (w - 22 - gap * 2) / 3;
      this.drawWoodBtn(ctx, x + 11, by, bw, bh, '撤销', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
      const extraLabel = FeatureFlags.adEnabled ? '+1推力' : '+1 推力';
      this.drawWoodBtn(ctx, x + 11 + bw + gap, by, bw, bh, extraLabel, 'extra_push', { variant: 'orange', iconSprite: 'icon_play', fontSize: 12 });
      this.drawWoodBtn(ctx, x + 11 + (bw + gap) * 2, by, bw, bh, '重摆', 'reset', { variant: 'wood', iconSprite: 'icon_reset', fontSize: 12 });
    } else {
      const bw = (w - 22 - gap) / 2;
      this.drawWoodBtn(ctx, x + 11, by, bw, bh, '撤销一步', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
      this.drawWoodBtn(ctx, x + 11 + bw + gap, by, bw, bh, '重新摆好', 'reset', { variant: 'orange', iconSprite: 'icon_reset', fontSize: 12 });
    }
  }

  /**
   * Clean bottom version caption across all in-game screens (Health Game Advice lives on Splash & Settings).
   * @param {CanvasRenderingContext2D} ctx
   */
  drawComplianceFooter(ctx) {
    const safeBot = Math.max(6, Math.round(this.vp.safeBottom / this.scale));
    const fy = this.logicalH - safeBot - 9;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.font = fontSpec(9.5, 'bold');
    drawOutlinedText(ctx, `v${GAME_VERSION}`, this.logicalW / 2, fy, '#cfd4f2', '#202446', 2.0, 'center');
    ctx.restore();
  }

  // =========================================================================
  // SCREEN 02 & 03: LEVEL-SELECT HOME SCREEN (Completed Art vs 待完成)
  // =========================================================================
  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} skin
   */
  drawLevelSelectScreen(ctx, skin) {
    const safeTop = Math.max(8, Math.round(this.vp.safeTop / this.scale));
    const safeBot = Math.max(6, Math.round(this.vp.safeBottom / this.scale));
    const capsuleMidY = this.vp.capsuleRect
      ? Math.round(((this.vp.capsuleRect.top + this.vp.capsuleRect.bottom) * 0.5) / this.scale)
      : safeTop + 20;
    const capsuleBot = this.vp.capsuleRect
      ? Math.ceil(this.vp.capsuleRect.bottom / this.scale)
      : safeTop + 34;

    // 1) Row 1 (LEFT ONLY): Hanging wood sign "选关画廊" — keeps top-right 100% clear of WeChat "更多游戏" + capsule!
    this.drawHangingWoodSign(ctx, 12, capsuleMidY - 17, 134, 36, '选关画廊');

    // Row 2 (BELOW WeChat capsule & "更多游戏"): gold frame pill on left + 4 round utility buttons on right
    const row2Cy = Math.max(safeTop + 56, capsuleBot + 18);
    const r = 14;
    const btnStep = 36;
    const gearCx = this.logicalW - 14 - r;
    const muteCx = gearCx - btnStep;
    const skinCx = muteCx - btnStep;
    const rankCx = skinCx - btnStep;

    this.drawWoodCircleBtn(ctx, rankCx, row2Cy, r, 'btn_circle_trophy', 'open_leaderboard', '排行');
    this.drawWoodCircleBtn(
      ctx,
      skinCx,
      row2Cy,
      r,
      'btn_circle_palette',
      'open_skins',
      '皮肤',
      this.engine.save.hasSkinRedDot(this.getTodayDateKey())
    );
    this.drawWoodCircleBtn(
      ctx,
      muteCx,
      row2Cy,
      r,
      this.engine.save.data.settings.muted ? 'btn_circle_mute' : 'btn_circle_sound',
      'toggle_mute',
      '音效'
    );
    this.drawWoodCircleBtn(ctx, gearCx, row2Cy, r, 'btn_circle_gear', 'open_info', '设置');

    // Cozy subtle studio gold-frame pill on the left of Row 2
    const cleared = this.engine.save.countCleared();
    const gold = this.engine.save.countGoldFrames();
    const totalLevels = this.engine.levels.length;
    const allCleared = cleared >= totalLevels;
    const nextPlayId = Math.min(totalLevels, Math.max(1, this.engine.save.data.highestUnlockedLevel));
    const cloudProgress = this.cloudSync ? this.cloudSync.getLeaderboardData('progress') : null;
    const rankLoading = Boolean(this.cloudSync && !cloudProgress && this.cloudSync.isLeaderboardLoading('progress'));
    const rankInfo = buildLeaderboard(this.engine.save, 'progress', cloudProgress);

    ctx.save();
    ctx.fillStyle = 'rgba(26, 30, 62, 0.52)';
    roundRectPath(ctx, 12, row2Cy - 12, Math.max(118, rankCx - 30), 24, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 174, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    this.drawRichText(
      ctx,
      `★ 金框 ${gold} / ${totalLevels}`,
      22,
      row2Cy,
      11,
      '#ffe8b6',
      'left',
      { stroke: '#23264a', lineWidth: 2.2 }
    );

    // 2) Carved Wooden Progress & Quick-Start Banner
    const bx = 12;
    const by = row2Cy + 31;
    const bw = this.logicalW - 24;
    const bh = 46;
    if (!this.atlas.drawNineSlice(ctx, 'banner_wood_bar', bx - 2, by - 2, bw + 4, bh + 6, 0.36)) {
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, bx, by, bw, bh, 14);
      ctx.fill();
      ctx.strokeStyle = '#3a1e0e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const allGold = gold >= totalLevels;
    const collageSets = this.getCollageSets();
    const unlockedCollages = collageSets.filter(s => s.unlocked).length;
    if (allCleared) {
      this.drawRichText(
        ctx,
        `${totalLevels} 幅画全部点亮 · ★ ${gold}/${totalLevels}`,
        bx + 12,
        by + 16,
        12.5,
        '#fff8eb',
        'left',
        { stroke: '#3b1f0e', lineWidth: 2.6, weight: '900' }
      );
      this.drawRichText(
        ctx,
        '更多画作与新机关即将上线，敬请期待',
        bx + 12,
        by + 33,
        10,
        '#ffe0a8',
        'left',
        { stroke: '#3b1f0e', lineWidth: 2.2 }
      );
    } else {
      this.drawRichText(
        ctx,
        `已完成 ${cleared} / ${totalLevels} 幅画`,
        bx + 12,
        by + 16,
        12.5,
        '#fff8eb',
        'left',
        { stroke: '#3b1f0e', lineWidth: 2.6, weight: '900' }
      );
      const subRankStr = rankLoading
        ? `★ ${gold} 枚金框 · 最高连 ×${this.engine.save.data.globalBestChain}`
        : `★ ${gold} 枚金框 · 最高连 ×${this.engine.save.data.globalBestChain} · 第${rankInfo.myEntry.rank}名`;
      this.drawRichText(
        ctx,
        subRankStr,
        bx + 12,
        by + 33,
        10,
        '#ffe0a8',
        'left',
        { stroke: '#3b1f0e', lineWidth: 2.2 }
      );
    }

    const ctaW = 94;
    const ctaH = 33;
    if (allCleared && !allGold) {
      this.drawWoodBtn(ctx, bx + bw - ctaW - 8, by + 6.5, ctaW, ctaH, `补金框 ${gold}/${totalLevels}`, 'jump_gold', {
        variant: 'orange',
        iconSprite: 'icon_star_gold',
        fontSize: 11
      });
    } else if (allCleared) {
      this.drawWoodBtn(ctx, bx + bw - ctaW - 8, by + 6.5, ctaW, ctaH, '全家福', 'open_collage', {
        variant: 'orange',
        iconSprite: 'icon_star_gold',
        fontSize: 12
      });
    } else {
      this.drawWoodBtn(
        ctx,
        bx + bw - ctaW - 8,
        by + 6.5,
        ctaW,
        ctaH,
        cleared === 0 ? '开始第1关' : `继续第${nextPlayId}关`,
        'select_level',
        { variant: 'orange', fontSize: 12, payload: nextPlayId }
      );
    }

    // 3) Vertically Scrollable 4-Column Scalloped-Awning Wooden Gallery Grid (no chapters / pagination)
    const cols = 4;
    const visibleRowsTarget = 5;
    const padX = 13;
    const padTop = 26;
    const padBot = 12;
    const gap = 6;
    const gridBoxX = 12;
    const gridBoxW = this.logicalW - 24;
    const gridBoxTop = by + bh + 10;
    const bottomBarH = 38;
    const bottomBarY = this.logicalH - safeBot - 24 - bottomBarH - 6;
    const availH = Math.max(280, bottomBarY - 8 - gridBoxTop);

    const gridBoxY = gridBoxTop;
    const gridBoxH = availH;

    if (this.atlas.loaded) {
      this.atlas.drawNineSlice(ctx, 'frame_board_wood', gridBoxX, gridBoxY, gridBoxW, gridBoxH, 0.36);
      this.atlas.drawSprite(ctx, 'awning_strip_red_cream', gridBoxX + 12, gridBoxY - 7, gridBoxW - 24, 34);
    } else {
      ctx.fillStyle = skin.frameOuter;
      roundRectPath(ctx, gridBoxX, gridBoxY, gridBoxW, gridBoxH, 16);
      ctx.fill();
      ctx.fillStyle = '#a3b384';
      roundRectPath(ctx, gridBoxX + 8, gridBoxY + 8, gridBoxW - 16, gridBoxH - 16, 11);
      ctx.fill();
      this.drawFallbackAwning(ctx, gridBoxX + 12, gridBoxY - 5, gridBoxW - 24, 28, 11);
    }

    // Clipped inner scroll viewport inside the wooden gallery frame
    const viewX = gridBoxX + padX - 2;
    const viewY = gridBoxY + padTop;
    const viewW = gridBoxW - (padX - 2) * 2;
    const viewH = Math.max(120, gridBoxH - padTop - padBot);
    this.galleryListRect = { x: viewX, y: viewY, w: viewW, h: viewH };

    const totalRows = Math.ceil(totalLevels / cols);
    const ch = Math.max(64, Math.min(82, Math.floor((viewH - 8 - (visibleRowsTarget - 1) * gap) / visibleRowsTarget)));
    const innerPadTop = 4;
    const innerPadBot = 6;
    this.galleryPadTop = innerPadTop;
    this.galleryRowPitch = ch + gap;
    const totalContentH = innerPadTop + innerPadBot + totalRows * ch + Math.max(0, totalRows - 1) * gap;
    this.galleryMaxScrollY = Math.max(0, totalContentH - viewH);

    // Auto-scroll to current uncleared progress on initial entry into the gallery
    if (this.galleryNeedsAutoScroll) {
      this.scrollGalleryToProgress();
    } else {
      this.galleryScrollY = Math.max(0, Math.min(this.galleryMaxScrollY, this.galleryScrollY));
    }

    const scrollBarReserve = this.galleryMaxScrollY > 0 ? 7 : 0;
    const cw = (viewW - 4 - scrollBarReserve - (cols - 1) * gap) / cols;

    ctx.save();
    roundRectPath(ctx, viewX, viewY, viewW, viewH, 8);
    ctx.clip();

    for (let idx = 0; idx < totalLevels; idx++) {
      const lv = this.engine.levels[idx];
      const def = lv.def;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = viewX + 2 + col * (cw + gap);
      const y = viewY + innerPadTop + row * (ch + gap) - this.galleryScrollY;

      // Skip off-screen cards outside the vertical scroll viewport
      if (y + ch < viewY - 2 || y > viewY + viewH + 2) continue;

      const rec = this.engine.save.data.clearedLevels[def.levelId];
      const unlocked = this.engine.isLevelUnlocked(def.levelId);
      const isNextPlayable = !rec && def.levelId === nextPlayId;

      const isGold = Boolean(rec && rec.perfect);
      const cardSp = rec
        ? (isGold && this.atlas.has('card_level_gold') ? 'card_level_gold' : 'card_level_cleared')
        : (isNextPlayable ? 'card_level_next' : 'card_level_locked');
      if (!this.atlas.drawSprite(ctx, cardSp, x - 1, y - 1, cw + 2, ch + 3)) {
        ctx.save();
        ctx.fillStyle = isGold ? '#fff8df' : (rec ? '#fcf4e5' : (isNextPlayable ? '#fff3dc' : '#eae0cd'));
        roundRectPath(ctx, x, y, cw, ch, 10);
        ctx.fill();
        ctx.strokeStyle = isGold ? '#e0a214' : (rec ? '#9d6f45' : (isNextPlayable ? '#ff8e24' : '#85603e'));
        ctx.lineWidth = isGold ? 2.6 : (rec || isNextPlayable ? 1.8 : 1.2);
        ctx.stroke();
        ctx.restore();
      }

      // Helper: dainty round corner coin badge for level number (zero artwork occlusion)
      const drawNumCoin = (bgTop, bgBot, borderCol, textCol) => {
        const cx = x + 7.5;
        const cy = y + 7.5;
        const cr = 8.2;
        ctx.save();
        const cg = ctx.createLinearGradient(cx, cy - cr, cx, cy + cr);
        cg.addColorStop(0, bgTop);
        cg.addColorStop(1, bgBot);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = textCol;
        ctx.font = fontSpec(8.5, '900');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(def.levelId), cx, cy + 0.5);
        ctx.restore();
      };

      if (rec) {
        const artPad = isGold ? 10.5 : 9;
        this.drawMiniArt(ctx, lv, x + artPad, y + 9, cw - artPad * 2, ch - 29);

        if (isGold) {
          drawNumCoin('#f7ce56', '#c98816', '#6b3d07', '#4a2404');
          this.atlas.drawSprite(ctx, 'icon_star_gold', x + cw - 15.5, y - 0.5, 16.5, 16.5);
        } else {
          drawNumCoin('#c69a6d', '#986c44', '#5c381c', '#fffaf0');
        }

        ctx.save();
        ctx.fillStyle = isGold ? '#522905' : '#4a2c16';
        ctx.font = fontSpec(10, '900');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(def.name, x + cw / 2, y + ch - 4.5);
        ctx.restore();
      } else if (isNextPlayable) {
        ctx.save();
        drawNumCoin('#ffa642', '#e06c14', '#7a3506', '#fffaf0');

        const iconY = y + Math.max(12, Math.floor((ch - 44) * 0.42) + 8);
        const ds = Math.min(20, Math.floor(ch * 0.28));
        this.drawMiniDominoIcon(ctx, x + (cw - ds) / 2, iconY, ds, '.', skin);

        const tagW = Math.min(cw - 10, 46);
        const tagH = 16;
        const tagX = x + (cw - tagW) / 2;
        const tagY = y + ch - 32;
        if (!this.atlas.drawSprite(ctx, 'tag_pending_orange', tagX - 1, tagY - 1, tagW + 2, tagH + 2)) {
          ctx.fillStyle = '#ff8e24';
          roundRectPath(ctx, tagX, tagY, tagW, tagH, 8);
          ctx.fill();
          ctx.fillStyle = '#fffaf0';
          ctx.font = fontSpec(9, 'bold');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('待完成', x + cw / 2, tagY + tagH / 2 + 0.5);
        }

        ctx.fillStyle = '#6b3b18';
        ctx.font = fontSpec(9.5, 'bold');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`第${def.levelId}关`, x + cw / 2, y + ch - 3);
        ctx.restore();
      } else {
        // Redesigned Locked Card ("待解锁"): cohesive muted aged-oak gallery picture frame +
        // twine-veiled sage canvas + crisp square storybook wooden-brass padlock + clean bottom nameplate.
        ctx.save();
        drawNumCoin('#ded0b6', '#bfa888', '#6b533b', '#523b26');

        // Align padlock optically centered over the twine X inside card_level_locked's recessed window
        const lockCx = (x - 1) + (cw + 2) * 0.493;
        const lockCy = (y - 1) + (ch + 3) * 0.422;
        const lockSz = Math.min(31, Math.max(22, Math.round(Math.min(cw * 0.75, ch * 0.62) * 0.64)));

        if (!this.atlas.drawSprite(ctx, 'icon_lock_wood', lockCx - lockSz / 2, lockCy - lockSz / 2, lockSz, lockSz)) {
          // Storybook procedural fallback padlock matching warm wood + antique bronze palette
          const bw = lockSz * 0.68;
          const bh = lockSz * 0.52;
          const bx = lockCx - bw / 2;
          const by = lockCy - bh * 0.25;
          ctx.strokeStyle = '#5c422c';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(lockCx, by, bw * 0.30, Math.PI, 0);
          ctx.stroke();
          ctx.fillStyle = '#c48f52';
          roundRectPath(ctx, bx, by, bw, bh, 4);
          ctx.fill();
          ctx.strokeStyle = '#472414';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#472414';
          ctx.beginPath();
          ctx.arc(lockCx, by + bh * 0.46, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Clean bottom nameplate centered inside the cream mat band (clear of bottom wood bevel)
        ctx.fillStyle = '#6f553b';
        ctx.font = fontSpec(9.2, 'bold');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('待解锁', x + cw / 2, y + ch - 11.5);
        ctx.restore();
      }

      // Register clipped visible hit-box inside the viewport so scrolled-out cards never capture taps
      const hitTop = Math.max(viewY, y);
      const hitBot = Math.min(viewY + viewH, y + ch);
      if (hitBot > hitTop + 4) {
        this.hitBoxes.push({
          id: unlocked ? 'select_level' : 'locked_level',
          x,
          y: hitTop,
          w: cw,
          h: hitBot - hitTop,
          payload: def.levelId
        });
      }
    }

    // Wooden scrollbar thumb along right edge of gallery viewport
    if (this.galleryMaxScrollY > 0) {
      const trackX = viewX + viewW - 4.5;
      const trackY = viewY + 4;
      const trackH = Math.max(24, viewH - 8);
      ctx.fillStyle = 'rgba(72, 48, 24, 0.16)';
      roundRectPath(ctx, trackX, trackY, 3.5, trackH, 2);
      ctx.fill();

      const thumbH = Math.max(28, (viewH / totalContentH) * trackH);
      const thumbY = trackY + (this.galleryScrollY / this.galleryMaxScrollY) * (trackH - thumbH);
      ctx.fillStyle = 'rgba(128, 76, 36, 0.58)';
      roundRectPath(ctx, trackX, thumbY, 3.5, thumbH, 2);
      ctx.fill();
    }

    ctx.restore();

    // 4) Bottom 3 wooden pills: 回到进度 | 排行榜 | 全家福海报
    const bGap = 6;
    const totalBarW = this.logicalW - 24;
    const wProgress = Math.floor((totalBarW - bGap * 2) * 0.29);
    const wRank = Math.floor((totalBarW - bGap * 2) * 0.34);
    const wCollage = totalBarW - bGap * 2 - wProgress - wRank;
    const progressAway = !this.isGalleryProgressVisible();

    this.drawWoodBtn(ctx, 12, bottomBarY, wProgress, bottomBarH, '回到进度', 'scroll_to_progress', {
      variant: progressAway ? 'orange' : 'wood',
      fontSize: 11.5
    });
    this.drawWoodBtn(
      ctx,
      12 + wProgress + bGap,
      bottomBarY,
      wRank,
      bottomBarH,
      rankLoading ? '排行榜' : `排行 · 第${rankInfo.myEntry.rank}名`,
      'open_leaderboard',
      {
        variant: 'wood',
        iconSprite: 'icon_star_gold',
        fontSize: 11.5
      }
    );
    const hasAnyCollage = unlockedCollages > 0;
    const firstMilestone = Math.min(COLLAGE_MILESTONE_STEP, totalLevels);
    const collageLabel = hasAnyCollage
      ? (collageSets.length > 1 ? `全家福 (${unlockedCollages}/${collageSets.length})` : '全家福海报')
      : `全家福 (${cleared}/${firstMilestone})`;
    this.drawWoodBtn(
      ctx,
      12 + wProgress + bGap + wRank + bGap,
      bottomBarY,
      wCollage,
      bottomBarH,
      collageLabel,
      'open_collage',
      {
        variant: hasAnyCollage ? 'orange' : 'wood',
        iconSprite: hasAnyCollage ? 'icon_star_gold' : undefined,
        disabled: !hasAnyCollage,
        fontSize: 11.5
      }
    );
  }

  // =========================================================================
  // MODAL OVERLAYS (07 Leaderboard, 08 Skins, 09 Collage, 10 Settings/Info)
  // =========================================================================
  /**
   * Shared Awning Carved-Wood Modal Backdrop matching 07–10 design mockups.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} title
   * @param {string} subtitle
   * @param {number} [my=58]
   * @param {number} [mh]
   */
  drawModalBackdrop(ctx, title, subtitle, my = 58, mh = this.logicalH - 96) {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 16, 36, 0.64)';
    ctx.fillRect(0, 0, this.logicalW, this.logicalH);
    ctx.restore();

    const mx = 14;
    const mw = this.logicalW - 28;
    if (this.atlas.loaded) {
      this.atlas.drawNineSlice(ctx, 'frame_modal_wood', mx, my, mw, mh, 0.36);
      this.atlas.drawSprite(ctx, 'awning_strip_red_cream', mx + 12, my - 7, mw - 24, 34);
    } else {
      ctx.save();
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, mx, my, mw, mh, 18);
      ctx.fill();
      ctx.fillStyle = '#faf0dc';
      roundRectPath(ctx, mx + 8, my + 8, mw - 16, mh - 16, 12);
      ctx.fill();
      this.drawFallbackAwning(ctx, mx + 12, my - 5, mw - 24, 28, 11);
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = '#4a2b17';
    ctx.font = fontSpec(17, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, mx + 18, my + 44);

    ctx.restore();
    this.drawRichText(ctx, subtitle, mx + 18, my + 63, 10, '#8b6340', 'left');

    this.drawWoodCircleBtn(ctx, mx + mw - 28, my + 48, 15, 'btn_circle_close', 'close_overlay');
  }

  /**
   * Draw a circular painter avatar: clipped real WeChat avatar image when loaded,
   * or a warm colored initial medallion as immediate fallback.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} r
   * @param {string | undefined} avatarUrl
   * @param {string} fallbackColor
   * @param {string} fallbackLabel
   */
  drawCircularAvatar(ctx, cx, cy, r, avatarUrl, fallbackColor, fallbackLabel) {
    if (r <= 0) return;
    const img = avatarUrl && this.cloudSync ? this.cloudSync.getAvatarImage(avatarUrl) : null;
    const imgW = img ? Number(/** @type {any} */ (img).width) : 0;
    const imgH = img ? Number(/** @type {any} */ (img).height) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = fallbackColor;
    ctx.fill();

    if (img && imgW > 0 && imgH > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = fontSpec(Math.max(9, Math.round(r * 0.92)), 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallbackLabel || '画', cx, cy + 0.5);
    }

    ctx.strokeStyle = '#5a351c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Truncate single-line text cleanly with ellipsis if wider than `maxW`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} text
   * @param {number} maxW
   * @returns {string}
   */
  fitSingleLine(ctx, text, maxW) {
    if (!text || ctx.measureText(text).width <= maxW) return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) {
      out = out.slice(0, -1);
    }
    return `${out}…`;
  }

  /**
   * 07 Leaderboard Modal (Global CloudBase Progress/Chain + WeChat Friends OpenDataContext).
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} _skin
   */
  drawLeaderboardOverlay(ctx, _skin) {
    this.hitBoxes = [];
    const hasFriends = this.hasWeChatFriendsRank();
    const activeTab = (this.rankTab === 'friends' && !hasFriends) ? 'progress' : this.rankTab;
    const rankKey = activeTab === 'chain' ? 'chain' : 'progress';
    const cloudData = this.cloudSync ? this.cloudSync.getLeaderboardData(rankKey) : null;
    const isLoadingCloud = Boolean(this.cloudSync && !cloudData && this.cloudSync.isLeaderboardLoading(rankKey));
    const rankData = buildLeaderboard(this.engine.save, rankKey, cloudData);

    const layout = this.computeLeaderboardLayout();
    const { mx, my, mw, mh, tabY, tabH, shareH, shareY, myCardH, myCardY, listX, listY, listW, listH } = layout;
    this.rankListRect = { x: listX, y: listY, w: listW, h: listH };

    const totalLevels = this.engine.levels.length;
    const cleared = this.engine.save.countCleared();
    const bestChain = this.engine.save.data.globalBestChain;
    const subtitle = activeTab === 'friends'
      ? '微信好友实时成绩（过关自动同步云端）'
      : (isLoadingCloud
        ? `全服实时排行 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`
        : (rankData.isCloud
          ? `全服实时排行 · 第 ${rankData.myEntry.rank} 名 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`
          : `当前排第 ${rankData.myEntry.rank} 名 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`));
    this.drawModalBackdrop(ctx, '画师排行榜', subtitle, my, mh);

    // Tab strip
    const tabPad = 16;
    const tabGap = 6;
    /** @type {{ id: LeaderboardTab; label: string }[]} */
    const tabs = hasFriends
      ? [
          { id: 'progress', label: '全服通关' },
          { id: 'chain', label: '全服连锁' },
          { id: 'friends', label: '微信好友' }
        ]
      : [
          { id: 'progress', label: '通关画师榜' },
          { id: 'chain', label: '最强连锁榜' }
        ];
    const tabW = (mw - tabPad * 2 - (tabs.length - 1) * tabGap) / tabs.length;
    tabs.forEach((t, i) => {
      const tx = mx + tabPad + i * (tabW + tabGap);
      this.drawWoodBtn(ctx, tx, tabY, tabW, tabH, t.label, 'switch_rank_tab', {
        variant: activeTab === t.id ? 'orange' : 'wood',
        fontSize: 11,
        payload: t.id
      });
    });

    if (activeTab === 'friends' && hasFriends) {
      // If viewport resized while open, re-sync main-domain sharedCanvas size & notify openDataContext
      const { resized } = this.syncOpenDataCanvasSize(this.rankListRect);
      if (resized) {
        this.postOpenDataShowRank();
      }
      const shared = this.platform.getOpenDataCanvas ? this.platform.getOpenDataCanvas() : null;
      ctx.save();
      // Match modal parchment backdrop so each #f4e6ce friend card stands out cleanly like Global tabs
      ctx.fillStyle = '#faf0dc';
      roundRectPath(ctx, listX, listY, listW, listH, 10);
      ctx.fill();
      if (shared && shared.width > 0 && shared.height > 0) {
        roundRectPath(ctx, listX, listY, listW, listH, 10);
        ctx.clip();
        ctx.drawImage(/** @type {CanvasImageSource} */ (/** @type {unknown} */ (shared)), listX, listY, listW, listH);
      }
      ctx.restore();
    } else if (isLoadingCloud) {
      // Calm cloud-loading state — NEVER flash fake MASTER_BENCHMARKS before CloudBase responds
      this.rankMaxScrollY = 0;
      this.rankScrollY = 0;
      ctx.save();
      ctx.fillStyle = '#faf0dc';
      roundRectPath(ctx, listX, listY, listW, listH, 10);
      ctx.fill();
      ctx.fillStyle = '#855a37';
      ctx.font = fontSpec(13, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('正在读取全服排行榜...', listX + listW / 2, listY + listH / 2 - 10);
      ctx.fillStyle = '#a07953';
      ctx.font = fontSpec(10.5, 'bold');
      ctx.fillText('实时同步画师战绩中，请稍候', listX + listW / 2, listY + listH / 2 + 12);
      ctx.restore();
    } else {
      const rowH = 40;
      const rowGap = 5;
      const totalContentH = rankData.entries.length * rowH + Math.max(0, rankData.entries.length - 1) * rowGap;
      this.rankMaxScrollY = Math.max(0, totalContentH - listH);
      this.rankScrollY = Math.max(0, Math.min(this.rankMaxScrollY, this.rankScrollY));

      ctx.save();
      roundRectPath(ctx, listX, listY, listW, listH, 10);
      ctx.clip();

      for (let i = 0; i < rankData.entries.length; i++) {
        const entry = rankData.entries[i];
        const ry = listY + i * (rowH + rowGap) - this.rankScrollY;
        if (ry + rowH < listY || ry > listY + listH) continue;

        const rowW = listW - (this.rankMaxScrollY > 0 ? 7 : 0);
        const rowSp = entry.isMe ? 'card_rank_row_me' : 'card_rank_row_normal';
        if (!this.atlas.drawNineSlice(ctx, rowSp, listX - 1, ry - 1, rowW + 2, rowH + 2, 0.35)) {
          ctx.fillStyle = entry.isMe ? '#fff0cf' : '#f4e6ce';
          roundRectPath(ctx, listX, ry, rowW, rowH, 10);
          ctx.fill();
          ctx.strokeStyle = entry.isMe ? '#f08b22' : '#d6bc96';
          ctx.lineWidth = entry.isMe ? 1.8 : 1;
          ctx.stroke();
        }

        const rx = listX + 19;
        const rcy = ry + rowH / 2;
        if (entry.rank <= 3) {
          const mSp = `medal_rank_${entry.rank}`;
          if (!this.atlas.drawSprite(ctx, mSp, rx - 11, rcy - 11, 22, 22)) {
            ctx.fillStyle = '#f2b705';
            ctx.beginPath();
            ctx.arc(rx, rcy, 10, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = entry.isMe ? '#cf5f0c' : '#805b3a';
          ctx.font = fontSpec(12, '900');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(entry.rank), rx, rcy + 0.5);
        }

        // Painter circular avatar (real WeChat portrait or colored initial medallion)
        this.drawCircularAvatar(ctx, listX + 46, rcy, 12, entry.avatarUrl, entry.avatarColor, entry.avatarLabel);

        ctx.fillStyle = entry.isMe ? '#b54d05' : '#422714';
        ctx.font = fontSpec(12, '900');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const maxNameW = Math.max(70, rowW - 168);
        ctx.fillText(this.fitSingleLine(ctx, entry.name, maxNameW), listX + 64, rcy + 0.5);

        const rightX = listX + rowW - 10;
        ctx.textAlign = 'right';
        if (activeTab === 'chain') {
          ctx.fillStyle = '#cf5f0c';
          ctx.font = fontSpec(12, '900');
          ctx.fillText(`最高 ×${entry.bestChain} 连`, rightX, ry + 14);
          this.drawRichText(ctx, `${entry.clearedCount}/${totalLevels} 画 · ★ ${entry.goldFrames}`, rightX, ry + 29, 9.5, '#855c39', 'right');
        } else {
          ctx.fillStyle = '#3d2210';
          ctx.font = fontSpec(12, '900');
          ctx.fillText(`${entry.clearedCount}/${totalLevels} 画`, rightX, ry + 14);
          this.drawRichText(ctx, `★ ${entry.goldFrames} 金框 · ×${entry.bestChain}连`, rightX, ry + 29, 9.5, '#b87e0c', 'right');
        }
      }

      if (this.rankMaxScrollY > 0) {
        const thumbH = Math.max(26, (listH / totalContentH) * listH);
        const thumbY = listY + (this.rankScrollY / this.rankMaxScrollY) * (listH - thumbH);
        ctx.fillStyle = 'rgba(130, 92, 56, 0.34)';
        roundRectPath(ctx, listX + listW - 4, thumbY, 3.5, thumbH, 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Pinned My-Rank golden bar
    ctx.save();
    ctx.fillStyle = '#ffefd0';
    ctx.strokeStyle = '#e8a215';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, listX, myCardY, listW, myCardH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#472610';
    ctx.font = fontSpec(12, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isLoadingCloud ? '我的排名：读取中...' : `我的排名：第 ${rankData.myEntry.rank} 名`,
      listX + 10,
      myCardY + 15
    );

    this.drawRichText(
      ctx,
      `${rankData.myEntry.clearedCount}/${totalLevels} 画 · ★ ${rankData.myEntry.goldFrames} · ×${rankData.myEntry.bestChain}连`,
      listX + listW - 10,
      myCardY + 15,
      11,
      '#c45b0a',
      'right',
      { weight: '900' }
    );

    ctx.fillStyle = '#875b34';
    ctx.font = fontSpec(10, 'bold');
    ctx.textAlign = 'left';
    const myHint = isLoadingCloud ? '正在同步全服最新排名...' : rankData.nextTargetHint;
    ctx.fillText(this.fitSingleLine(ctx, myHint, listW - 20), listX + 10, myCardY + 32);
    ctx.restore();

    this.drawWoodBtn(ctx, listX, shareY, listW, shareH, '分享我的战绩', 'share_rank', { variant: 'orange', fontSize: 13 });
  }

  /**
   * 08 Skins & Sound Packs Modal.
   * Shows themed mini-board + mascot swatches and per-skin unlock flows:
   * - Default: 暖木绿呢
   * - Free Gift: 星海小鲸鱼 (免费领取)
   * - 3-Day Check-in: 粉樱猫猫屋 (今日签到 / 3-day stamps)
   * - Invite 1 Friend: 翠竹熊猫院 (邀请好友)
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} _skin
   * @param {number} [nowMs=0]
   */
  drawSkinsOverlay(ctx, _skin, nowMs = 0) {
    this.hitBoxes = [];
    const unlockedCount = this.engine.save.data.unlockedSkins.length;
    const activeId = this.engine.save.getActiveSkinId();
    const checkInCount = this.engine.save.getCheckInCount();
    const checkedToday = this.engine.save.hasCheckedInToday(this.getTodayDateKey());
    const invitedCount = this.engine.save.data.invitedFriendCount;

    const mx = 14;
    const mh = Math.min(this.logicalH - 96, 494);
    const my = Math.max(54, Math.round((this.logicalH - mh) * 0.46));
    const mw = this.logicalW - 28;
    this.drawModalBackdrop(ctx, '骨牌皮肤与音色', `已收集 ${unlockedCount}/${SKINS.length} 套 · 换上喜欢的主题棋盘与治愈音色`, my, mh);

    const listX = mx + 15;
    const listW = mw - 30;
    const cardH = 88;
    const gap = 8;
    let cy = my + 82;

    for (const s of SKINS) {
      const unlocked = this.engine.save.isSkinUnlocked(s.id);
      const isActive = activeId === s.id;
      const cardSp = isActive ? 'card_rank_row_me' : 'card_rank_row_normal';
      if (!this.atlas.drawNineSlice(ctx, cardSp, listX - 1, cy - 1, listW + 2, cardH + 2, 0.35)) {
        ctx.fillStyle = isActive ? '#fff2d4' : '#f4e6ce';
        roundRectPath(ctx, listX, cy, listW, cardH, 12);
        ctx.fill();
      }

      // Miniature themed board + mascot awning + hero domino swatch
      const sx = listX + 9;
      const sw = 62;
      const sh = 58;
      const sy = cy + 20;
      ctx.save();
      if (!this.atlas.drawNineSlice(ctx, s.frameSprite, sx, sy, sw, sh, 0.16)) {
        ctx.fillStyle = s.frameOuter;
        roundRectPath(ctx, sx, sy, sw, sh, 9);
        ctx.fill();
        ctx.strokeStyle = '#4a2812';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = s.feltBg;
        roundRectPath(ctx, sx + 5, sy + 5, sw - 10, sh - 10, 6);
        ctx.fill();
      }
      // Mini themed awning (exact natural aspect) + 1:1 living mini mascot perched cleanly on top
      if (s.id !== 'warm_wood' && this.atlas.has(s.awningSprite)) {
        const af = this.atlas.frames[s.awningSprite];
        const aw = sw + 4;
        const ah = Math.round(aw * (af.h / af.w));
        this.atlas.drawSprite(ctx, s.awningSprite, sx - 2, sy + 11 - ah, aw, ah);
        const idleIdx = Math.floor(Math.max(0, nowMs) / 720) % 2;
        const mascotSp = this.atlas.has(`mascot_${s.id}_idle_${idleIdx}`)
          ? `mascot_${s.id}_idle_${idleIdx}`
          : `mascot_${s.id}_idle_0`;
        if (this.atlas.has(mascotSp)) {
          const msz = 23;
          const breath = Math.sin(nowMs * 0.003 + cy * 0.05) * 0.03;
          const mCx = sx + sw * (s.id === 'sakura_cat' ? 0.50 : 0.44);
          const mBaseY = sy + (s.id === 'bamboo_panda' ? 3 : 2);
          ctx.save();
          ctx.translate(mCx, mBaseY);
          ctx.scale(1 + breath, 1 - breath);
          this.atlas.drawSprite(ctx, mascotSp, -msz * 0.5, -msz * 0.9625, msz, msz);
          ctx.restore();
        }
      } else if (this.atlas.has(s.awningSprite)) {
        const af = this.atlas.frames[s.awningSprite];
        const aw = sw + 4;
        const ah = Math.round(aw * (af.h / af.w));
        this.atlas.drawSprite(ctx, s.awningSprite, sx - 2, sy + 10 - ah, aw, ah);
        // 4 subtle antique-brass corner pins matching the redesigned humble warm_wood frame
        const pins = [
          [sx + 4, sy + 11],
          [sx + sw - 4, sy + 11],
          [sx + 4, sy + sh - 4],
          [sx + sw - 4, sy + sh - 4]
        ];
        ctx.fillStyle = '#e5b864';
        ctx.strokeStyle = '#472112';
        ctx.lineWidth = 0.8;
        for (const [px, py] of pins) {
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (this.atlas.has('awning_strip_red_cream')) {
        this.atlas.drawSprite(ctx, 'awning_strip_red_cream', sx + 4, sy - 2, sw - 8, 10);
      }

      // Centered miniature normal domino of this skin
      const ds = 28;
      const dx = sx + (sw - ds) / 2;
      const dy = sy + 14 + (sh - 16 - ds) / 2;
      this.drawMiniDominoIcon(ctx, dx, dy, ds, '.', s);

      // Skin title & sound label
      const infoX = sx + sw + 10;
      ctx.fillStyle = '#422613';
      ctx.font = fontSpec(13.5, '900');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.name, infoX, cy + 23);

      ctx.fillStyle = '#855c39';
      ctx.font = fontSpec(10, 'bold');
      ctx.fillText(`音色：${s.soundName}`, infoX, cy + 43);

      // Unlock status / progress row
      if (unlocked) {
        const doneLabel = s.unlockType === 'default'
          ? '✓ 默认已拥有'
          : (s.unlockType === 'free_gift'
            ? '✓ 免费福利已领取'
            : (s.unlockType === 'checkin'
              ? (checkInCount >= s.unlockTarget ? '✓ 签到满 3 天已解锁' : '✓ 已通过兑换码解锁')
              : (invitedCount >= s.unlockTarget ? '✓ 邀请新好友已解锁' : '✓ 已通过兑换码解锁')));
        ctx.fillStyle = '#3f8f4d';
        ctx.font = fontSpec(10, 'bold');
        ctx.fillText(doneLabel, infoX, cy + 64);
      } else if (s.unlockType === 'free_gift') {
        ctx.fillStyle = '#d45a0a';
        ctx.font = fontSpec(10, 'bold');
        ctx.fillText('限时福利 · 直接免费送', infoX, cy + 64);
      } else if (s.unlockType === 'checkin') {
        const shown = Math.min(s.unlockTarget, checkInCount);
        const label = `签到 ${shown}/${s.unlockTarget} 天`;
        ctx.fillStyle = '#b86c14';
        ctx.font = fontSpec(10, 'bold');
        ctx.fillText(label, infoX, cy + 64);
        const labelW = ctx.measureText(label).width;
        // 3 mini check-in stamp dots right beside the label
        for (let d = 0; d < s.unlockTarget; d++) {
          const dotX = infoX + labelW + 10 + d * 14;
          const dotY = cy + 64;
          const done = d < shown;
          ctx.fillStyle = done ? '#52b362' : '#e6d4b5';
          ctx.strokeStyle = done ? '#2c6e37' : '#a8895e';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(dotX, dotY, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (done) {
            ctx.fillStyle = '#fff';
            ctx.font = fontSpec(7.5, '900');
            ctx.textAlign = 'center';
            ctx.fillText('✓', dotX, dotY + 0.5);
            ctx.textAlign = 'left';
          }
        }
      } else {
        const shown = Math.min(s.unlockTarget, invitedCount);
        ctx.fillStyle = '#b86c14';
        ctx.font = fontSpec(10, 'bold');
        ctx.fillText(`邀新友进入 ${shown}/${s.unlockTarget} 解锁`, infoX, cy + 64);
      }
      ctx.restore();

      // Right action button
      const bw = 74;
      const bh = 32;
      const bx = listX + listW - bw - 8;
      const by = cy + (cardH - bh) / 2;
      if (unlocked) {
        this.drawWoodBtn(ctx, bx, by, bw, bh, isActive ? '使用中' : '使用', 'equip_skin', {
          variant: isActive ? 'green' : 'orange',
          disabled: isActive,
          fontSize: 11,
          payload: s.id
        });
      } else if (s.unlockType === 'free_gift') {
        this.drawWoodBtn(ctx, bx, by, bw, bh, '免费领取', 'claim_free_skin', {
          variant: 'orange',
          redDot: true,
          fontSize: 11,
          payload: s.id
        });
      } else if (s.unlockType === 'checkin') {
        this.drawWoodBtn(ctx, bx, by, bw, bh, checkedToday ? '明日再来' : '今日签到', 'checkin_skin', {
          variant: checkedToday ? 'wood' : 'orange',
          redDot: !checkedToday,
          fontSize: 11,
          payload: s.id
        });
      } else {
        this.drawWoodBtn(ctx, bx, by, bw, bh, '邀请新友', 'invite_skin', {
          variant: 'orange',
          fontSize: 11,
          payload: s.id
        });
      }
      cy += cardH + gap;
    }
  }

  /**
   * 09 Milestone Graduation Collage Poster Modal (every 20 paintings per docs/02 §7.2).
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} _skin
   */
  drawCollageOverlay(ctx, _skin) {
    this.hitBoxes = [];
    const sets = this.getCollageSets();
    const activeIdx = Math.max(0, Math.min(sets.length - 1, this.collagePageIndex));
    this.collagePageIndex = activeIdx;
    const set = sets[activeIdx];
    const count = set ? set.levels.length : 0;

    const mx = 14;
    const my = 56;
    const mw = this.logicalW - 28;
    const mh = this.logicalH - 94;
    this.drawModalBackdrop(
      ctx,
      set ? set.title : '画作全家福',
      set
        ? `最高连锁 ×${this.engine.save.data.globalBestChain} · ★ ${set.goldCount}/${count} 完美金框`
        : '',
      my,
      mh
    );

    const fx = mx + 16;
    const fw = mw - 32;
    let fy = my + 78;

    // Set selector pills when multiple collage milestone sets exist (e.g. 1~20 / 21~40 / 41~50)
    if (sets.length > 1) {
      const tabH = 26;
      const tabGap = 6;
      const tabW = (fw - (sets.length - 1) * tabGap) / sets.length;
      sets.forEach((s, i) => {
        const tx = fx + i * (tabW + tabGap);
        this.drawWoodBtn(
          ctx,
          tx,
          fy,
          tabW,
          tabH,
          s.unlocked ? s.label : `${s.label}(${s.clearedCount}/${s.levels.length})`,
          'switch_collage_page',
          {
            variant: i === activeIdx ? 'orange' : 'wood',
            fontSize: s.unlocked ? 10.5 : 9,
            payload: i
          }
        );
      });
      fy += tabH + 8;
    }

    const btnY = my + mh - 54;
    const fh = Math.max(220, btnY - 12 - fy);

    ctx.save();
    ctx.fillStyle = '#92ab78';
    roundRectPath(ctx, fx, fy, fw, fh, 12);
    ctx.fill();
    ctx.strokeStyle = '#e8a81c';
    ctx.lineWidth = 3.5;
    roundRectPath(ctx, fx, fy, fw, fh, 12);
    ctx.stroke();
    ctx.restore();

    if (set) {
      const clearedMap = this.engine.save.data.clearedLevels;
      const cols = count <= 12 ? 2 : 4;
      const rows = Math.max(1, Math.ceil(count / cols));
      const pad = 8;
      const gap = 5;
      const cw = (fw - pad * 2 - (cols - 1) * gap) / cols;
      const ch = (fh - pad * 2 - (rows - 1) * gap) / rows;
      for (let i = 0; i < count; i++) {
        const lv = set.levels[i];
        const x = fx + pad + (i % cols) * (cw + gap);
        const y = fy + pad + Math.floor(i / cols) * (ch + gap);
        const isCleared = Boolean(clearedMap[lv.def.levelId]);
        ctx.save();
        ctx.fillStyle = isCleared ? 'rgba(255, 251, 240, 0.24)' : 'rgba(60, 48, 32, 0.16)';
        roundRectPath(ctx, x, y, cw, ch, 6);
        ctx.fill();
        if (isCleared) {
          this.drawMiniArt(ctx, lv, x + 4, y + 3, cw - 8, ch - 16);
          ctx.font = fontSpec(count <= 12 ? 10 : 8.5, 'bold');
          drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 6, '#fff9ec', '#3d4c2a', 1.8);
        } else {
          ctx.fillStyle = 'rgba(255, 249, 236, 0.72)';
          ctx.font = fontSpec(11, '900');
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`第${lv.def.levelId}关`, x + cw / 2, y + ch / 2);
        }
        ctx.restore();
      }
    }

    const halfW = (fw - 8) / 2;
    const canExport = Boolean(set && set.unlocked);
    this.drawWoodBtn(ctx, fx, btnY, halfW, 38, '保存海报', 'save_collage', {
      variant: 'wood',
      disabled: !canExport,
      fontSize: 12
    });
    this.drawWoodBtn(ctx, fx + halfW + 8, btnY, halfW, 38, '分享全家福', 'share_collage', {
      variant: 'orange',
      disabled: !canExport,
      fontSize: 12
    });
  }

  /**
   * 10 Settings & Compliance Info Modal:
   * - WeChat Profile & CloudBase sync row (avatar + nickname + transparent native UserInfoButton anchor)
   * - BGM / SFX / Haptics toggles
   * - Gift Redeem Code row (supports admin code 888168)
   * - CADPA 8+ & Health Advice card
   * - Bottom actions (Feedback / Privacy / Confirm)
   * @param {CanvasRenderingContext2D} ctx
   * @param {SkinDef} _skin
   */
  drawInfoOverlay(ctx, _skin) {
    this.hitBoxes = [];
    const mx = 14;
    const mh = Math.min(this.logicalH - 58, 548);
    const my = Math.max(28, Math.round((this.logicalH - mh) * 0.48));
    const mw = this.logicalW - 28;
    const cloudSynced = Boolean(this.cloudSync && this.cloudSync.ready);
    this.drawModalBackdrop(
      ctx,
      '设置与关于',
      `${GAME_TITLE} v${GAME_VERSION} · ${cloudSynced ? '云端跨设备同步' : '原创休闲益智'}`,
      my,
      mh
    );

    const ix = mx + 16;
    const iw = mw - 32;
    const muted = this.engine.save.data.settings.muted;
    const bgmEnabled = this.engine.save.data.settings.bgmEnabled;
    const haptics = this.engine.save.data.settings.haptics;
    const profile = this.engine.save.data.profile;
    const hasProfile = Boolean(profile.nickname || profile.avatarUrl);

    // 1) WeChat Profile & Cloud Sync Row
    const profY = my + 74;
    const profH = 48;
    if (!this.atlas.drawNineSlice(ctx, 'card_rank_row_me', ix - 1, profY - 1, iw + 2, profH + 2, 0.35)) {
      ctx.fillStyle = '#fff0cf';
      roundRectPath(ctx, ix, profY, iw, profH, 10);
      ctx.fill();
    }
    const displayNick = profile.nickname || '未授权微信画师';
    this.drawCircularAvatar(
      ctx,
      ix + 24,
      profY + profH / 2,
      16,
      profile.avatarUrl,
      '#e67e22',
      displayNick.slice(0, 1) || '画'
    );

    const authBtnW = 72;
    const authBtnH = 28;
    const authBtnX = ix + iw - authBtnW - 8;
    const authBtnY = profY + (profH - authBtnH) / 2;

    ctx.save();
    ctx.fillStyle = '#422613';
    ctx.font = fontSpec(12, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const maxNickW = Math.max(80, authBtnX - (ix + 48) - 6);
    ctx.fillText(this.fitSingleLine(ctx, displayNick, maxNickW), ix + 48, profY + 16);

    const statusDotCol = cloudSynced ? '#43a858' : '#d6932b';
    ctx.fillStyle = statusDotCol;
    ctx.beginPath();
    ctx.arc(ix + 52, profY + 33, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7c5636';
    ctx.font = fontSpec(9.5, 'bold');
    const statusTxt = this.cloudSync ? this.cloudSync.getStatusLabel() : '本地存档模式';
    ctx.fillText(this.fitSingleLine(ctx, statusTxt, maxNickW - 10), ix + 59, profY + 33.5);
    ctx.restore();

    this.drawWoodBtn(ctx, authBtnX, authBtnY, authBtnW, authBtnH, hasProfile ? '更新头像' : '授权头像', 'auth_profile', {
      variant: hasProfile ? 'wood' : 'orange',
      fontSize: 10.5
    });
    this.userInfoRect = { x: authBtnX, y: authBtnY, w: authBtnW, h: authBtnH };

    // 2) Audio & Haptics Toggle Rows
    /**
     * @param {number} ry
     * @param {string} title
     * @param {string} sub
     * @param {boolean} isOn
     * @param {string} btnId
     */
    const drawToggleRow = (ry, title, sub, isOn, btnId) => {
      const rh = 38;
      if (!this.atlas.drawNineSlice(ctx, 'card_rank_row_normal', ix - 1, ry - 1, iw + 2, rh + 2, 0.35)) {
        ctx.fillStyle = '#f3e4c9';
        roundRectPath(ctx, ix, ry, iw, rh, 10);
        ctx.fill();
      }
      ctx.save();
      ctx.fillStyle = '#422613';
      ctx.font = fontSpec(11.5, '900');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, ix + 11, ry + 13);
      ctx.fillStyle = '#855c39';
      ctx.font = fontSpec(9, 'bold');
      ctx.fillText(sub, ix + 11, ry + 27.5);
      ctx.restore();

      const tw = 44;
      const th = 23;
      const tx = ix + iw - tw - 10;
      const ty = ry + (rh - th) / 2;
      const sp = isOn ? 'toggle_on' : 'toggle_off';
      if (!this.atlas.drawSprite(ctx, sp, tx - 2, ty - 2, tw + 4, th + 4)) {
        ctx.fillStyle = isOn ? '#5ab868' : '#a8927a';
        roundRectPath(ctx, tx, ty, tw, th, 12);
        ctx.fill();
      }
      this.hitBoxes.push({ id: btnId, x: ix, y: ry, w: iw, h: rh });
    };

    drawToggleRow(
      my + 128,
      '微风画室背景音乐',
      muted ? '总音效已静音 · 点击可恢复音乐' : '木吉他、竖琴与风笛轻柔治愈长曲',
      bgmEnabled && !muted,
      'toggle_bgm'
    );
    drawToggleRow(my + 171, '治愈风铃与卡林巴音效', '开启后奏响 G 调木琴、风铃与水滴音效', !muted, 'toggle_mute');
    drawToggleRow(my + 214, '连锁推倒震动反馈', '开启后每次倒牌伴随细腻轻震动', haptics, 'toggle_haptics');

    // 3) Gift Redeem Code Row
    const rdY = my + 258;
    const rdH = 42;
    if (!this.atlas.drawNineSlice(ctx, 'card_rank_row_normal', ix - 1, rdY - 1, iw + 2, rdH + 2, 0.35)) {
      ctx.fillStyle = '#f3e4c9';
      roundRectPath(ctx, ix, rdY, iw, rdH, 10);
      ctx.fill();
    }
    ctx.save();
    ctx.fillStyle = '#422613';
    ctx.font = fontSpec(11.5, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('礼包兑换码', ix + 11, rdY + 14.5);
    ctx.fillStyle = '#855c39';
    ctx.font = fontSpec(9.2, 'bold');
    const redeemedAll = this.engine.save.data.unlockedSkins.length >= SKINS.length;
    ctx.fillText(redeemedAll ? '已解锁全部皮肤 · 仍可输入新兑换码' : '输入兑换码解锁限定皮肤与福利', ix + 11, rdY + 29.5);
    ctx.restore();

    const rdBtnW = 68;
    const rdBtnH = 28;
    this.drawWoodBtn(ctx, ix + iw - rdBtnW - 8, rdY + (rdH - rdBtnH) / 2, rdBtnW, rdBtnH, '去兑换', 'open_redeem', {
      variant: 'orange',
      fontSize: 11
    });

    // 4) CADPA 8+ & Health Advice Card
    const cy = my + 307;
    const fbY = my + mh - 56;
    const ch = Math.max(146, Math.min(164, fbY - 12 - cy));
    if (!this.atlas.drawNineSlice(ctx, 'card_parchment_panel', ix - 1, cy - 1, iw + 2, ch + 2, 0.35)) {
      ctx.fillStyle = '#f5e8d0';
      roundRectPath(ctx, ix, cy, iw, ch, 12);
      ctx.fill();
    }

    if (!this.atlas.drawSprite(ctx, 'badge_cadpa_8plus', ix + 12, cy + 10, 34, 20)) {
      ctx.fillStyle = '#4fb866';
      roundRectPath(ctx, ix + 12, cy + 10, 32, 18, 4);
      ctx.fill();
    }

    ctx.save();
    ctx.fillStyle = '#422613';
    ctx.font = fontSpec(12, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('适龄提示：CADPA 8+', ix + 52, cy + 20);

    ctx.fillStyle = '#6c492d';
    ctx.font = fontSpec(9.5, 'bold');
    ctx.fillText('轻量像素益智解谜，无内购付费、无暴力内容。', ix + 12, cy + 39);

    ctx.strokeStyle = 'rgba(140, 100, 62, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ix + 12, cy + 50);
    ctx.lineTo(ix + iw - 12, cy + 50);
    ctx.stroke();

    ctx.fillStyle = '#422613';
    ctx.font = fontSpec(11.5, '900');
    ctx.textAlign = 'center';
    ctx.fillText('【健康游戏忠告】', ix + iw / 2, cy + 64);
    ctx.fillStyle = '#5e3f27';
    ctx.font = fontSpec(10.5, 'bold');
    const lineStep = ch >= 158 ? 17.5 : 16;
    ['抵制不良游戏，拒绝盗版游戏。', '注意自我保护，谨防受骗上当。', '适度游戏益脑，沉迷游戏伤身。', '合理安排时间，享受健康生活。'].forEach((l, i) => {
      ctx.fillText(l, ix + iw / 2, cy + 83 + i * lineStep);
    });
    ctx.restore();

    // 5) Bottom action row (Feedback / Privacy / Close)
    const fbGap = 6;
    const fbW = Math.floor((iw - fbGap * 2) * 0.32);
    const okW = iw - fbW * 2 - fbGap * 2;
    this.drawWoodBtn(ctx, ix, fbY, fbW, 34, '意见反馈', 'open_feedback', { variant: 'wood', fontSize: 11.5 });
    this.feedbackRect = { x: ix, y: fbY, w: fbW, h: 34 };
    this.drawWoodBtn(ctx, ix + fbW + fbGap, fbY, fbW, 34, '隐私指引', 'open_privacy', { variant: 'wood', fontSize: 11.5 });
    this.drawWoodBtn(ctx, ix + fbW * 2 + fbGap * 2, fbY, okW, 34, '我知道了', 'close_overlay', { variant: 'orange', fontSize: 12.5 });
  }

  /**
   * Render a crisp miniature pixel artwork centered inside `(x, y, w, h)`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CompiledLevel} lv
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   */
  drawMiniArt(ctx, lv, x, y, w, h) {
    if (this.isHdMode(lv)) {
      const sub = Math.min((w - 2) / lv.hdW, (h - 2) / lv.hdH);
      if (sub < 1) return;
      const ox = x + (w - sub * lv.hdW) / 2;
      const oy = y + (h - sub * lv.hdH) / 2;
      const out = Math.max(1, Math.min(2, sub * 0.34));
      ctx.save();
      ctx.fillStyle = '#3b2216';
      for (let hy = 0; hy < lv.hdH; hy++) {
        for (let hx = 0; hx < lv.hdW; hx++) {
          if (!lv.hdColors[hy * lv.hdW + hx]) continue;
          ctx.fillRect(
            ox + hx * sub - out,
            oy + hy * sub - out,
            sub + out * 2 + 0.3,
            sub + out * 2 + 0.3
          );
        }
      }
      for (let hy = 0; hy < lv.hdH; hy++) {
        for (let hx = 0; hx < lv.hdW; hx++) {
          const ch = lv.hdColors[hy * lv.hdW + hx];
          if (!ch) continue;
          const rightFilled = hx + 1 < lv.hdW && Boolean(lv.hdColors[hy * lv.hdW + (hx + 1)]);
          const botFilled = hy + 1 < lv.hdH && Boolean(lv.hdColors[(hy + 1) * lv.hdW + hx]);
          ctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
          ctx.fillRect(
            ox + hx * sub,
            oy + hy * sub,
            sub + (rightFilled ? 0.6 : 0),
            sub + (botFilled ? 0.6 : 0)
          );
        }
      }
      ctx.restore();
      return;
    }

    const cs = Math.floor(Math.min(w / lv.W, h / lv.H));
    if (cs < 2) return;
    const ox = x + (w - cs * lv.W) / 2;
    const oy = y + (h - cs * lv.H) / 2;
    for (let gy = 0; gy < lv.H; gy++) {
      for (let gx = 0; gx < lv.W; gx++) {
        const ch = lv.colors[gy * lv.W + gx];
        if (!ch) continue;
        ctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
        roundRectPath(ctx, ox + gx * cs, oy + gy * cs, Math.max(1, cs - 0.6), Math.max(1, cs - 0.6), Math.max(1, cs * 0.16));
        ctx.fill();
      }
    }
  }

  /**
   * Generate an offscreen high-res Graduation Collage canvas for the active milestone set ready for saving to photo album.
   * @returns {CanvasLike}
   */
  renderCollageExportCanvas() {
    const sets = this.getCollageSets();
    const set = sets[Math.max(0, Math.min(sets.length - 1, this.collagePageIndex))] || sets[0];
    const items = set ? set.levels : this.engine.levels;
    const count = items.length;

    const W = 750;
    const H = 1000;
    const c = this.platform.createOffscreenCanvas(W, H);
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    this.atlas.drawBgCover(ctx, W, H);
    this.atlas.drawNineSlice(ctx, 'frame_modal_wood', 30, 48, W - 60, H - 96, 0.72);
    this.atlas.drawSprite(ctx, 'awning_strip_red_cream', 54, 34, W - 108, 66);
    ctx.fillStyle = '#4a2b17';
    ctx.font = fontSpec(34, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`《推倒一幅画》${set ? set.title : '全家福'}`, W / 2, 134);
    this.drawRichText(
      ctx,
      `最高连锁 ×${this.engine.save.data.globalBestChain} · ★ ${set ? set.goldCount : this.engine.save.countGoldFrames()}/${count} 完美金框`,
      W / 2,
      172,
      20,
      '#8b6340',
      'center'
    );

    const fx = 66;
    const fy = 204;
    const fw = W - 132;
    const fh = 708;
    ctx.fillStyle = '#92ab78';
    roundRectPath(ctx, fx, fy, fw, fh, 20);
    ctx.fill();
    ctx.strokeStyle = '#e8a81c';
    ctx.lineWidth = 6;
    ctx.stroke();

    const cols = count <= 12 ? 2 : 4;
    const rows = Math.max(1, Math.ceil(count / cols));
    const pad = 14;
    const gap = 10;
    const cw = (fw - pad * 2 - (cols - 1) * gap) / cols;
    const ch = (fh - pad * 2 - (rows - 1) * gap) / rows;
    for (let i = 0; i < count; i++) {
      const lv = items[i];
      const x = fx + pad + (i % cols) * (cw + gap);
      const y = fy + pad + Math.floor(i / cols) * (ch + gap);
      ctx.fillStyle = 'rgba(255,251,240,0.22)';
      roundRectPath(ctx, x, y, cw, ch, 10);
      ctx.fill();
      this.drawMiniArt(ctx, lv, x + 8, y + 6, cw - 16, ch - 28);
      ctx.font = fontSpec(count <= 12 ? 18 : 15, 'bold');
      drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 11, '#fff9ec', '#3d4c2a', 2.8);
    }
    return c;
  }
}
