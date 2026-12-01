// @ts-check
/**
 * Scheme B (4x4 sub-pixel per domino) level painting atlas loader & crisp pixel-art renderer.
 *
 * Architecture:
 * - Loads `assets/level_art_4x4.json` + `assets/level_art_4x4.png` concurrently at startup.
 * - Strictly validates each frame's `gridW`/`gridH`/`scale` against the active `CompiledLevel`
 *   so mismatched silhouettes gracefully fall back to the level's `2x2` `hdArt` instead of clipping.
 * - Uses `imageSmoothingEnabled = false` and enforces `w > 0 && h > 0` on all `drawImage` calls
 *   (iOS CoreGraphics safety rule).
 */

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').LevelArtFrame} LevelArtFrame */
/** @typedef {import('../../../types/domain.d.ts').LevelArtManifest} LevelArtManifest */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

export const LEVEL_ART_ATLAS_JSON = 'assets/level_art_4x4.json';
export const LEVEL_ART_ATLAS_PNG = 'assets/level_art_4x4.png';

export class LevelArtAtlas {
  /** @param {IPlatformAdapter} platform */
  constructor(platform) {
    this.platform = platform;
    /** @type {CanvasImageSource | null} */
    this.sheetImage = null;
    /** @type {Record<string, LevelArtFrame>} */
    this.frames = {};
    this.subScale = 4;
    this.loaded = false;
  }

  /**
   * Load the packed Scheme B 4x4 level art spritesheet and manifest.
   * Gracefully degrades to `loaded = false` when absent so legacy 2x2 rendering keeps working.
   * @returns {Promise<void>}
   */
  async load() {
    try {
      const [rawManifest, sheetImg] = await Promise.all([
        this.platform.loadJson(LEVEL_ART_ATLAS_JSON).catch(() => null),
        this.platform.loadImage
          ? this.platform.loadImage(LEVEL_ART_ATLAS_PNG).catch(() => null)
          : Promise.resolve(null)
      ]);
      const manifest = /** @type {LevelArtManifest | null} */ (rawManifest);
      if (manifest && typeof manifest === 'object' && manifest.levels && typeof manifest.levels === 'object') {
        this.frames = manifest.levels;
        if (typeof manifest.subScale === 'number' && manifest.subScale >= 2) {
          this.subScale = manifest.subScale;
        }
      }
      this.sheetImage = sheetImg;
      this.loaded = Boolean(this.sheetImage && Object.keys(this.frames).length > 0);
    } catch {
      this.loaded = false;
    }
  }

  /**
   * Resolve and dimension-validate the Scheme B sprite frame for `(levelId, gridW, gridH)`.
   * @param {number} levelId
   * @param {number} gridW
   * @param {number} gridH
   * @returns {LevelArtFrame | null}
   */
  getFrame(levelId, gridW, gridH) {
    if (!this.sheetImage) return null;
    const f = this.frames[String(levelId)];
    if (!f) return null;
    const scale = f.scale || this.subScale;
    if (
      scale < 2 ||
      f.gridW !== gridW ||
      f.gridH !== gridH ||
      f.w !== gridW * scale ||
      f.h !== gridH * scale ||
      f.w <= 0 ||
      f.h <= 0
    ) {
      return null;
    }
    return f;
  }

  /**
   * Whether `level` has a valid loaded Scheme B sprite frame matching its domino dimensions.
   * @param {CompiledLevel | null | undefined} level
   * @returns {boolean}
   */
  hasLevel(level) {
    if (!level) return false;
    return Boolean(this.getFrame(level.def.levelId, level.W, level.H));
  }

  /**
   * Draw one domino cell's `scale x scale` (e.g. `4x4`) crisp pixel-art sub-tile.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CompiledLevel} level
   * @param {number} gx
   * @param {number} gy
   * @param {number} dx
   * @param {number} dy
   * @param {number} dw
   * @param {number} dh
   * @returns {boolean}
   */
  drawCell(ctx, level, gx, gy, dx, dy, dw, dh) {
    if (!this.sheetImage || dw <= 0 || dh <= 0) return false;
    const f = this.getFrame(level.def.levelId, level.W, level.H);
    if (!f) return false;
    const scale = f.scale || this.subScale;
    if (gx < 0 || gy < 0 || gx >= f.gridW || gy >= f.gridH) return false;
    const sx = f.x + gx * scale;
    const sy = f.y + gy * scale;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sheetImage, sx, sy, scale, scale, dx, dy, dw, dh);
    ctx.restore();
    return true;
  }

  /**
   * Draw the full seamless Scheme B pixel-art painting for `level`.
   * Used by victory fused cache, gallery cards, splash screen, and collage posters.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CompiledLevel} level
   * @param {number} dx
   * @param {number} dy
   * @param {number} dw
   * @param {number} dh
   * @returns {boolean}
   */
  drawFull(ctx, level, dx, dy, dw, dh) {
    if (!this.sheetImage || dw <= 0 || dh <= 0) return false;
    const f = this.getFrame(level.def.levelId, level.W, level.H);
    if (!f) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sheetImage, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
    ctx.restore();
    return true;
  }
}
