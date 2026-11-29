// @ts-check
import { DIR_RAD } from '../core/constants.js';

/** @typedef {import('../../../types/domain.d.ts').DominoCellType} DominoCellType */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../types/platform.d.ts').IPlatformAdapter} IPlatformAdapter */
/** @typedef {import('../../../types/platform.d.ts').CanvasLike} CanvasLike */

/**
 * Draw a rounded rectangle path compatible with all Canvas 2D environments (including older WeChat runtimes).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Slot indices inside dominoCacheCanvas (docs/06 §3). */
const SLOT_MAP = {
  '.': 0,
  '^': 1,
  '>': 2,
  'v': 3,
  '<': 4,
  '+': 5
};

/**
 * Offscreen sprite pre-baker for standing dominoes (eliminates per-frame shadow & gradient cost).
 */
export class DominoCache {
  /**
   * @param {IPlatformAdapter} platform
   */
  constructor(platform) {
    this.platform = platform;
    /** @type {CanvasLike | null} */
    this.canvas = null;
    this.cellSize = 0;
    this.dpr = 1;
    this.stride = 0;
    this.skinId = '';
  }

  /**
   * Re-bake only when cellSize, dpr, or skinId changes.
   * Uses calm matte Plan B vector baking across all skins (single soft micro-dot normal tiles,
   * crisp pastel-blue turn arrows, warm pastel-amber 4-way split crosses) for clutter-free readability.
   * @param {number} cellSize
   * @param {number} dpr
   * @param {SkinDef} skin
   * @param {import('./ui-atlas.js').UIAtlas | null} [_atlas=null]
   */
  ensure(cellSize, dpr, skin, _atlas = null) {
    const cacheKey = `${skin.id}_planB_v1`;
    if (this.canvas && this.cellSize === cellSize && this.dpr === dpr && this.skinId === cacheKey) {
      return;
    }
    this.cellSize = cellSize;
    this.dpr = dpr;
    this.skinId = cacheKey;
    this.stride = cellSize + 10;

    const slots = 6;
    const physW = Math.ceil(this.stride * slots * dpr);
    const physH = Math.ceil(this.stride * dpr);
    this.canvas = this.platform.createOffscreenCanvas(physW, physH);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, this.stride * slots, this.stride);

    /** @type {('.' | '^' | '>' | 'v' | '<' | '+')[]} */
    const keys = ['.', '^', '>', 'v', '<', '+'];
    for (let idx = 0; idx < keys.length; idx++) {
      this.bakeSingle(ctx, idx * this.stride, 0, cellSize, keys[idx], skin);
    }
    ctx.restore();
  }

  /**
   * Pre-bake a single Plan B calm matte standing domino tile.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} ox
   * @param {number} oy
   * @param {number} cs
   * @param {'.' | '^' | '>' | 'v' | '<' | '+'} tp
   * @param {SkinDef} skin
   */
  bakeSingle(ctx, ox, oy, cs, tp, skin) {
    const pad = 5;
    const inset = Math.max(1.2, cs * 0.045);
    const depth = Math.max(2.4, Math.min(3.8, cs * 0.088));
    const x = ox + pad + inset;
    const w = cs - inset * 2;
    const h = Math.max(12, cs - inset * 2 - depth * 0.45);
    const y = oy + pad + inset - depth * 0.25;
    const r = Math.max(4, w * 0.23);

    const isSplit = tp === '+';
    const isTurn = tp !== '.' && tp !== '+';
    const topCol = isSplit ? skin.splitTop : (isTurn ? skin.turnTop : skin.normalTop);
    const botCol = isSplit ? skin.splitBot : (isTurn ? skin.turnBot : skin.normalBot);
    const edgeCol = isSplit ? skin.splitEdge : (isTurn ? skin.turnEdge : skin.normalEdge);

    ctx.save();

    // 1) Gentle grounded shadow on felt
    ctx.fillStyle = 'rgba(34, 48, 22, 0.18)';
    roundRectPath(ctx, x + 0.5, y + depth + 1.5, w - 1, h, r);
    ctx.fill();

    // 2) Tactile matte 3D bottom thickness
    ctx.fillStyle = edgeCol;
    roundRectPath(ctx, x, y + depth, w, h, r);
    ctx.fill();

    // 3) Calm matte standing face (soft vertical gradient, zero glossy glare)
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // 4) Whisper-thin top inner sheen & soft edge border (no dark outline clutter)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(3, r - 1));
    ctx.stroke();

    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = 1;
    roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.stroke();

    // 5) Plan B Center Symbol
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (tp === '.') {
      // Plan B: Single delicate centered micro-dot
      const pr = Math.max(1.9, Math.min(3.3, w * 0.084));
      ctx.fillStyle = skin.pipColor;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.fill();
    } else if (tp === '+') {
      // Crisp 4-way cross with neat arrowheads in rich burnt amber (zero white outline noise)
      const arm = w * 0.285;
      const head = Math.max(2.6, w * 0.105);
      ctx.strokeStyle = skin.splitIcon;
      ctx.lineWidth = Math.max(1.9, w * 0.072);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - arm);
      ctx.lineTo(cx, cy + arm);
      ctx.moveTo(cx - arm, cy);
      ctx.lineTo(cx + arm, cy);
      // 4 crisp arrowheads
      ctx.moveTo(cx - head, cy - arm + head); ctx.lineTo(cx, cy - arm); ctx.lineTo(cx + head, cy - arm + head);
      ctx.moveTo(cx - head, cy + arm - head); ctx.lineTo(cx, cy + arm); ctx.lineTo(cx + head, cy + arm - head);
      ctx.moveTo(cx - arm + head, cy - head); ctx.lineTo(cx - arm, cy); ctx.lineTo(cx - arm + head, cy + head);
      ctx.moveTo(cx + arm - head, cy - head); ctx.lineTo(cx + arm, cy); ctx.lineTo(cx + arm - head, cy + head);
      ctx.stroke();
    } else {
      // Clean solid-head directional arrow in calm deep blue
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(DIR_RAD[tp]);
      const tail = -w * 0.25;
      const neck = w * 0.07;
      const tip = w * 0.28;
      const wing = w * 0.20;
      ctx.strokeStyle = skin.turnIcon;
      ctx.fillStyle = skin.turnIcon;
      ctx.lineWidth = Math.max(2.3, w * 0.105);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(tail, 0);
      ctx.lineTo(neck, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tip, 0);
      ctx.lineTo(neck - w * 0.03, -wing);
      ctx.lineTo(neck - w * 0.03, wing);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Blit a pre-baked domino sprite centered over logical cell `(cellX, cellY)`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {DominoCellType} tp
   * @param {number} cellX
   * @param {number} cellY
   * @param {number} [scaleX=1]
   * @param {number} [scaleY=1]
   * @param {number} [offsetX=0]
   * @param {number} [offsetY=0]
   * @param {number} [alpha=1]
   */
  draw(ctx, tp, cellX, cellY, scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0, alpha = 1) {
    if (!this.canvas || !tp) return;
    const slot = SLOT_MAP[tp];
    if (slot === undefined) return;
    const sx = slot * this.stride * this.dpr;
    const sw = this.stride * this.dpr;
    const sh = this.stride * this.dpr;
    const cx = cellX + this.cellSize / 2 + offsetX;
    const cy = cellY + this.cellSize / 2 + offsetY;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.drawImage(
      /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.canvas)),
      sx, 0, sw, sh,
      -this.stride / 2, -this.stride / 2, this.stride, this.stride
    );
    ctx.restore();
  }
}
