// @ts-check
import { drawArtFinish } from './art-contour.js';
import { ART_PALETTE } from '../core/constants.js';
import { UI_COLORS } from './ui-tokens.js';

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').CanvasLike} CanvasLike */
/** @typedef {{ canvas: CanvasLike; pad: number; scX: number; scY: number; phaseX: number; phaseY: number; physW: number; physH: number }} MiniArtCacheEntry */

/**
 * Render a crisp 1x1 outlined pixel artwork directly via `fillRect` centered inside `(x, y, w, h)`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} lv
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
export function drawMiniArtDirect(ctx, lv, x, y, w, h) {
  const sub = Math.min((w - 2) / lv.W, (h - 2) / lv.H);
  if (sub < 0.8) return;
  const ox = x + (w - sub * lv.W) / 2;
  const oy = y + (h - sub * lv.H) / 2;
  const out = Math.max(0.8, Math.min(1.8, sub * 0.21));
  const depth = Math.min(0.95, sub * 0.10);
  const px = Array.from({ length: lv.W + 1 }, (_, i) => ox + i * sub);
  const py = Array.from({ length: lv.H + 1 }, (_, j) => oy + j * sub);
  ctx.save();
  if (sub >= 5) {
    ctx.fillStyle = UI_COLORS.pixel.miniShadow;
    for (let gy = 0; gy < lv.H; gy++) {
      for (let gx = 0; gx < lv.W; gx++) {
        const i = gy * lv.W + gx;
        if (!lv.colors[i] || lv.colors[i + lv.W]) continue;
        ctx.fillRect(px[gx] - out + depth, py[gy + 1] + out, sub + out * 2, 2 * depth);
      }
    }
  }
  ctx.fillStyle = UI_COLORS.pixel.contourDark;
  for (let gy = 0; gy < lv.H; gy++) {
    for (let gx = 0; gx < lv.W; gx++) {
      if (!lv.colors[gy * lv.W + gx]) continue;
      ctx.fillRect(px[gx] - out, py[gy] - out, sub + out * 2, sub + out * 2 + depth);
    }
  }
  for (let gy = 0; gy < lv.H; gy++) {
    for (let gx = 0; gx < lv.W; gx++) {
      const i = gy * lv.W + gx;
      const ch = lv.colors[i];
      if (!ch) continue;
      const rightFilled = gx + 1 < lv.W && lv.colors[i + 1];
      ctx.fillStyle = ART_PALETTE[ch] || UI_COLORS.pixel.fallbackOrange;
      ctx.fillRect(px[gx], py[gy], sub + (rightFilled ? 0.55 : 0), sub + (lv.colors[i + lv.W] ? 0.55 : 0));
    }
  }
  drawArtFinish(ctx, lv, px, py, sub);
  ctx.restore();
}

/**
 * Bounded LRU offscreen thumbnail cache for gallery and collage mini-art cards.
 * Bakes at exact physical pixel alignment for 1:1 visual parity and smooth scrolling cache hits.
 */
export class MiniArtCache {
  /**
   * @param {IPlatformAdapter | null | undefined} platform
   * @param {number} [maxEntries=48]
   */
  constructor(platform, maxEntries = 48) {
    this.platform = platform || null;
    this.maxEntries = Math.max(8, maxEntries);
    /** @type {Map<string, MiniArtCacheEntry>} */
    this.entries = new Map();
  }

  /** Evict all cached thumbnails (e.g. when device pixel ratio or logical scale changes on resize). */
  clear() {
    this.entries.clear();
  }

