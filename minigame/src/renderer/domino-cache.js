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
    this.slotPhys = 0;
    this.skinId = '';
  }

  /**
   * Re-bake only when cellSize, dpr, skinId, or atlas availability changes.
   * Keeps the calm matte Plan B standing tile body across all skins, paired with
   * AI-painted per-skin emblems (cat paw / moon-star / panda face & custom 4-way split crests).
   * @param {number} cellSize
   * @param {number} dpr
   * @param {SkinDef} skin
   * @param {import('./ui-atlas.js').UIAtlas | null} [atlas=null]
   */
  ensure(cellSize, dpr, skin, atlas = null) {
    const hasArrow = Boolean(atlas && atlas.has('domino_emblem_right'));
    const hasNormal = Boolean(skin.normalEmblem && atlas && atlas.has(skin.normalEmblem));
    const hasSplit = Boolean(atlas && atlas.has(skin.splitEmblem || 'domino_emblem_split'));
    const cacheKey = `${skin.id}_skinV4_${hasArrow ? 1 : 0}${hasNormal ? 1 : 0}${hasSplit ? 1 : 0}`;
    if (this.canvas && this.cellSize === cellSize && this.dpr === dpr && this.skinId === cacheKey) {
      return;
    }
    this.cellSize = cellSize;
    this.dpr = dpr;
    this.skinId = cacheKey;
    this.stride = cellSize + 10;
    this.slotPhys = Math.max(1, Math.ceil(this.stride * dpr));

    const slots = 6;
    const physW = this.slotPhys * slots;
    const physH = this.slotPhys;
    this.canvas = this.platform.createOffscreenCanvas(physW, physH);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      try {
        ctx.imageSmoothingQuality = 'high';
      } catch {
        // ignore read-only property
      }
    }
    ctx.clearRect(0, 0, physW, physH);

    /** @type {('.' | '^' | '>' | 'v' | '<' | '+')[]} */
    const keys = ['.', '^', '>', 'v', '<', '+'];
    for (let idx = 0; idx < keys.length; idx++) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, idx * this.slotPhys, 0);
      this.bakeSingle(ctx, 0, 0, cellSize, keys[idx], skin, atlas);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Pre-bake a single calm matte standing domino tile tailored to `skin`.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} ox
   * @param {number} oy
   * @param {number} cs
   * @param {'.' | '^' | '>' | 'v' | '<' | '+'} tp
   * @param {SkinDef} skin
   * @param {import('./ui-atlas.js').UIAtlas | null} [atlas=null]
   */
  bakeSingle(ctx, ox, oy, cs, tp, skin, atlas = null) {
    const pad = 5;
    const compact = cs <= 26;
    const inset = compact ? Math.max(0.5, cs * 0.035) : Math.max(1.2, cs * 0.045);
    const depth = compact ? Math.max(1.8, Math.min(2.8, cs * 0.12)) : Math.max(2.4, Math.min(3.8, cs * 0.088));
    const x = ox + pad + inset;
    const w = cs - inset * 2;
    const h = Math.max(10, cs - inset * 2 - depth * 0.45);
    const y = oy + pad + inset - depth * 0.25;
    const r = Math.max(2.5, w * 0.23);

    const isSplit = tp === '+';
    const isTurn = tp !== '.' && tp !== '+';
    const topCol = isSplit ? skin.splitTop : (isTurn ? skin.turnTop : skin.normalTop);
    const botCol = isSplit ? skin.splitBot : (isTurn ? skin.turnBot : skin.normalBot);
    const edgeCol = isSplit ? skin.splitEdge : (isTurn ? skin.turnEdge : skin.normalEdge);

    ctx.save();

    // 1) Gentle grounded shadow on felt harmonized with current skin
    ctx.fillStyle = skin.id === 'starlight_whale'
      ? 'rgba(18, 24, 58, 0.24)'
      : (skin.id === 'sakura_cat' ? 'rgba(66, 30, 42, 0.20)' : 'rgba(34, 48, 22, 0.18)');
    roundRectPath(ctx, x + 0.4, y + depth + 1.1, w - 0.8, h, r);
    ctx.fill();

    // 2) Tactile 3D bottom thickness
    ctx.fillStyle = edgeCol;
    roundRectPath(ctx, x, y + depth, w, h, r);
    ctx.fill();

    // 3) Crisp standing face gradient
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // 4) Crisp inner top sheen & border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.lineWidth = compact ? 0.8 : 1;
    roundRectPath(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, Math.max(2, r - 0.8));
    ctx.stroke();

    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = compact ? 0.85 : 1;
    roundRectPath(ctx, x + 0.4, y + 0.4, w - 0.8, h - 0.8, r);
    ctx.stroke();

    // 5) Center Symbol: always preserve per-skin AI emblems across all board sizes (5x6 ~ 16x16)
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (tp === '.') {
      const normalSp = skin.normalEmblem;
      const em = compact ? w * 0.84 : w * 0.78;
      if (!normalSp || !atlas || !atlas.drawSprite(ctx, normalSp, cx - em / 2, cy - em / 2, em, em)) {
        // Default warm_wood: single delicate centered micro-dot
        const pr = Math.max(1.5, Math.min(3.3, w * 0.088));
        ctx.fillStyle = skin.pipColor;
        ctx.beginPath();
        ctx.arc(cx, cy, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tp === '+') {
      const splitSp = (skin.splitEmblem && atlas && atlas.has(skin.splitEmblem))
        ? skin.splitEmblem
        : 'domino_emblem_split';
      const em = compact ? w * 0.90 : w * 0.86;
      if (!atlas || !atlas.drawSprite(ctx, splitSp, cx - em / 2, cy - em / 2, em, em)) {
        // Sculpted 4-way compass starburst fallback
        const arm = w * 0.32;
        const waist = w * 0.13;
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
        ctx.fillStyle = '#ffdf88';
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const emMap = {
        '^': 'domino_emblem_up',
        '>': 'domino_emblem_right',
        'v': 'domino_emblem_down',
        '<': 'domino_emblem_left'
      };
      const em = compact ? w * 0.84 : w * 0.78;
      if (!atlas || !atlas.drawSprite(ctx, emMap[tp], cx - em / 2, cy - em / 2, em, em)) {
        // Plump rounded directional arrow fallback
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(DIR_RAD[tp]);
        const tail = -w * 0.25;
        const neck = w * 0.04;
        const tip = w * 0.28;
        const wing = w * 0.22;
        const halfStem = w * 0.105;
        ctx.fillStyle = skin.turnIcon;
        ctx.beginPath();
        ctx.moveTo(tail, -halfStem);
        ctx.lineTo(neck, -halfStem);
        ctx.lineTo(neck, -wing);
        ctx.lineTo(tip, 0);
        ctx.lineTo(neck, wing);
        ctx.lineTo(neck, halfStem);
        ctx.lineTo(tail, halfStem);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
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
    const slotPhys = this.slotPhys || Math.max(1, Math.ceil(this.stride * this.dpr));
    const sx = slot * slotPhys;
    const drawSz = slotPhys / this.dpr;
    const cx = cellX + this.cellSize / 2 + offsetX;
    const cy = cellY + this.cellSize / 2 + offsetY;

    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.drawImage(
      /** @type {CanvasImageSource} */ (/** @type {unknown} */ (this.canvas)),
      sx, 0, slotPhys, slotPhys,
      -this.stride / 2, -this.stride / 2, drawSz, drawSz
    );
    ctx.restore();
  }
}
