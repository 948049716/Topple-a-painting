// @ts-check
import { UI_COLORS } from './ui-tokens.js';
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */

/**
 * @typedef {{ x: number; y: number; w: number; h: number; category?: string; nineSlice?: [number, number, number, number] }} AtlasFrame
 * @typedef {{ meta: { width: number; height: number }; frames: Record<string, AtlasFrame> }} AtlasData
 */

export class UIAtlas {
  /** @param {IPlatformAdapter} platform */
  constructor(platform) {
    this.platform = platform;
    /** @type {CanvasImageSource | null} */
    this.bgImage = null;
    /** @type {CanvasImageSource | null} */
    this.sheetImage = null;
    /** @type {Record<string, AtlasFrame>} */
    this.frames = {};
    this.loaded = false;
  }

  /**
   * Load the AI night-village background, master UI spritesheet, and JSON frame manifest.
   * Gracefully falls back to procedural drawing if any asset fails to load.
   * @returns {Promise<void>}
   */
  async load() {
    try {
      const [atlasData, bgImg, sheetImg] = await Promise.all([
        this.platform.loadJson('assets/ui_master_atlas.json').catch(() => null),
        this.platform.loadImage ? this.platform.loadImage('assets/bg_night_village.jpg') : Promise.resolve(null),
        this.platform.loadImage ? this.platform.loadImage('assets/ui_master_spritesheet.png') : Promise.resolve(null)
      ]);
      if (atlasData && typeof atlasData === 'object' && /** @type {AtlasData} */ (atlasData).frames) {
        this.frames = /** @type {AtlasData} */ (atlasData).frames;
      }
      this.bgImage = bgImg;
      this.sheetImage = sheetImg;
      this.loaded = Boolean(this.sheetImage && Object.keys(this.frames).length > 0);
    } catch {
      this.loaded = false;
    }
  }

  /**
   * Whether a named sprite is available in the loaded master spritesheet.
   * @param {string} name
   * @returns {boolean}
   */
  has(name) {
    return Boolean(this.sheetImage && this.frames[name]);
  }

