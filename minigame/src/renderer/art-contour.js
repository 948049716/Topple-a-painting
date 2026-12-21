// @ts-check
/**
 * Pixel-art readability helpers (v1.0.0 P3 recognizability pass).
 *
 * At <=16x16 a painting is mostly read through *where colors change*. When the finished artwork is
 * shown large (whole board) adjacent parts with clearly different value/hue melt into flat blocks.
 * These helpers compute a soft storybook "seam" (darkened-tone 1~2px contour) between contrasting
 * neighbor pixels so lens vs. body, face vs. wool, etc. separate instantly — WITHOUT altering any
 * level data (types / sol / tight-bound proofs stay untouched).
 *
 * Pure functions + `fillRect` only (zero drawImage, zero shadowBlur / radial gradients).
 */
import { ART_PALETTE } from '../core/constants.js';
import { UI_COLORS } from './ui-tokens.js';

/** Luminance difference that always deserves a seam (value contrast). */
export const SEAM_LUMA_DIFF = 0.15;
/** RGB channel-sum difference that deserves a seam even at similar value (hue contrast). */
export const SEAM_RGB_DIFF = 165;
/** Seam tone = darker of the two colors multiplied by this factor. */
export const SEAM_DARKEN = 0.52;

/**
 * @param {string} hex `#rrggbb`
 * @returns {[number, number, number]}
 */
export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return [0, 0, 0];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Perceptual (Rec.601) luma in [0, 1].
 * @param {[number, number, number]} rgb
 */
export function luma(rgb) {
  return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
}

/** @type {Map<string, string | null>} */
const seamCache = new Map();

/**
 * Seam color between two palette codes, or `null` when they are similar enough to read as one
 * material (e.g. cream wool highlight vs. cream wool, soft shading steps).
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {string | null}
 */
export function getArtSeamColor(a, b) {
  if (!a || !b || a === b) return null;
  const key = a < b ? `${a}${b}` : `${b}${a}`;
  const cached = seamCache.get(key);
  if (cached !== undefined) return cached;
  const ha = ART_PALETTE[a];
  const hb = ART_PALETTE[b];
  let res = null;
  if (ha && hb) {
    const ca = hexToRgb(ha);
    const cb = hexToRgb(hb);
    const la = luma(ca);
    const lb = luma(cb);
    const rgbDiff = Math.abs(ca[0] - cb[0]) + Math.abs(ca[1] - cb[1]) + Math.abs(ca[2] - cb[2]);
    if (Math.abs(la - lb) >= SEAM_LUMA_DIFF || rgbDiff >= SEAM_RGB_DIFF) {
      const dark = la <= lb ? ca : cb;
      const k = SEAM_DARKEN;
      res = `rgba(${Math.round(dark[0] * k)}, ${Math.round(dark[1] * k)}, ${Math.round(dark[2] * k)}, 0.86)`;
    }
  }
  seamCache.set(key, res);
  return res;
}

/**
 * Draw contrast seams between adjacent painted pixels.
 * `px[i]` / `py[j]` are the snapped logical boundaries of column `i` / row `j` (length W+1 / H+1).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ArrayLike<string | null>} colors row-major palette codes (`null` = empty)
 * @param {number} W
 * @param {number} H
 * @param {number[]} px
 * @param {number[]} py
 * @param {number} lineW logical seam thickness
 * @returns {number} number of seam segments drawn
 */
export function drawArtSeams(ctx, colors, W, H, px, py, lineW) {
  if (!(lineW > 0)) return 0;
  const half = lineW * 0.5;
  let n = 0;
  for (let gy = 0; gy < H; gy++) {
    for (let gx = 0; gx < W; gx++) {
      const c = colors[gy * W + gx];
      if (!c) continue;
      if (gx + 1 < W) {
        const seam = getArtSeamColor(c, colors[gy * W + gx + 1]);
        if (seam) {
          ctx.fillStyle = seam;
          ctx.fillRect(px[gx + 1] - half, py[gy], lineW, py[gy + 1] - py[gy]);
          n++;
        }
      }
      if (gy + 1 < H) {
        const seam = getArtSeamColor(c, colors[(gy + 1) * W + gx]);
        if (seam) {
          ctx.fillStyle = seam;
          ctx.fillRect(px[gx], py[gy + 1] - half, px[gx + 1] - px[gx], lineW);
          n++;
        }
      }
    }
  }
  return n;
}

/**
 * Light the edges of connected color patches. Shared edges of the same color
 * stay flat, so a large region reads as one shape even on the biggest board.
 * Use the same boundaries as the base fill, including snapped victory tiles.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('../../../types/domain.d.ts').CompiledLevel} level
 * @param {number[]} px
 * @param {number[]} py
 * @param {number} step
 */
export function drawArtFinish(ctx, level, px, py, step) {
  const { W, H, colors } = level;
  const ink = UI_COLORS.pixel;
  // At gallery scale keep the main light and shadow. Subpixel side strips
  // and specular dots would compete with small features like a single eye.
  const large = step >= 5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = colors[i];
      if (!c) continue;
      const w = px[x + 1] - px[x], h = py[y + 1] - py[y];
      const top = y === 0 || colors[i - W] !== c;
      const bottom = y + 1 === H || colors[i + W] !== c;
      const left = x === 0 || colors[i - 1] !== c;
      const right = x + 1 === W || colors[i + 1] !== c;
      const hi = top && c !== 'K' && c !== 'b' ? h * 0.19 : 0;
      const lo = bottom ? h * 0.20 : 0;
      if (hi) {
        ctx.fillStyle = ink.fusedTopHighlight;
        ctx.fillRect(px[x], py[y], w, hi);
      }
      if (lo) {
        ctx.fillStyle = ink.fusedBotShadow;
        ctx.fillRect(px[x], py[y + 1] - lo, w, lo);
      }
      if (!large) continue;
      if (left) {
        ctx.fillStyle = ink.fusedLeftLight;
        ctx.fillRect(px[x], py[y] + hi, w * 0.16, h - hi - lo);
      }
      if (right) {
        ctx.fillStyle = ink.fusedRightShade;
        ctx.fillRect(px[x + 1] - w * 0.15, py[y] + hi, w * 0.15, h - hi - lo);
      }
      // Only the upper-left corner of a solid 2x2 patch can catch a glint.
      if (top && left && !right && !bottom && colors[i + W + 1] === c && 'GOVSYPlaR'.includes(c)) {
        ctx.fillStyle = ink.fusedGlint;
        ctx.fillRect(px[x] + w * 0.16, py[y] + h * 0.17, w * 0.64, h * 0.22);
      }
    }
  }
  if (large) drawArtSeams(ctx, colors, W, H, px, py, Math.min(1.4, step * 0.042));
}
