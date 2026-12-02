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

/** Slot indices inside dominoCacheCanvas (docs/06 §3 + P2-2 Heavy & Bridge). */
const SLOT_MAP = {
  '.': 0,
  '^': 1,
  '>': 2,
  'v': 3,
  '<': 4,
  '+': 5,
  '2': 6,
  '2c': 7,
  '=': 8
};

/**
 * Skin-harmonized palette for P2-2 Heavy ('2'/'2c') and Bridge ('=') dominoes.
 * @param {SkinDef} skin
 */
export function getSpecialTilePalette(skin) {
  if (skin.id === 'starlight_whale') {
    return {
      heavyTop: '#8b98cf', heavyBot: '#616ea6', heavyEdge: '#2e3866', heavyRim: '#e4d6ff',
      crackTop: '#b7a9df', crackBot: '#8b7db8', crackLine: '#2d2352',
      badgeBg: '#27305c', badgeText: '#ffe994', crackBadgeBg: '#d96b1f', crackBadgeText: '#fff9e6',
      bridgeRail: '#32528e', bridgeDeckTop: '#a9d7ff', bridgeDeckBot: '#73b0ec', bridgePost: '#f0e2b4'
    };
  }
  if (skin.id === 'sakura_cat') {
    return {
      heavyTop: '#d7969e', heavyBot: '#b36b76', heavyEdge: '#662b38', heavyRim: '#ffe4e9',
      crackTop: '#eab8be', crackBot: '#c98892', crackLine: '#5c2230',
      badgeBg: '#5e2431', badgeText: '#fff2b6', crackBadgeBg: '#de6a20', crackBadgeText: '#fff9e6',
      bridgeRail: '#7a2c44', bridgeDeckTop: '#fff0cf', bridgeDeckBot: '#e8c186', bridgePost: '#fff7e2'
    };
  }
  if (skin.id === 'bamboo_panda') {
    return {
      heavyTop: '#80ac95', heavyBot: '#58826e', heavyEdge: '#264938', heavyRim: '#dbf6e5',
      crackTop: '#a8ceb8', crackBot: '#7aa58f', crackLine: '#1f3e2f',
      badgeBg: '#204031', badgeText: '#fff2b4', crackBadgeBg: '#dc6d1e', crackBadgeText: '#fff9e6',
      bridgeRail: '#35663a', bridgeDeckTop: '#cce8b4', bridgeDeckBot: '#98c77f', bridgePost: '#f5e8c2'
    };
  }
  return {
    heavyTop: '#be9574', heavyBot: '#906749', heavyEdge: '#482b18', heavyRim: '#fbe2be',
    crackTop: '#d8b493', crackBot: '#b08664', crackLine: '#442412',
    badgeBg: '#462612', badgeText: '#ffea98', crackBadgeBg: '#df6c1c', crackBadgeText: '#fff9e6',
    bridgeRail: '#75421f', bridgeDeckTop: '#efd09b', bridgeDeckBot: '#cfa467', bridgePost: '#fff1d0'
  };
}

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
   * AI-painted per-skin emblems (cat paw / moon-star / panda face & custom 4-way split crests)
   * and harmonized Heavy ('2'/'2c') + Bridge ('=') mechanic tiles.
   * @param {number} cellSize
   * @param {number} dpr
   * @param {SkinDef} skin
   * @param {import('./ui-atlas.js').UIAtlas | null} [atlas=null]
   */
  ensure(cellSize, dpr, skin, atlas = null) {
    const hasArrow = Boolean(atlas && atlas.has('domino_emblem_right'));
    const hasNormal = Boolean(skin.normalEmblem && atlas && atlas.has(skin.normalEmblem));
    const hasSplit = Boolean(atlas && atlas.has(skin.splitEmblem || 'domino_emblem_split'));
    const cacheKey = `${skin.id}_skinV5_${hasArrow ? 1 : 0}${hasNormal ? 1 : 0}${hasSplit ? 1 : 0}`;
    if (this.canvas && this.cellSize === cellSize && this.dpr === dpr && this.skinId === cacheKey) {
      return;
    }
    this.cellSize = cellSize;
    this.dpr = dpr;
    this.skinId = cacheKey;
    this.stride = cellSize + 10;
    this.slotPhys = Math.max(1, Math.ceil(this.stride * dpr));

    const slots = 9;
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

    /** @type {('.' | '^' | '>' | 'v' | '<' | '+' | '2' | '2c' | '=')[]} */
    const keys = ['.', '^', '>', 'v', '<', '+', '2', '2c', '='];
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
   * @param {'.' | '^' | '>' | 'v' | '<' | '+' | '2' | '2c' | '='} tp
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

    const specPal = getSpecialTilePalette(skin);

    // Special Bridge ('='): raised storybook arch walkway harmonized to active skin (never confused with standing dominoes)
    if (tp === '=') {
      ctx.save();
      // Soft under-arch shadow
      ctx.fillStyle = 'rgba(20, 26, 44, 0.24)';
      roundRectPath(ctx, x + 0.6, y + depth + 1.4, w - 1.2, h, r);
      ctx.fill();

      // Recessed translucent archway base
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      roundRectPath(ctx, x + 1, y + 1, w - 2, h + depth * 0.5, r);
      ctx.fill();

      // Central bridge deck planks
      const deckGrad = ctx.createLinearGradient(x, y, x, y + h);
      deckGrad.addColorStop(0, specPal.bridgeDeckTop);
      deckGrad.addColorStop(1, specPal.bridgeDeckBot);
      ctx.fillStyle = deckGrad;
      roundRectPath(ctx, x + 1.2, y + h * 0.14, w - 2.4, h * 0.76, Math.max(2, r * 0.6));
      ctx.fill();

      // Subtle vertical plank grooves
      ctx.strokeStyle = 'rgba(58, 34, 16, 0.22)';
      ctx.lineWidth = compact ? 0.7 : 0.9;
      for (let k = 1; k <= 2; k++) {
        const px = x + (w * k) / 3;
        ctx.beginPath();
        ctx.moveTo(px, y + h * 0.18);
        ctx.lineTo(px, y + h * 0.86);
        ctx.stroke();
      }

      // Twin chunky top & bottom storybook bridge railings (=)
      const railH = Math.max(2.4, h * 0.21);
      ctx.fillStyle = specPal.bridgeRail;
      roundRectPath(ctx, x, y + 0.6, w, railH, railH * 0.45);
      ctx.fill();
      roundRectPath(ctx, x, y + h - railH + 0.8, w, railH, railH * 0.45);
      ctx.fill();

      // Warm cream railing highlight caps
      ctx.fillStyle = specPal.bridgePost;
      ctx.fillRect(x + 2, y + 1.2, Math.max(2, w - 4), Math.max(1, railH * 0.34));
      ctx.fillRect(x + 2, y + h - railH + 1.4, Math.max(2, w - 4), Math.max(1, railH * 0.34));

      // Center double-way cross chevron indicator (subtle crisp pass-through glyph)
      const cx = x + w / 2;
      const cy = y + h / 2 + 0.4;
      const ar = Math.max(2.2, w * 0.15);
      ctx.strokeStyle = specPal.bridgeRail;
      ctx.lineWidth = compact ? 1.25 : 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - ar * 1.15, cy);
      ctx.lineTo(cx + ar * 1.15, cy);
      ctx.moveTo(cx, cy - ar * 0.85);
      ctx.lineTo(cx, cy + ar * 0.85);
      ctx.stroke();

      ctx.restore();
      return;
    }

    const isHeavy = tp === '2' || tp === '2c';
    const isCracked = tp === '2c';
    const isSplit = tp === '+';
    const isTurn = tp === '^' || tp === '>' || tp === 'v' || tp === '<';
    const topCol = isHeavy
      ? (isCracked ? specPal.crackTop : specPal.heavyTop)
      : (isSplit ? skin.splitTop : (isTurn ? skin.turnTop : skin.normalTop));
    const botCol = isHeavy
      ? (isCracked ? specPal.crackBot : specPal.heavyBot)
      : (isSplit ? skin.splitBot : (isTurn ? skin.turnBot : skin.normalBot));
    const edgeCol = isHeavy
      ? specPal.heavyEdge
      : (isSplit ? skin.splitEdge : (isTurn ? skin.turnEdge : skin.normalEdge));

    ctx.save();

    // 1) Gentle grounded shadow on felt harmonized with current skin
    ctx.fillStyle = skin.id === 'starlight_whale'
      ? 'rgba(18, 24, 58, 0.24)'
      : (skin.id === 'sakura_cat' ? 'rgba(66, 30, 42, 0.20)' : 'rgba(34, 48, 22, 0.18)');
    roundRectPath(ctx, x + 0.4, y + depth + 1.1, w - 0.8, h, r);
    ctx.fill();

    // 2) Tactile 3D bottom thickness (extra chunky for Heavy '2')
    const heavyDepth = isHeavy ? depth * 1.18 : depth;
    ctx.fillStyle = edgeCol;
    roundRectPath(ctx, x, y + heavyDepth, w, h, r);
    ctx.fill();

    // 3) Crisp standing face gradient
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fill();

    // 4) Crisp inner top sheen & border (Heavy gets double armored bezel)
    ctx.strokeStyle = isHeavy ? specPal.heavyRim : 'rgba(255, 255, 255, 0.50)';
    ctx.lineWidth = isHeavy ? (compact ? 1.15 : 1.55) : (compact ? 0.8 : 1);
    roundRectPath(ctx, x + 0.9, y + 0.9, w - 1.8, h - 1.8, Math.max(2, r - 0.8));
    ctx.stroke();

    ctx.strokeStyle = edgeCol;
    ctx.lineWidth = isHeavy ? (compact ? 1.25 : 1.5) : (compact ? 0.85 : 1);
    roundRectPath(ctx, x + 0.4, y + 0.4, w - 0.8, h - 0.8, r);
    ctx.stroke();

    // 5) Center Symbol: always preserve per-skin AI emblems across all board sizes (5x6 ~ 16x16)
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (isHeavy) {
      // Corner brass/silver armor studs on intact heavy tile
      if (!isCracked) {
        const st = Math.max(1.0, Math.min(1.8, w * 0.065));
        const off = Math.max(2.6, w * 0.15);
        ctx.fillStyle = specPal.heavyRim;
        for (const [sx, sy] of [[x + off, y + off], [x + w - off, y + off], [x + off, y + h - off], [x + w - off, y + h - off]]) {
          ctx.beginPath();
          ctx.arc(sx, sy, st, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Jagged hairline crack lines signaling 1 hit absorbed (1 hit remaining!)
        ctx.strokeStyle = specPal.crackLine;
        ctx.lineWidth = compact ? 1.1 : 1.45;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.16, y + h * 0.12);
        ctx.lineTo(x + w * 0.38, y + h * 0.36);
        ctx.lineTo(x + w * 0.28, y + h * 0.56);
        ctx.moveTo(x + w * 0.84, y + h * 0.86);
        ctx.lineTo(x + w * 0.64, y + h * 0.64);
        ctx.lineTo(x + w * 0.74, y + h * 0.44);
        ctx.stroke();
      }

      // Crisp centered shield pill displaying "2" (intact) or "1" (cracked)
      const pillW = Math.max(10, w * 0.64);
      const pillH = Math.max(9.5, h * 0.58);
      ctx.fillStyle = isCracked ? specPal.crackBadgeBg : specPal.badgeBg;
      roundRectPath(ctx, cx - pillW / 2, cy - pillH / 2, pillW, pillH, pillH * 0.42);
      ctx.fill();
      ctx.strokeStyle = isCracked ? '#ffe082' : specPal.heavyRim;
      ctx.lineWidth = compact ? 0.8 : 1.05;
      ctx.stroke();

      ctx.fillStyle = isCracked ? specPal.crackBadgeText : specPal.badgeText;
      const fs = Math.max(8.5, Math.round(w * (compact ? 0.44 : 0.42)));
      ctx.font = `900 ${fs}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (typeof ctx.fillText === 'function') {
        ctx.fillText(isCracked ? '1' : '×2', cx, cy + 0.5);
      }
    } else if (tp === '.') {
      const normalSp = skin.normalEmblem;
      const em = compact ? w * 0.84 : w * 0.78;
      if (normalSp && atlas && atlas.has(normalSp)) {
        ctx.save();
        if (compact) ctx.globalAlpha = 0.78;
        atlas.drawSprite(ctx, normalSp, cx - em / 2, cy - em / 2, em, em);
        ctx.restore();
      } else {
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
   * @param {DominoCellType | '2c'} tp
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
