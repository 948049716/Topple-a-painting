// @ts-check
import { roundRectPath } from './domino-cache.js';
import { SKIN_AMBIENT_PALETTES, SKIN_FRAME_PALETTES, UI_COLORS, rgba } from './ui-tokens.js';

/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('./canvas-renderer.js').CanvasRenderer} CanvasRenderer */

export const TABLE_TOP_OVER = 104;
export const TABLE_BOT_OVER = 14;
export const TABLE_SIDE_OVER = 12;

/**
 * Procedural fallback awning when spritesheet hasn't loaded yet.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} count
 */
export function drawFallbackAwning(ctx, x, y, w, h, count) {
  const sw = w / count;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sx = x + i * sw;
    ctx.fillStyle = i % 2 === 0 ? UI_COLORS.wood.awningRed : UI_COLORS.wood.awningCream;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + sw, y);
    ctx.lineTo(sx + sw, y + h - sw * 0.4);
    ctx.arc(sx + sw / 2, y + h - sw * 0.4, sw / 2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = UI_COLORS.wood.awningStroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Subtle embossed watermark inside empty recessed board slots matching the 4 skin designs.
 * @param {CanvasRenderingContext2D} ctx
 * @param {'dot' | 'paw' | 'star' | 'bamboo'} motif
 * @param {number} cx
 * @param {number} cy
 * @param {number} cs
 */
export function drawRecessedSlotMotif(ctx, motif, cx, cy, cs) {
  ctx.save();
  ctx.translate(cx, cy);
  if (motif === 'dot') {
    const rad = Math.max(1.5, cs * 0.068);
    ctx.fillStyle = UI_COLORS.slotMotif.dotShadow;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = UI_COLORS.slotMotif.dotHighlight;
    ctx.beginPath();
    ctx.arc(0, rad * 0.42, rad * 0.65, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'paw') {
    ctx.fillStyle = UI_COLORS.slotMotif.paw;
    const rad = cs * 0.145;
    ctx.beginPath();
    ctx.arc(0, rad * 0.55, rad * 0.92, 0, Math.PI * 2);
    ctx.fill();
    const toes = [
      [-rad * 1.15, -rad * 0.25, rad * 0.36],
      [-rad * 0.42, -rad * 0.88, rad * 0.40],
      [rad * 0.42, -rad * 0.88, rad * 0.40],
      [rad * 1.15, -rad * 0.25, rad * 0.36]
    ];
    for (const [tx, ty, tr] of toes) {
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'star') {
    ctx.fillStyle = UI_COLORS.slotMotif.star;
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
    const d = cs * 0.22;
    const dr = Math.max(0.8, cs * 0.028);
    for (const [dx, dy] of [[-d, -d], [d, -d], [-d, d], [d, d]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 'bamboo') {
    ctx.strokeStyle = UI_COLORS.slotMotif.bambooStroke;
    ctx.fillStyle = UI_COLORS.slotMotif.bambooFill;
    ctx.lineWidth = Math.max(1.1, cs * 0.042);
    ctx.lineCap = 'round';
    const h = cs * 0.24;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, -h * 0.85);
    ctx.stroke();
    /**
     * @param {number} lx
     * @param {number} ly
     * @param {number} ang
     * @param {number} len
     */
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
export function drawBrassPinStud(ctx, cx, cy) {
  ctx.save();
  ctx.fillStyle = UI_COLORS.wood.brassShadow;
  ctx.beginPath();
  ctx.arc(cx, cy + 1.0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createLinearGradient(cx, cy - 3.2, cx, cy + 3.2);
  g.addColorStop(0, UI_COLORS.wood.brassTop);
  g.addColorStop(0.55, UI_COLORS.wood.brassMid);
  g.addColorStop(1, UI_COLORS.wood.brassBot);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = UI_COLORS.wood.brassStroke;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = UI_COLORS.wood.brassSheen;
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
export function drawBambooCornerStubs(ctx, ox, oy, fw, fh) {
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
    ctx.fillStyle = UI_COLORS.wood.bambooStub;
    roundRectPath(ctx, sx, sy, sw, sh, 4);
    ctx.fill();
    ctx.strokeStyle = UI_COLORS.wood.bambooStroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw corner hardware, bamboo node joints, and floating accents matching each approved skin sheet.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} ox
 * @param {number} oy
 * @param {number} fw
 * @param {number} fh
 */
export function drawSkinFrameDecor(r, ctx, skin, ox, oy, fw, fh) {
  if (skin.id === 'warm_wood') {
    drawBrassPinStud(ctx, ox + 7.5, oy + fh - 8.5);
    drawBrassPinStud(ctx, ox + fw - 7.5, oy + fh - 8.5);
    return;
  }
  if (skin.id === 'sakura_cat') {
    const sz = 14;
    const pts = [
      [ox + 1.5, oy + fh - sz - 2.5],
      [ox + fw - sz - 1.5, oy + fh - sz - 2.5]
    ];
    for (const [px, py] of pts) {
      r.atlas.drawSprite(ctx, 'ornament_sakura_flower', px, py, sz, sz);
    }
    ctx.save();
    ctx.translate(ox - 1, oy + 48);
    ctx.rotate(-0.45);
    r.atlas.drawSprite(ctx, 'ornament_sakura_petal', -7, -7, 14, 14);
    ctx.restore();
    ctx.save();
    ctx.translate(ox + fw + 1, oy + 44);
    ctx.rotate(0.72);
    r.atlas.drawSprite(ctx, 'ornament_sakura_petal', -7, -7, 14, 14);
    ctx.restore();
  } else if (skin.id === 'starlight_whale') {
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
      r.atlas.drawSprite(ctx, 'ornament_whale_corner', -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  } else if (skin.id === 'bamboo_panda') {
    ctx.save();
    const sideSegs = 4;
    for (let i = 1; i < sideSegs; i++) {
      const ny = oy + 30 + ((fh - 50) * i) / sideSegs;
      for (const nx of [ox + 1, ox + fw - 10]) {
        ctx.fillStyle = UI_COLORS.wood.bambooNodeDark;
        roundRectPath(ctx, nx, ny - 2, 9, 4.2, 2);
        ctx.fill();
        ctx.fillStyle = UI_COLORS.wood.bambooNodeLight;
        roundRectPath(ctx, nx + 1, ny - 1.2, 7, 1.5, 1);
        ctx.fill();
      }
    }
    const botSegs = 3;
    for (let i = 1; i < botSegs; i++) {
      const nx = ox + 28 + ((fw - 56) * i) / botSegs;
      const ny = oy + fh - 10;
      ctx.fillStyle = UI_COLORS.wood.bambooNodeDark;
      roundRectPath(ctx, nx - 2, ny, 4.2, 9, 2);
      ctx.fill();
      ctx.fillStyle = UI_COLORS.wood.bambooNodeLight;
      roundRectPath(ctx, nx - 1.2, ny + 1, 1.5, 7, 1);
      ctx.fill();
    }
    ctx.restore();

    const ksz = 20;
    const botKnots = [
      [ox - 4, oy + fh - ksz + 3],
      [ox + fw - ksz + 4, oy + fh - ksz + 3]
    ];
    for (const [kx, ky] of botKnots) {
      r.atlas.drawSprite(ctx, 'ornament_panda_knot', kx, ky, ksz, ksz);
    }
  }
}

/**
 * Draw the active skin's scalloped awning cleanly aligned to the board top,
 * plus foreground top corner studs/knots right beneath the awning rim.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} frameX
 * @param {number} frameY
 * @param {number} frameW
 */
export function drawSkinAwning(r, ctx, skin, frameX, frameY, frameW) {
  if (skin.id === 'sakura_cat' && r.atlas.has('skin_awning_sakura_cat')) {
    const f = r.atlas.frames['skin_awning_sakura_cat'];
    const dw = frameW + 8;
    const dh = Math.round(dw * (f.h / f.w));
    const ax = frameX - 4;
    const ay = frameY + 25 - dh;
    r.atlas.drawSprite(ctx, 'skin_awning_sakura_cat', ax, ay, dw, dh);
    const sz = 14;
    r.atlas.drawSprite(ctx, 'ornament_sakura_flower', frameX + 1.5, frameY + 20, sz, sz);
    r.atlas.drawSprite(ctx, 'ornament_sakura_flower', frameX + frameW - sz - 1.5, frameY + 20, sz, sz);
    return;
  }
  if (skin.id === 'starlight_whale' && r.atlas.has('skin_awning_starlight_whale')) {
    const f = r.atlas.frames['skin_awning_starlight_whale'];
    const dw = frameW - 10;
    const dh = Math.round(dw * (f.h / f.w));
    const ax = frameX + 5;
    const ay = frameY + 25 - dh;
    r.atlas.drawSprite(ctx, 'skin_awning_starlight_whale', ax, ay, dw, dh);
    return;
  }
  if (skin.id === 'bamboo_panda' && r.atlas.has('skin_awning_bamboo_panda')) {
    const f = r.atlas.frames['skin_awning_bamboo_panda'];
    const dw = frameW + 8;
    const dh = Math.round(dw * (f.h / f.w));
    const ax = frameX - 4;
    const ay = frameY + 26 - dh;
    r.atlas.drawSprite(ctx, 'skin_awning_bamboo_panda', ax, ay, dw, dh);
    const ksz = 18;
    r.atlas.drawSprite(ctx, 'ornament_panda_knot', frameX - 4, frameY + 16, ksz, ksz);
    r.atlas.drawSprite(ctx, 'ornament_panda_knot', frameX + frameW - ksz + 4, frameY + 16, ksz, ksz);
    return;
  }

  if (skin.id === 'warm_wood' && r.atlas.has('skin_awning_warm_wood')) {
    const f = r.atlas.frames['skin_awning_warm_wood'];
    const dw = frameW + 4;
    const dh = Math.round(dw * (f.h / f.w));
    const ax = frameX - 2;
    const ay = frameY + 28 - dh;
    r.atlas.drawSprite(ctx, 'skin_awning_warm_wood', ax, ay, dw, dh);
    drawBrassPinStud(ctx, frameX + 7.5, frameY + 32.5);
    drawBrassPinStud(ctx, frameX + frameW - 7.5, frameY + 32.5);
    return;
  }

  if (r.atlas.has('awning_strip_red_cream')) {
    r.atlas.drawSprite(ctx, 'awning_strip_red_cream', frameX + 12, frameY - 7, frameW - 24, 34);
  } else {
    drawFallbackAwning(ctx, frameX + 14, frameY - 6, frameW - 28, 28, 11);
  }
}

/**
 * Subtle continuous storybook wood-grain strokes clipped smoothly inside a frame rail.
 * Guarded for headless/mock contexts without bezierCurveTo.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @param {number} k
 */
function drawWoodGrain(ctx, x, y, w, h, r, k) {
  if (typeof ctx.bezierCurveTo !== 'function') return;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.strokeStyle = UI_COLORS.surface.woodGrain;
  ctx.lineWidth = Math.max(0.7, 1.8 * k);
  // Subtle natural vertical wood grain along left & right frame stiles (zero horizontal cross-marks)
  const offsets = [7.5 * k, 14 * k];
  for (const off of offsets) {
    const lx = x + off;
    ctx.beginPath();
    ctx.moveTo(lx, y - 6 * k);
    ctx.bezierCurveTo(lx - 1.6 * k, y + h * 0.32, lx + 1.6 * k, y + h * 0.68, lx, y + h + 6 * k);
    ctx.stroke();

    const rx = x + w - off;
    ctx.beginPath();
    ctx.moveTo(rx, y - 6 * k);
    ctx.bezierCurveTo(rx + 1.6 * k, y + h * 0.32, rx - 1.6 * k, y + h * 0.68, rx, y + h + 6 * k);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw a 100% seamless single-path vector board/modal frame for any of the 4 skins.
 * Reproduces the exact storybook palette, bevels, wood grain, gold inlay, bamboo molding,
 * and felt gradient at native DPR without any 9-slice seams on iOS CoreGraphics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} ox
 * @param {number} oy
 * @param {number} fw
 * @param {number} fh
 * @param {number} [frameScale=0.36]
 * @param {string | null} [innerBgOverride=null]
 */
export function drawBoardFrame(ctx, skin, ox, oy, fw, fh, frameScale = 0.36, innerBgOverride = null) {
  const k = frameScale;
  const x = ox + 8 * k;
  const y = oy + 8 * k;
  const w = Math.max(12, fw - 16 * k);
  const h = Math.max(12, fh - 18 * k);
  const strokeW = Math.max(1.0, 4 * k);

  ctx.save();
  // Grounded ambient drop shadow
  ctx.fillStyle = UI_COLORS.surface.boardDropShadow;
  roundRectPath(ctx, x + 2 * k, y + 9 * k, w, h, 34 * k);
  ctx.fill();

  const style = skin.id;
  if (style === 'sakura_cat') {
    const fp = SKIN_FRAME_PALETTES.sakura_cat;
    const pad = 24 * k;
    ctx.fillStyle = fp.lip;
    roundRectPath(ctx, x, y + 6 * k, w, h, 32 * k);
    ctx.fill();
    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, fp.grad0);
    fg.addColorStop(0.45, fp.grad1);
    fg.addColorStop(1.0, fp.grad2);
    ctx.fillStyle = fg;
    roundRectPath(ctx, x, y, w, h, 32 * k);
    ctx.fill();
    drawWoodGrain(ctx, x, y, w, h, 32 * k, k);

    ctx.strokeStyle = fp.innerHighlight;
    ctx.lineWidth = Math.max(0.8, 3 * k);
    roundRectPath(ctx, x + 4.5 * k, y + 4.5 * k, w - 9 * k, h - 9 * k, 28 * k);
    ctx.stroke();

    ctx.fillStyle = fp.recess;
    roundRectPath(ctx, x + pad - 5 * k, y + pad - 5 * k, w - (pad - 5 * k) * 2, h - (pad - 5 * k) * 2, 20 * k);
    ctx.fill();

    if (innerBgOverride) {
      ctx.fillStyle = innerBgOverride;
    } else {
      const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
      bg.addColorStop(0, skin.feltBg || fp.feltFallbackTop);
      bg.addColorStop(1, skin.feltBgBot || fp.feltFallbackBot);
      ctx.fillStyle = bg;
    }
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 16 * k);
    ctx.fill();
    ctx.strokeStyle = fp.innerStroke;
    ctx.lineWidth = Math.max(0.8, 2.6 * k);
    ctx.stroke();

    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    roundRectPath(ctx, x, y, w, h, 32 * k);
    ctx.stroke();
  } else if (style === 'starlight_whale') {
    const fp = SKIN_FRAME_PALETTES.starlight_whale;
    const pad = 24 * k;
    ctx.fillStyle = fp.lip;
    roundRectPath(ctx, x, y + 6 * k, w, h, 30 * k);
    ctx.fill();
    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, fp.grad0);
    fg.addColorStop(0.5, fp.grad1);
    fg.addColorStop(1.0, fp.grad2);
    ctx.fillStyle = fg;
    roundRectPath(ctx, x, y, w, h, 30 * k);
    ctx.fill();

    ctx.strokeStyle = fp.innerHighlight;
    ctx.lineWidth = Math.max(0.8, 2.6 * k);
    roundRectPath(ctx, x + 4 * k, y + 4 * k, w - 8 * k, h - 8 * k, 26 * k);
    ctx.stroke();

    const goldG = ctx.createLinearGradient(x, y, x + w, y + h);
    goldG.addColorStop(0.0, fp.gold0);
    goldG.addColorStop(0.5, fp.gold1);
    goldG.addColorStop(1.0, fp.gold2);
    ctx.fillStyle = goldG;
    roundRectPath(ctx, x + pad - 7 * k, y + pad - 7 * k, w - (pad - 7 * k) * 2, h - (pad - 7 * k) * 2, 21 * k);
    ctx.fill();
    ctx.strokeStyle = fp.goldStroke;
    ctx.lineWidth = Math.max(0.7, 2 * k);
    ctx.stroke();

    if (innerBgOverride) {
      ctx.fillStyle = innerBgOverride;
    } else {
      const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
      bg.addColorStop(0, skin.feltBg || fp.feltFallbackTop);
      bg.addColorStop(1, skin.feltBgBot || fp.feltFallbackBot);
      ctx.fillStyle = bg;
    }
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 15 * k);
    ctx.fill();
    ctx.strokeStyle = fp.innerStroke;
    ctx.lineWidth = Math.max(0.8, 2.6 * k);
    ctx.stroke();

    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    roundRectPath(ctx, x, y, w, h, 30 * k);
    ctx.stroke();
  } else if (style === 'bamboo_panda') {
    const fp = SKIN_FRAME_PALETTES.bamboo_panda;
    const pad = 24 * k;
    ctx.fillStyle = fp.lip;
    roundRectPath(ctx, x, y + 6 * k, w, h, 28 * k);
    ctx.fill();
    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, fp.grad0);
    fg.addColorStop(0.45, fp.grad1);
    fg.addColorStop(1.0, fp.grad2);
    ctx.fillStyle = fg;
    roundRectPath(ctx, x, y, w, h, 28 * k);
    ctx.fill();

    ctx.strokeStyle = fp.innerHighlight;
    ctx.lineWidth = Math.max(0.8, 3.2 * k);
    roundRectPath(ctx, x + 5 * k, y + 5 * k, w - 10 * k, h - 10 * k, 24 * k);
    ctx.stroke();

    ctx.fillStyle = fp.recess;
    roundRectPath(ctx, x + pad - 5 * k, y + pad - 5 * k, w - (pad - 5 * k) * 2, h - (pad - 5 * k) * 2, 18 * k);
    ctx.fill();

    if (innerBgOverride) {
      ctx.fillStyle = innerBgOverride;
    } else {
      const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
      bg.addColorStop(0, skin.feltBg || fp.feltFallbackTop);
      bg.addColorStop(1, skin.feltBgBot || fp.feltFallbackBot);
      ctx.fillStyle = bg;
    }
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 14 * k);
    ctx.fill();
    ctx.strokeStyle = fp.innerStroke;
    ctx.lineWidth = Math.max(0.8, 2.6 * k);
    ctx.stroke();

    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    roundRectPath(ctx, x, y, w, h, 28 * k);
    ctx.stroke();
  } else {
    // Classic humble warm chestnut wood frame (board + gallery + modal backdrop)
    const fp = SKIN_FRAME_PALETTES.warm_wood;
    const pad = 22 * k;
    ctx.fillStyle = fp.lip;
    roundRectPath(ctx, x, y + 6 * k, w, h, 32 * k);
    ctx.fill();
    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, fp.grad0);
    fg.addColorStop(0.5, fp.grad1);
    fg.addColorStop(1.0, fp.grad2);
    ctx.fillStyle = fg;
    roundRectPath(ctx, x, y, w, h, 32 * k);
    ctx.fill();
    drawWoodGrain(ctx, x, y, w, h, 32 * k, k);

    ctx.strokeStyle = fp.innerHighlight;
    ctx.lineWidth = Math.max(0.8, 3.2 * k);
    roundRectPath(ctx, x + 4.5 * k, y + 4.5 * k, w - 9 * k, h - 9 * k, 28 * k);
    ctx.stroke();

    if (k >= 0.25) {
      ctx.strokeStyle = fp.inlayGroove;
      ctx.lineWidth = Math.max(0.6, 1.6 * k);
      roundRectPath(ctx, x + 11 * k, y + 11 * k, w - 22 * k, h - 22 * k, 23 * k);
      ctx.stroke();
    }

    ctx.fillStyle = fp.recess;
    roundRectPath(ctx, x + pad - 5 * k, y + pad - 5 * k, w - (pad - 5 * k) * 2, h - (pad - 5 * k) * 2, 20 * k);
    ctx.fill();

    if (innerBgOverride) {
      ctx.fillStyle = innerBgOverride;
    } else {
      const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
      bg.addColorStop(0, skin.feltBg || fp.feltFallbackTop);
      bg.addColorStop(1, skin.feltBgBot || skin.feltBg || fp.feltFallbackBot);
      ctx.fillStyle = bg;
    }
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 16 * k);
    ctx.fill();
    ctx.strokeStyle = fp.innerStroke;
    ctx.lineWidth = Math.max(0.8, 2.5 * k);
    ctx.stroke();

    ctx.strokeStyle = fp.stroke;
    ctx.lineWidth = strokeW;
    roundRectPath(ctx, x, y, w, h, 32 * k);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Zero-asset procedural ambient atmosphere veil & drifting seasonal motes tailored to all 4 skins.
 * Strictly zero `createRadialGradient`, zero `shadowBlur`, and zero per-frame allocations.
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} w
 * @param {number} h
 * @param {number} nowMs
 * @param {number} [intensity=1]
 */
export function drawSkinAmbientBackdrop(ctx, skin, w, h, nowMs, intensity = 1) {
  if (w <= 0 || h <= 0 || intensity <= 0.01) return;
  const tSec = nowMs * 0.001;

  ctx.save();
  // 1) Subtle atmospheric tint veil harmonizing the shared night-village backdrop with active skin
  const veil = ctx.createLinearGradient(0, 0, 0, h);
  const ambKey = skin.id === 'sakura_cat' || skin.id === 'starlight_whale' || skin.id === 'bamboo_panda'
    ? skin.id
    : 'warm_wood';
  const ambPal = SKIN_AMBIENT_PALETTES[ambKey];
  for (const s of ambPal.veil) {
    veil.addColorStop(s.stop, rgba(s.rgb, s.alpha * intensity));
  }
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, w, h);

  // 2) Lightweight drifting ambient motes (14 deterministic golden-ratio seeds)
  const count = 14;
  for (let i = 0; i < count; i++) {
    const seedX = ((i * 0.6180339) % 1);
    const seedY = ((i * 0.381966 + 0.17) % 1);
    const speed = 0.018 + (i % 4) * 0.006;

    if (skin.id === 'sakura_cat') {
      const motes = SKIN_AMBIENT_PALETTES.sakura_cat.motes;
      // Drifting gently tumbling sakura petals
      const py = ((seedY + tSec * speed) % 1.08 - 0.04) * h;
      const px = ((seedX + tSec * 0.014 + Math.sin(tSec * 0.9 + i * 1.3) * 0.04) % 1.08 + 1.08) % 1.08 * w - w * 0.04;
      const sz = 3.2 + (i % 3) * 1.1;
      const alpha = (0.36 + 0.24 * Math.sin(tSec * 1.6 + i)) * intensity;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      ctx.rotate(tSec * (0.65 + (i % 3) * 0.25) + i);
      ctx.scale(sz * 1.15, sz * 0.58);
      ctx.fillStyle = motes[i % 2];
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (skin.id === 'starlight_whale') {
      const motes = SKIN_AMBIENT_PALETTES.starlight_whale.motes;
      // Soft twinkling starlight sparkles floating across upper & side sky
      const px = seedX * w;
      const py = seedY * h;
      const twinkle = 0.5 + 0.5 * Math.sin(tSec * (1.8 + (i % 4) * 0.55) + i * 2.1);
      const alpha = (0.14 + 0.52 * twinkle) * intensity;
      const arm = (2.8 + (i % 3) * 1.3) * (0.75 + 0.35 * twinkle);
      const waist = arm * 0.28;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      ctx.fillStyle = motes[i % 3];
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
      ctx.restore();
    } else if (skin.id === 'bamboo_panda') {
      const pandaAmb = SKIN_AMBIENT_PALETTES.bamboo_panda;
      // Swaying courtyard bamboo leaves & pale jade fireflies
      const py = ((seedY + tSec * speed * 0.85) % 1.08 - 0.04) * h;
      const px = ((seedX + Math.sin(tSec * 1.1 + i * 1.7) * 0.05) % 1.06 + 1.06) % 1.06 * w - w * 0.03;
      const alpha = (0.28 + 0.26 * Math.sin(tSec * 1.4 + i * 1.5)) * intensity;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      if (i % 3 === 0) {
        ctx.fillStyle = pandaAmb.firefly;
        ctx.beginPath();
        ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const len = 4.0 + (i % 3) * 1.2;
        ctx.rotate(Math.sin(tSec * 1.2 + i) * 0.65 - 0.35);
        ctx.scale(len, len * 0.36);
        ctx.fillStyle = pandaAmb.leaves[i % 2];
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      const motes = SKIN_AMBIENT_PALETTES.warm_wood.motes;
      // Warm sunlit atelier golden dust motes drifting gently upward
      const py = ((seedY - tSec * speed * 0.65) % 1 + 1) % 1 * h;
      const px = ((seedX + Math.sin(tSec * 0.75 + i * 1.9) * 0.03) % 1 + 1) % 1 * w;
      const pulse = 0.5 + 0.5 * Math.sin(tSec * 1.5 + i * 2.3);
      const rad = 1.6 + (i % 3) * 0.7;
      ctx.save();
      ctx.globalAlpha = Math.max(0, (0.14 + 0.26 * pulse) * intensity);
      ctx.fillStyle = motes[i % 2];
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Layer 0 offscreen cache: seamless vector themed board frame + recessed grid wells + embossed motifs + corner decor + awning.
 * @param {CanvasRenderer} r
 * @param {SkinDef} skin
 */
export function ensureTableCache(r, skin) {
  const { W, H } = r.engine.currentLevel();
  const { frameX, frameY, frameW, frameH, gridX, gridY, cellSize, gap } = r.board;
  const dpr = r.vp.dpr * r.scale;
  const key = `${skin.id}_v6_${W}x${H}_${frameW}_${frameH}_${cellSize}_${dpr.toFixed(3)}_${r.atlas.loaded ? 1 : 0}`;
  if (r.tableCache && r.tableCacheKey === key) return;
  r.tableCacheKey = key;

  const ox = TABLE_SIDE_OVER;
  const oy = TABLE_TOP_OVER;
  const physW = Math.max(1, Math.ceil((frameW + TABLE_SIDE_OVER * 2) * dpr));
  const physH = Math.max(1, Math.ceil((frameH + TABLE_TOP_OVER + TABLE_BOT_OVER) * dpr));
  r.tableCache = r.platform.createOffscreenCanvas(physW, physH);
  const tctx = r.tableCache.getContext('2d');
  if (!tctx) return;

  tctx.save();
  tctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in tctx) {
    try {
      tctx.imageSmoothingQuality = 'high';
    } catch {
      // ignore on runtimes with read-only property
    }
  }
  tctx.scale(dpr, dpr);

  if (skin.id === 'bamboo_panda') {
    drawBambooCornerStubs(tctx, ox, oy, frameW, frameH);
  }

  drawBoardFrame(tctx, skin, ox, oy, frameW, frameH, 0.36);

  const localGx = gridX - frameX + ox;
  const localGy = gridY - frameY + oy;
  const step = cellSize + gap;
  const slotR = Math.max(4, cellSize * 0.22);
  tctx.fillStyle = skin.slotFill || UI_COLORS.slotMotif.defaultSlot;
  for (let row = 0; row < H; row++) {
    for (let col = 0; col < W; col++) {
      const cx = localGx + col * step;
      const cy = localGy + row * step;
      roundRectPath(tctx, cx, cy, cellSize, cellSize, slotR);
      tctx.fill();
    }
  }
  if (skin.slotMotif && skin.slotMotif !== 'none') {
    for (let row = 0; row < H; row++) {
      for (let col = 0; col < W; col++) {
        const cx = localGx + col * step + cellSize / 2;
        const cy = localGy + row * step + cellSize / 2;
        drawRecessedSlotMotif(tctx, skin.slotMotif, cx, cy, cellSize);
      }
    }
  }

  drawSkinFrameDecor(r, tctx, skin, ox, oy, frameW, frameH);
  drawSkinAwning(r, tctx, skin, ox, oy, frameW);

  tctx.restore();
}