  /**
   * Blit a cached offscreen thumbnail into `(x, y, w, h)` if eligible and supported.
   * Returns `false` when the caller should fall back to direct `fillRect` drawing.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CompiledLevel} lv
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {number} pxScale
   * @returns {boolean}
   */
  draw(ctx, lv, x, y, w, h, pxScale) {
    if (!(w > 0 && h > 0)) return true;
    if (Math.min((w - 2) / lv.W, (h - 2) / lv.H) < 0.8) return true;
    if (w > 160 || h > 160) return false;
    if (!this.platform || typeof this.platform.createOffscreenCanvas !== 'function' || typeof ctx.drawImage !== 'function') {
      return false;
    }

    const safeScale = Number.isFinite(pxScale) && pxScale > 0 ? pxScale : 1;
    let scX = safeScale, scY = safeScale, trX = 0, trY = 0, hasTransform = false;
    if (typeof ctx.getTransform === 'function') {
      try {
        const m = ctx.getTransform();
        if (m && Number.isFinite(m.a) && Number.isFinite(m.d) && m.a > 0 && m.d > 0) {
          if (Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4) return false;
          scX = m.a; scY = m.d; trX = m.e; trY = m.f; hasTransform = true;
        }
      } catch {
        // ignore read-only or unavailable transform
      }
    }

    const bw = Math.max(1, Math.round(w));
    const bh = Math.max(1, Math.round(h));
    const dprQ = Math.max(1, Math.min(2, Math.round(safeScale * 2) / 2));
    const key = `${lv.def.levelId}_${bw}_${bh}_${dprQ}`;
    const pad = 2;

    let entry = this.entries.get(key);
    if (entry) {
      this.entries.delete(key);
      this.entries.set(key, entry);
    } else {
      const normalScale = hasTransform && Math.abs(scX - safeScale) < 1e-3 && Math.abs(scY - safeScale) < 1e-3;
      const bakeScX = normalScale ? scX : safeScale;
      const bakeScY = normalScale ? scY : safeScale;
      const physX = normalScale ? (trX + (x - pad) * bakeScX) : 0;
      const physY = normalScale ? (trY + (y - pad) * bakeScY) : 0;
      const baked = this.bake(lv, w, h, pad, bakeScX, bakeScY, normalScale ? physX - Math.floor(physX) : 0, normalScale ? physY - Math.floor(physY) : 0);
      if (!baked) return false;
      if (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey !== undefined) this.entries.delete(oldestKey);
      }
      this.entries.set(key, baked);
      entry = baked;
    }

    if (!(entry.canvas.width > 0 && entry.canvas.height > 0 && entry.physW > 0 && entry.physH > 0)) return false;
    const src = /** @type {CanvasImageSource} */ (/** @type {unknown} */ (entry.canvas));
    if (hasTransform && typeof ctx.setTransform === 'function' && Math.abs(scX - entry.scX) < 1e-4 && Math.abs(scY - entry.scY) < 1e-4) {
      const dstX = trX + (x - entry.pad) * scX - entry.phaseX;
      const dstY = trY + (y - entry.pad) * scY - entry.phaseY;
      if (Math.abs(dstX - Math.round(dstX)) < 1e-3 && Math.abs(dstY - Math.round(dstY)) < 1e-3) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(src, 0, 0, entry.physW, entry.physH, Math.round(dstX), Math.round(dstY), entry.physW, entry.physH);
        ctx.restore();
        return true;
      }
    }
    const drawW = entry.physW / entry.scX;
    const drawH = entry.physH / entry.scY;
    if (!(drawW > 0 && drawH > 0)) return false;
    ctx.drawImage(src, 0, 0, entry.physW, entry.physH, x - entry.pad - entry.phaseX / entry.scX, y - entry.pad - entry.phaseY / entry.scY, drawW, drawH);
    return true;
  }

  /**
   * Pre-bake a single level thumbnail onto a padded offscreen canvas at exact physical pixel alignment.
   * @param {CompiledLevel} lv
   * @param {number} w
   * @param {number} h
   * @param {number} pad
   * @param {number} scX
   * @param {number} scY
   * @param {number} phaseX
   * @param {number} phaseY
   * @returns {MiniArtCacheEntry | null}
   */
  bake(lv, w, h, pad, scX, scY, phaseX, phaseY) {
    if (!this.platform || typeof this.platform.createOffscreenCanvas !== 'function') return null;
    const physW = Math.max(1, Math.ceil((w + pad * 2) * scX + phaseX));
    const physH = Math.max(1, Math.ceil((h + pad * 2) * scY + phaseY));
    const canvas = this.platform.createOffscreenCanvas(physW, physH);
    if (!canvas || !(canvas.width > 0) || !(canvas.height > 0)) return null;
    const octx = canvas.getContext('2d');
    if (!octx || typeof octx.scale !== 'function' || typeof octx.clearRect !== 'function' || typeof octx.fillRect !== 'function') {
      return null;
    }

    octx.save();
    octx.clearRect(0, 0, canvas.width, canvas.height);
    if (typeof octx.setTransform === 'function') octx.setTransform(scX, 0, 0, scY, phaseX, phaseY);
    else octx.scale(scX, scY);
    drawMiniArtDirect(octx, lv, pad, pad, w, h);
    octx.restore();
    return { canvas, pad, scX, scY, phaseX, phaseY, physW, physH };
  }
}
