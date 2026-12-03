// @ts-check
import { ART_PALETTE, GAME_VERSION, getSkinById } from '../core/constants.js';
import { drawBoardFrame, drawFallbackAwning } from './board-decor.js';
import { getSpecialTilePalette, roundRectPath } from './domino-cache.js';
import { drawOutlinedText, fontSpec } from './ui-atlas.js';

export { drawFallbackAwning };

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('./canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Truncate single-line text cleanly with ellipsis if wider than `maxW`.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxW
 * @returns {string}
 */
export function fitSingleLine(ctx, text, maxW) {
  if (!text || ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * Render plain or outlined single-line text where every `★` token is rendered with the
 * AI-generated `icon_star_gold` sprite at exact optical font height.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {number} fontSize
 * @param {string} fill
 * @param {CanvasTextAlign} [align='left']
 * @param {{ stroke?: string; lineWidth?: number; weight?: 'bold' | '900' | 'normal' }} [opts]
 */
export function drawRichText(r, ctx, text, x, y, fontSize, fill, align = 'left', opts = {}) {
  const { stroke, lineWidth = 0, weight = 'bold' } = opts;
  ctx.save();
  ctx.font = fontSpec(fontSize, weight);
  if (!text.includes('★') || !r.atlas.has('icon_star_gold')) {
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
      r.atlas.drawSprite(ctx, 'icon_star_gold', curX + pad, y - starSz / 2 - 0.5, starSz, starSz);
      curX += starSz + pad * 2;
    }
  }
  ctx.restore();
}

/**
 * Auto-fitting hanging wooden sign: measures text and scales font size smoothly
 * so even long level titles never overflow the plaque.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} title
 * @param {string} [subtitle]
 */
export function drawHangingWoodSign(r, ctx, x, y, w, h, title, subtitle) {
  if (!r.atlas.drawSprite(ctx, 'sign_hanging_wood', x, y - h * 0.44, w, h * 1.48)) {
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
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} rad
 * @param {string} spriteName
 * @param {string} id
 * @param {string} [subLabel]
 * @param {boolean} [redDot=false]
 */
export function drawWoodCircleBtn(r, ctx, cx, cy, rad, spriteName, id, subLabel, redDot = false) {
  const pressed = typeof r.isHitPressed === 'function' && r.isHitPressed(id);
  const size = rad * 2 + 4;
  ctx.save();
  if (pressed) {
    ctx.translate(cx, cy + 1.8);
    ctx.scale(0.93, 0.93);
    ctx.translate(-cx, -cy);
  }
  if (!r.atlas.drawSprite(ctx, spriteName, cx - size / 2, cy - size / 2 + 1, size, size * 1.05)) {
    ctx.save();
    ctx.fillStyle = '#8b512c';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a1e0e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  if (redDot) {
    if (!r.atlas.drawSprite(ctx, 'badge_red_dot', cx + rad - 9, cy - rad - 3, 13, 13)) {
      ctx.save();
      ctx.fillStyle = '#e63329';
      ctx.beginPath();
      ctx.arc(cx + rad - 3, cy - rad + 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
  if (subLabel) {
    ctx.font = fontSpec(9, 'bold');
    drawOutlinedText(ctx, subLabel, cx, cy + rad + 8, '#e8e2ff', '#25294c', 2.2);
  }
  r.hitBoxes.push({ id, x: cx - rad - 2, y: cy - rad - 2, w: rad * 2 + 4, h: rad * 2 + (subLabel ? 14 : 4) });
}

/**
 * Seamless vector wooden capsule button strictly synced to `design/ui-screens/00_style_reference.jpeg`.
 * Supports a tactile physical pressed state (`pressed = true`) that compresses the 3D underside lip.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {'wood' | 'orange' | 'green'} variant
 * @param {boolean} disabled
 * @param {boolean} [pressed=false]
 */
export function drawStorybookPill(ctx, x, y, w, h, variant, disabled, pressed = false) {
  const isDis = disabled && variant !== 'green';
  const isPressed = Boolean(pressed && !disabled);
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
        out: '#3e1d13',
        lipTop: '#713a2a', lipBot: '#5c2c1e', crease: '#5e291a',
        top: '#a56748', upper: '#a06243', mid: '#975b40', bot: '#8a503a',
        rimTop: '#c28a68', rimBot: 'rgba(72, 30, 18, 0.34)',
        spec: 'rgba(255, 224, 196, 0.36)'
      };

  const baseLip = Math.max(2.6, Math.min(4.2, h * 0.105));
  const pressShift = isPressed ? Math.min(2.1, baseLip * 0.58) : 0;
  const drawY = y + pressShift;
  const drawH = Math.max(14, h - pressShift * 0.55);
  const rad = Math.min(w / 2, drawH / 2);
  const lip = isPressed ? Math.max(1.2, baseLip * 0.44) : baseLip;
  const faceH = Math.max(12, drawH - lip);
  const faceR = Math.min(w / 2, faceH / 2);

  ctx.save();
  ctx.fillStyle = isPressed ? 'rgba(18, 16, 40, 0.22)' : 'rgba(18, 16, 40, 0.34)';
  roundRectPath(ctx, x + 0.5, drawY + (isPressed ? 1.5 : 3.2), w - 1, drawH, rad);
  ctx.fill();

  const lipG = ctx.createLinearGradient(0, drawY + faceH - 2, 0, drawY + drawH);
  lipG.addColorStop(0, pal.lipTop);
  lipG.addColorStop(1, pal.lipBot);
  ctx.fillStyle = lipG;
  roundRectPath(ctx, x, drawY, w, drawH, rad);
  ctx.fill();

  ctx.fillStyle = pal.crease;
  roundRectPath(ctx, x + 0.8, drawY + 1.2, w - 1.6, faceH + 0.8, faceR);
  ctx.fill();

  const faceG = ctx.createLinearGradient(0, drawY, 0, drawY + faceH);
  faceG.addColorStop(0.00, isPressed ? pal.upper : pal.top);
  faceG.addColorStop(0.24, isPressed ? pal.mid : pal.upper);
  faceG.addColorStop(0.64, pal.mid);
  faceG.addColorStop(1.00, pal.bot);
  ctx.fillStyle = faceG;
  roundRectPath(ctx, x + 0.6, drawY + 0.5, w - 1.2, faceH - 0.5, faceR);
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, x + 1.2, drawY + 1.1, w - 2.4, faceH - 1.7, Math.max(2, faceR - 0.8));
  ctx.clip();

  ctx.strokeStyle = pal.rimTop;
  ctx.lineWidth = Math.max(1.5, Math.min(2.1, faceH * 0.052));
  roundRectPath(ctx, x + 2.0, drawY + 2.0, w - 4.0, faceH - 1.2, Math.max(2, faceR - 1.6));
  ctx.stroke();

  ctx.strokeStyle = pal.rimBot;
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, x + 1.6, drawY + 0.4, w - 3.2, faceH - 1.8, Math.max(2, faceR - 1.2));
  ctx.stroke();

  if (!isPressed) {
    const capR = Math.max(6, faceR - 4.4);
    const capCx = x + faceR;
    const capCy = drawY + faceR + 0.4;
    const specW = Math.max(1.8, Math.min(2.6, faceH * 0.068));
    ctx.strokeStyle = pal.spec;
    ctx.lineWidth = specW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(capCx, capCy, capR, Math.PI * 1.16, Math.PI * 1.29);
    ctx.stroke();

    const dotAng = Math.PI * 1.07;
    ctx.fillStyle = pal.spec;
    ctx.beginPath();
    ctx.arc(capCx + Math.cos(dotAng) * capR, capCy + Math.sin(dotAng) * capR, specW * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  ctx.strokeStyle = pal.out;
  ctx.lineWidth = 1.85;
  roundRectPath(ctx, x + 0.5, drawY + 0.5, w - 1, drawH - 1, rad);
  ctx.stroke();
  ctx.restore();
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} label
 * @param {string} id
 * @param {{ variant?: 'wood' | 'orange' | 'green'; iconSprite?: string; redDot?: boolean; disabled?: boolean; fontSize?: number; payload?: any }} [opts]
 */
export function drawWoodBtn(r, ctx, x, y, w, h, label, id, opts = {}) {
  const { variant = 'wood', iconSprite, redDot = false, disabled = false, fontSize = 13, payload } = opts;
  const pressed = !disabled && typeof r.isHitPressed === 'function' && r.isHitPressed(id, payload);

  ctx.save();
  drawStorybookPill(ctx, x, y, w, h, variant, disabled, pressed);

  ctx.font = fontSpec(fontSize, '900');
  const textW = ctx.measureText(label).width;
  const icSize = iconSprite ? Math.min(20, h * 0.52) : 0;
  const icGap = iconSprite ? 4 : 0;
  const totalW = icSize + icGap + textW;
  const startX = x + (w - totalW) / 2;
  const lip = Math.max(2.6, Math.min(4.2, h * 0.105));
  const cy = y + (h - lip) * 0.5 + 0.5 + (pressed ? Math.min(1.8, lip * 0.5) : 0);

  if (iconSprite) {
    r.atlas.drawSprite(ctx, iconSprite, startX, cy - icSize / 2, icSize, icSize);
  }
  const strokeCol = variant === 'orange' && !disabled ? '#4a1f06' : (variant === 'green' ? '#183d1e' : '#3e1d13');
  const textCol = disabled && variant !== 'green' ? '#ded1c4' : '#fffaf0';
  drawOutlinedText(ctx, label, startX + icSize + icGap + textW / 2, cy + 0.5, textCol, strokeCol, 2.8);

  if (redDot && !disabled) {
    if (!r.atlas.drawSprite(ctx, 'badge_red_dot', x + w - 14, y - 4 + (pressed ? 1.5 : 0), 16, 16)) {
      ctx.fillStyle = '#e63329';
      ctx.beginPath();
      ctx.arc(x + w - 6, y + 4 + (pressed ? 1.5 : 0), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  r.hitBoxes.push({ id, x, y, w, h, disabled, payload });
}

/**
 * Clean bottom version caption across all in-game screens (Health Game Advice lives on Splash & Settings).
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawComplianceFooter(r, ctx) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const fy = r.logicalH - safeBot - 9;
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.font = fontSpec(9.5, 'bold');
  drawOutlinedText(ctx, `v${GAME_VERSION}`, r.logicalW / 2, fy, '#cfd4f2', '#202446', 2.0, 'center');
  ctx.restore();
}

/**
 * Shared Awning Carved-Wood Modal Backdrop matching 07-10 design mockups.
 * (Full-screen dimming veil is painted by CanvasRenderer so elastic pop-in scales only the modal frame.)
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} title
 * @param {string} subtitle
 * @param {number} [my=58]
 * @param {number} [mh]
 */
export function drawModalBackdrop(r, ctx, title, subtitle, my = 58, mh = r.logicalH - 96) {
  if (r.overlay === 'none') {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 16, 36, 0.64)';
    ctx.fillRect(0, 0, r.logicalW, r.logicalH);
    ctx.restore();
  }

  const mx = 14;
  const mw = r.logicalW - 28;
  drawBoardFrame(ctx, getSkinById('warm_wood'), mx, my, mw, mh, 0.36, '#faf0dc');
  if (r.atlas.loaded && r.atlas.has('awning_strip_red_cream')) {
    r.atlas.drawSprite(ctx, 'awning_strip_red_cream', mx + 12, my - 7, mw - 24, 34);
  } else {
    drawFallbackAwning(ctx, mx + 12, my - 5, mw - 24, 28, 11);
  }

  ctx.save();
  ctx.fillStyle = '#4a2b17';
  ctx.font = fontSpec(17, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, mx + 18, my + 44);
  ctx.restore();
  drawRichText(r, ctx, subtitle, mx + 18, my + 63, 10, '#8b6340', 'left');

  drawWoodCircleBtn(r, ctx, mx + mw - 28, my + 48, 15, 'btn_circle_close', 'close_overlay');
}

/**
 * Draw a circular painter avatar: clipped real WeChat avatar image when loaded,
 * or a warm colored initial medallion as immediate fallback.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx
 * @param {number} cy
 * @param {number} rad
 * @param {string | undefined} avatarUrl
 * @param {string} fallbackColor
 * @param {string} fallbackLabel
 */
export function drawCircularAvatar(r, ctx, cx, cy, rad, avatarUrl, fallbackColor, fallbackLabel) {
  if (rad <= 0) return;
  const img = avatarUrl && r.cloudSync ? r.cloudSync.getAvatarImage(avatarUrl) : null;
  const imgW = img ? Number(/** @type {any} */ (img).width) : 0;
  const imgH = img ? Number(/** @type {any} */ (img).height) : 0;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fillStyle = fallbackColor;
  ctx.fill();

  if (img && imgW > 0 && imgH > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, cx - rad, cy - rad, rad * 2, rad * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#fff';
    ctx.font = fontSpec(Math.max(9, Math.round(rad * 0.92)), 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallbackLabel || '画', cx, cy + 0.5);
  }

  ctx.strokeStyle = '#5a351c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw a crisp miniature Plan B matte domino tile (used in bottom legend, level-select cards, and skin swatches).
 * Supports base 3 types ('.' | '>' | '+') as well as P2-2 Heavy ('2') and Bridge ('=').
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {'.' | '>' | '+' | '2' | '='} tp
 * @param {SkinDef} skin
 */
export function drawMiniDominoIcon(r, ctx, x, y, size, tp, skin) {
  const depth = Math.max(1.5, Math.min(2.6, size * 0.11));
  const h = Math.max(8, size - depth * 0.6);
  const rad = Math.max(3, size * 0.23);
  const specPal = getSpecialTilePalette(skin);

  if (tp === '=') {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 26, 44, 0.22)';
    roundRectPath(ctx, x + 0.5, y + depth + 0.8, size - 1, h, rad);
    ctx.fill();
    const deckG = ctx.createLinearGradient(x, y, x, y + h);
    deckG.addColorStop(0, specPal.bridgeDeckTop);
    deckG.addColorStop(1, specPal.bridgeDeckBot);
    ctx.fillStyle = deckG;
    roundRectPath(ctx, x + 0.8, y + h * 0.14, size - 1.6, h * 0.74, Math.max(2, rad * 0.6));
    ctx.fill();
    const railH = Math.max(2.2, h * 0.23);
    ctx.fillStyle = specPal.bridgeRail;
    roundRectPath(ctx, x, y + 0.4, size, railH, railH * 0.45);
    ctx.fill();
    roundRectPath(ctx, x, y + h - railH + 0.4, size, railH, railH * 0.45);
    ctx.fill();
    ctx.strokeStyle = specPal.bridgeRail;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    const cx = x + size / 2;
    const cy = y + h / 2 + 0.2;
    const ar = size * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx - ar, cy);
    ctx.lineTo(cx + ar, cy);
    ctx.moveTo(cx, cy - ar * 0.8);
    ctx.lineTo(cx, cy + ar * 0.8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const isHeavy = tp === '2';
  const isSplit = tp === '+';
  const isTurn = tp === '>';
  const topCol = isHeavy ? specPal.heavyTop : (isSplit ? skin.splitTop : (isTurn ? skin.turnTop : skin.normalTop));
  const botCol = isHeavy ? specPal.heavyBot : (isSplit ? skin.splitBot : (isTurn ? skin.turnBot : skin.normalBot));
  const edgeCol = isHeavy ? specPal.heavyEdge : (isSplit ? skin.splitEdge : (isTurn ? skin.turnEdge : skin.normalEdge));

  ctx.save();
  ctx.fillStyle = edgeCol;
  roundRectPath(ctx, x, y + depth, size, h, rad);
  ctx.fill();

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, topCol);
  grad.addColorStop(1, botCol);
  ctx.fillStyle = grad;
  roundRectPath(ctx, x, y, size, h, rad);
  ctx.fill();

  ctx.strokeStyle = edgeCol;
  ctx.lineWidth = isHeavy ? 1.3 : 1;
  roundRectPath(ctx, x + 0.5, y + 0.5, size - 1, h - 1, rad);
  ctx.stroke();

  const cx = x + size / 2;
  const cy = y + h / 2;
  if (isHeavy) {
    const pw = Math.max(9, size * 0.70);
    const ph = Math.max(8, h * 0.62);
    ctx.fillStyle = specPal.badgeBg;
    roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph * 0.4);
    ctx.fill();
    ctx.fillStyle = specPal.badgeText;
    ctx.font = fontSpec(Math.max(7.5, Math.round(size * 0.44)), '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×2', cx, cy + 0.5);
  } else if (tp === '.') {
    const normalSp = skin.normalEmblem;
    const em = size * 0.78;
    if (!normalSp || !r.atlas.drawSprite(ctx, normalSp, cx - em / 2, cy - em / 2, em, em)) {
      const pr = Math.max(1.5, Math.min(2.8, size * 0.09));
      ctx.fillStyle = skin.pipColor;
      ctx.beginPath();
      ctx.arc(cx, cy, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tp === '>') {
    const em = size * 0.78;
    if (!r.atlas.drawSprite(ctx, 'domino_emblem_right', cx - em / 2, cy - em / 2, em, em)) {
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
    const splitSp = (skin.splitEmblem && r.atlas.has(skin.splitEmblem))
      ? skin.splitEmblem
      : 'domino_emblem_split';
    const em = size * 0.86;
    if (!r.atlas.drawSprite(ctx, splitSp, cx - em / 2, cy - em / 2, em, em)) {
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
 * Render a crisp miniature pixel artwork centered inside `(x, y, w, h)`.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} lv
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 */
export function drawMiniArt(r, ctx, lv, x, y, w, h) {
  const sub = Math.min((w - 2) / lv.W, (h - 2) / lv.H);
  if (sub < 0.8) return;
  const ox = x + (w - sub * lv.W) / 2;
  const oy = y + (h - sub * lv.H) / 2;
  const out = Math.max(0.8, Math.min(1.6, sub * 0.22));
  ctx.save();
  ctx.fillStyle = '#3b2216';
  for (let gy = 0; gy < lv.H; gy++) {
    for (let gx = 0; gx < lv.W; gx++) {
      if (!lv.colors[gy * lv.W + gx]) continue;
      ctx.fillRect(
        ox + gx * sub - out,
        oy + gy * sub - out,
        sub + out * 2 + 0.3,
        sub + out * 2 + 0.3
      );
    }
  }
  for (let gy = 0; gy < lv.H; gy++) {
    for (let gx = 0; gx < lv.W; gx++) {
      const ch = lv.colors[gy * lv.W + gx];
      if (!ch) continue;
      const rightFilled = gx + 1 < lv.W && Boolean(lv.colors[gy * lv.W + (gx + 1)]);
      const botFilled = gy + 1 < lv.H && Boolean(lv.colors[(gy + 1) * lv.W + gx]);
      ctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
      ctx.fillRect(
        ox + gx * sub,
        oy + gy * sub,
        sub + (rightFilled ? 0.55 : 0),
        sub + (botFilled ? 0.55 : 0)
      );
    }
  }
  ctx.restore();
}

/**
 * Crisp single-tone silhouette thumbnail of a level's domino mask (exactly what the player sees at
 * level start — zero color spoilers). Used as the gallery "next painting" teaser.
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} lv
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} fill
 * @param {string} contour
 * @returns {boolean} whether anything was drawn
 */
export function drawMiniSilhouette(ctx, lv, x, y, w, h, fill, contour) {
  const sub = Math.min((w - 2) / lv.W, (h - 2) / lv.H);
  if (!(sub >= 0.8)) return false;
  const ox = x + (w - sub * lv.W) / 2;
  const oy = y + (h - sub * lv.H) / 2;
  const out = Math.max(0.7, Math.min(1.4, sub * 0.2));
  ctx.save();
  ctx.fillStyle = contour;
  for (let i = 0; i < lv.W * lv.H; i++) {
    if (!lv.present[i]) continue;
    const gx = i % lv.W;
    const gy = Math.floor(i / lv.W);
    ctx.fillRect(ox + gx * sub - out, oy + gy * sub - out, sub + out * 2 + 0.3, sub + out * 2 + 0.3);
  }
  ctx.fillStyle = fill;
  for (let i = 0; i < lv.W * lv.H; i++) {
    if (!lv.present[i]) continue;
    const gx = i % lv.W;
    const gy = Math.floor(i / lv.W);
    ctx.fillRect(ox + gx * sub, oy + gy * sub, sub + 0.45, sub + 0.45);
  }
  ctx.restore();
  return true;
}