  /**
   * Cover-fit the AI fairytale night village background onto `(0, 0, w, h)`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w
   * @param {number} h
   */
  drawBgCover(ctx, w, h) {
    if (this.bgImage && w > 0 && h > 0) {
      const imgAny = /** @type {any} */ (this.bgImage);
      const iw = imgAny.width || 750;
      const ih = imgAny.height || 1334;
      if (iw > 0 && ih > 0) {
        const ir = iw / ih;
        const dr = w / h;
        let sx = 0;
        let sy = 0;
        let sw = iw;
        let sh = ih;
        if (ir > dr) {
          sw = ih * dr;
          sx = (iw - sw) / 2;
        } else {
          sh = iw / dr;
          sy = (ih - sh) / 2;
        }
        ctx.drawImage(this.bgImage, sx, sy, sw, sh, 0, 0, w, h);
        return;
      }
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, UI_COLORS.backdrop.skyTop);
    g.addColorStop(0.5, UI_COLORS.backdrop.skyMid);
    g.addColorStop(1, UI_COLORS.backdrop.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /**
   * Draw an exact cropped sprite from `ui_master_spritesheet.png`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} name
   * @param {number} dx
   * @param {number} dy
   * @param {number} dw
   * @param {number} dh
   * @returns {boolean}
   */
  drawSprite(ctx, name, dx, dy, dw, dh) {
    if (!this.sheetImage || dw <= 0 || dh <= 0) return false;
    const f = this.frames[name];
    if (!f || f.w <= 0 || f.h <= 0) return false;
    ctx.drawImage(this.sheetImage, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
    return true;
  }

  /**
   * Draw a crisp 9-slice scalable sprite (preserves carved wooden corners & pill radii cleanly).
   * Snaps all 9-slice cut boundaries to exact physical device pixels via the active canvas transform
   * so iOS CoreGraphics never renders 1px fractional seams between adjacent slices.
   * @param {CanvasRenderingContext2D} ctx
   * @param {string} name
   * @param {number} dx
   * @param {number} dy
   * @param {number} dw
   * @param {number} dh
   * @param {number} [cornerScale=0.5] scale factor converting 2x atlas insets to logical px
   * @returns {boolean}
   */
  drawNineSlice(ctx, name, dx, dy, dw, dh, cornerScale = 0.48) {
    if (!this.sheetImage || dw <= 0 || dh <= 0) return false;
    const f = this.frames[name];
    if (!f || f.w <= 0 || f.h <= 0) return false;
    if (!f.nineSlice) {
      ctx.drawImage(this.sheetImage, f.x, f.y, f.w, f.h, dx, dy, dw, dh);
      return true;
    }
    const [sl, st, sr, sb] = f.nineSlice;
    const dl = Math.min(dw * 0.45, Math.round(sl * cornerScale));
    const dr = Math.min(dw * 0.45, Math.round(sr * cornerScale));
    const dt = Math.min(dh * 0.45, Math.round(st * cornerScale));
    const db = Math.min(dh * 0.45, Math.round(sb * cornerScale));

    const swMid = Math.max(1, f.w - sl - sr);
    const shMid = Math.max(1, f.h - st - sb);
    const dwMid = Math.max(0, dw - dl - dr);
    const dhMid = Math.max(0, dh - dt - db);

    const img = this.sheetImage;
    const sx0 = f.x;
    const sx1 = f.x + sl;
    const sx2 = f.x + f.w - sr;
    const sy0 = f.y;
    const sy1 = f.y + st;
    const sy2 = f.y + f.h - sb;

    // Detect active axis-aligned device-pixel scale so slice joins land on exact integer physical pixels
    let scX = 1;
    let scY = 1;
    let trX = 0;
    let trY = 0;
    if (typeof ctx.getTransform === 'function') {
      try {
        const m = ctx.getTransform();
        if (
          m &&
          Number.isFinite(m.a) &&
          Number.isFinite(m.d) &&
          Math.abs(m.a) > 0.001 &&
          Math.abs(m.d) > 0.001 &&
          Math.abs(m.b) < 1e-4 &&
          Math.abs(m.c) < 1e-4
        ) {
          scX = Math.abs(m.a);
          scY = Math.abs(m.d);
          trX = m.e;
          trY = m.f;
        }
      } catch {
        // Fallback to logical integer rounding if getTransform throws
      }
    }
    /** @param {number} v */
    const snapX = v => (Math.round(trX + v * scX) - trX) / scX;
    /** @param {number} v */
    const snapY = v => (Math.round(trY + v * scY) - trY) / scY;

    const x0 = snapX(dx);
    const x3 = Math.max(x0 + 1 / scX, snapX(dx + dw));
    const y0 = snapY(dy);
    const y3 = Math.max(y0 + 1 / scY, snapY(dy + dh));
    const rawX1 = snapX(dx + dl);
    const rawX2 = snapX(dx + dw - dr);
    const rawY1 = snapY(dy + dt);
    const rawY2 = snapY(dy + dh - db);

    const x1 = dwMid > 0 ? Math.max(x0, Math.min(x3, rawX1)) : Math.max(x0, Math.min(x3, rawX1));
    const x2 = dwMid > 0 ? Math.max(x1, Math.min(x3, rawX2)) : x1;
    const y1 = dhMid > 0 ? Math.max(y0, Math.min(y3, rawY1)) : Math.max(y0, Math.min(y3, rawY1));
    const y2 = dhMid > 0 ? Math.max(y1, Math.min(y3, rawY2)) : y1;

    const leftW = x1 - x0;
    const midW = x2 - x1;
    const rightW = x3 - x2;
    const topH = y1 - y0;
    const midH = y2 - y1;
    const botH = y3 - y2;

    // Draw Center -> Edges -> Corners along exact physical pixel joins (zero iOS cracks, zero shadow double-blend)
    if (midW > 0 && midH > 0) {
      ctx.drawImage(img, sx1, sy1, swMid, shMid, x1, y1, midW, midH);
    }
    if (midW > 0) {
      if (st > 0 && topH > 0) ctx.drawImage(img, sx1, sy0, swMid, st, x1, y0, midW, topH);
      if (sb > 0 && botH > 0) ctx.drawImage(img, sx1, sy2, swMid, sb, x1, y2, midW, botH);
    }
    if (midH > 0) {
      if (sl > 0 && leftW > 0) ctx.drawImage(img, sx0, sy1, sl, shMid, x0, y1, leftW, midH);
      if (sr > 0 && rightW > 0) ctx.drawImage(img, sx2, sy1, sr, shMid, x2, y1, rightW, midH);
    }
    // 4 corners (guarded for positive dimensions on iOS CoreGraphics)
    if (sl > 0 && st > 0 && leftW > 0 && topH > 0) ctx.drawImage(img, sx0, sy0, sl, st, x0, y0, leftW, topH);
    if (sr > 0 && st > 0 && rightW > 0 && topH > 0) ctx.drawImage(img, sx2, sy0, sr, st, x2, y0, rightW, topH);
    if (sl > 0 && sb > 0 && leftW > 0 && botH > 0) ctx.drawImage(img, sx0, sy2, sl, sb, x0, y2, leftW, botH);
    if (sr > 0 && sb > 0 && rightW > 0 && botH > 0) ctx.drawImage(img, sx2, sy2, sr, sb, x2, y2, rightW, botH);
    return true;
  }
}

/**
 * Draw crisp chunky outlined storybook text matching design/ui-screens/01..10.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {string} fill
 * @param {string} stroke
 * @param {number} lineWidth
 * @param {CanvasTextAlign} [align='center']
 */
export function drawOutlinedText(ctx, text, x, y, fill, stroke, lineWidth, align = 'center') {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (lineWidth > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

const FALLBACK_FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
let activeFontFamily = '';

/**
 * Register the loaded rounded subset font family globally across all Canvas 2D text calls.
 * @param {string | null | undefined} family
 */
export function setGameFontFamily(family) {
  activeFontFamily = family ? String(family).trim() : '';
}

/**
 * Return a unified CSS Canvas font string using the loaded cute rounded TrueType font
 * (avoiding synthetic double-bold smearing since ChillRoundGothic Bold is natively bold).
 * @param {number} sizePx
 * @param {'bold' | '900' | 'normal'} [fallbackWeight='bold']
 * @returns {string}
 */
export function fontSpec(sizePx, fallbackWeight = 'bold') {
  if (activeFontFamily) {
    return `${sizePx}px "${activeFontFamily}", ${FALLBACK_FONT_STACK}`;
  }
  return `${fallbackWeight} ${sizePx}px ${FALLBACK_FONT_STACK}`;
}

