// @ts-check
import { ART_PALETTE, DIR_RAD, DV, FALL_DOMINO_MS, FALL_TILE_MS } from '../core/constants.js';
import { victoryPanelTop } from './victory.js';
import { previewSteps } from './preview-steps.js';
import { drawArtSeams } from './art-contour.js';
import { drawSkinAwning } from './board-decor.js';
import { roundRectPath } from './domino-cache.js';
import { fontSpec } from './ui-atlas.js';
import { UI_COLORS, UI_RGB, WIN_MAT_COLORS, rgba } from './ui-tokens.js';

export { WIN_MAT_COLORS };

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').EngineSnapshot} EngineSnapshot */
/** @typedef {import('../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('./canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Draw one crisp glossy enamel 1x1 colored pixel brick directly at native Retina DPR.
 * Zero bitmap upscaling, consistent across all 34 pure ART_PALETTE colors.
 * @param {CanvasRenderer} _r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} cs
 * @param {string | null} code
 * @param {number} [fusionT=0]
 * @param {number} [gap=0]
 */
export function drawPixelTile(_r, ctx, x, y, cs, code, fusionT = 0, gap = 0) {
  if (!code) return;
  const col = ART_PALETTE[code] || UI_COLORS.pixel.fallbackOrange;
  const expand = gap * fusionT;
  const bx = x - expand * 0.5;
  const by = y - expand * 0.5;
  const bw = cs + expand;
  const bh = cs + expand;

  if (fusionT >= 0.98) {
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw + 0.45, bh + 0.45);
    return;
  }

  const rimAlpha = Math.max(0, 1 - fusionT);
  const pad = Math.max(0.25, cs * 0.02) * rimAlpha;
  const w = bw - pad * 2;
  const h = bh - pad * 2;
  const rad = Math.max(1.8, w * 0.21) * rimAlpha;

  ctx.save();
  ctx.fillStyle = col;
  roundRectPath(ctx, bx + pad, by + pad, w, h, rad);
  ctx.fill();

  if (h >= 8 && rimAlpha > 0.06) {
    // Tactile bottom bevel depth
    const sh = Math.max(1.6, h * 0.14);
    ctx.fillStyle = rgba(UI_RGB.tileBevelShadow, 0.16 * rimAlpha);
    roundRectPath(ctx, bx + pad, by + pad + h - sh, w, sh, rad * 0.5);
    ctx.fill();
    // Crisp glossy top highlight gleam (the Level 1 signature!)
    const hi = Math.max(1.6, h * 0.15);
    const hiInset = Math.max(1.2, w * 0.09);
    ctx.fillStyle = rgba(UI_RGB.tileTopHighlight, 0.34 * rimAlpha);
    roundRectPath(ctx, bx + pad + hiInset, by + pad + Math.max(0.8, h * 0.06), Math.max(1, w - hiInset * 2), hi, rad * 0.4);
    ctx.fill();
  }

  if (rimAlpha > 0.06) {
    ctx.strokeStyle = rgba(UI_RGB.tileOutline, 0.48 * rimAlpha);
    ctx.lineWidth = Math.max(0.85, Math.min(1.4, w * 0.055));
    roundRectPath(ctx, bx + pad + 0.45, by + pad + 0.45, Math.max(1, w - 0.9), Math.max(1, h - 0.9), rad);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw one domino's revealed glossy pixel tile (1 domino = 1 pure glossy enamel pixel).
 * Supports smooth gap fusion (`fusionT: 0 -> 1`) during the victory golden wave.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} level
 * @param {number} cellIndex
 * @param {number} x
 * @param {number} y
 * @param {number} cs
 * @param {number} [fusionT=0]
 */
export function drawCellTile(r, ctx, level, cellIndex, x, y, cs, fusionT = 0) {
  drawPixelTile(r, ctx, x, y, cs, level.colors[cellIndex], fusionT, r.board.gap);
}

/** @param {CanvasRenderer} r */
export function rebuildSettledCache(r) {
  const level = r.engine.currentLevel();
  const { W, H, present } = level;
  const { cellSize, gap } = r.board;
  const gridW = W * cellSize + (W - 1) * gap;
  const gridH = H * cellSize + (H - 1) * gap;
  const dpr = r.vp.dpr * r.scale;
  r.settledCache = r.platform.createOffscreenCanvas(
    Math.max(1, Math.ceil(gridW * dpr)),
    Math.max(1, Math.ceil(gridH * dpr))
  );
  r.settledCtx = r.settledCache.getContext('2d');
  if (!r.settledCtx) return;
  r.settledCtx.save();
  r.settledCtx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in r.settledCtx) {
    try {
      r.settledCtx.imageSmoothingQuality = 'high';
    } catch {
      // ignore read-only property
    }
  }
  r.settledCtx.scale(dpr, dpr);
  r.settledCtx.clearRect(0, 0, gridW, gridH);
  for (let i = 0; i < W * H; i++) {
    if (present[i] && r.visualDown[i] === 1) {
      const x = (i % W) * (cellSize + gap);
      const y = Math.floor(i / W) * (cellSize + gap);
      drawCellTile(r, r.settledCtx, level, i, x, y, cellSize, 0);
    }
  }
  for (let i = 0; i < W * H; i++) {
    if (present[i] && r.visualDown[i] === 1) {
      drawSettledBridges(r, r.settledCtx, level, i, false);
    }
  }
  r.settledCtx.restore();
}

/**
 * P3 recognizability: softly bridge the felt gap between revealed neighbor pixels of the SAME color,
 * so already-pushed regions read as continuous painted shapes (eyes, petals, lens...) instead of
 * scattered mosaic dots — while color boundaries keep their crisp gap and every glossy brick keeps its
 * top gleam & bottom bevel. Pure `fillRect`, zero drawImage.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} level
 * @param {number} i
 * @param {boolean} allSides `true` = bridge to all 4 neighbors (incremental stamp), `false` = right/down only (full rebuild)
 * @returns {number} bridges drawn
 */
export function drawSettledBridges(r, ctx, level, i, allSides) {
  const { W, H, present, colors } = level;
  const { cellSize, gap } = r.board;
  const code = colors[i];
  if (!code || !(gap > 0) || cellSize < 8) return 0;
  const col = ART_PALETTE[code];
  if (!col) return 0;
  const step = cellSize + gap;
  const gx = i % W;
  const gy = Math.floor(i / W);
  const inset = Math.min(1.4, cellSize * 0.07);
  const a0 = cellSize * 0.15;
  const a1 = cellSize * 0.86;
  let n = 0;
  ctx.fillStyle = col;
  const dirs = allSides ? [[1, 0], [0, 1], [-1, 0], [0, -1]] : [[1, 0], [0, 1]];
  for (const [dx, dy] of dirs) {
    const nx = gx + dx;
    const ny = gy + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const j = ny * W + nx;
    if (!present[j] || r.visualDown[j] !== 1 || colors[j] !== code) continue;
    const lx = Math.min(gx, nx) * step;
    const ly = Math.min(gy, ny) * step;
    if (dx !== 0) {
      ctx.fillRect(lx + cellSize - inset, ly + a0, gap + inset * 2, a1 - a0);
    } else {
      ctx.fillRect(lx + a0, ly + cellSize - inset, a1 - a0, gap + inset * 2);
    }
    n++;
  }
  return n;
}

/**
 * @param {CanvasRenderer} r
 * @param {number} cellIndex
 */
export function stampSettledTile(r, cellIndex) {
  if (!r.settledCtx) return;
  const level = r.engine.currentLevel();
  const { W } = level;
  const { cellSize, gap } = r.board;
  const dpr = r.vp.dpr * r.scale;
  const x = (cellIndex % W) * (cellSize + gap);
  const y = Math.floor(cellIndex / W) * (cellSize + gap);
  r.settledCtx.save();
  r.settledCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawCellTile(r, r.settledCtx, level, cellIndex, x, y, cellSize, 0);
  drawSettledBridges(r, r.settledCtx, level, cellIndex, true);
  r.settledCtx.restore();
}

/**
 * Pre-bake seamless fused 1x1 pixel painting with storybook dark-brown contour and soft drop shadow.
 * @param {CanvasRenderer} r
 * @param {CompiledLevel} level
 * @returns {number} logical padding around seamless grid box
 */
export function ensureFusedCache(r, level) {
  const pad = 12;
  const { cellSize, gap } = r.board;
  const step = cellSize + gap;
  const dpr = r.vp.dpr * r.scale;
  const key = `${level.def.levelId}_${level.W}x${level.H}_${cellSize}_${gap}_${dpr.toFixed(3)}`;
  if (r.fusedCache && r.fusedCacheKey === key) return pad;
  r.fusedCacheKey = key;

  const totalW = level.W * step + pad * 2;
  const totalH = level.H * step + pad * 2;
  r.fusedCache = r.platform.createOffscreenCanvas(
    Math.max(1, Math.ceil(totalW * dpr)),
    Math.max(1, Math.ceil(totalH * dpr))
  );
  const fctx = r.fusedCache.getContext('2d');
  if (!fctx) return pad;

  fctx.save();
  fctx.scale(dpr, dpr);
  fctx.clearRect(0, 0, totalW, totalH);

  fctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in fctx) {
    try {
      fctx.imageSmoothingQuality = 'high';
    } catch {
      // ignore read-only property
    }
  }

  /** @type {number[]} */
  const px = [];
  /** @type {number[]} */
  const py = [];
  for (let i = 0; i <= level.W; i++) px[i] = Math.round(pad + i * step);
  for (let j = 0; j <= level.H; j++) py[j] = Math.round(pad + j * step);

  const outPx = Math.max(1.5, Math.min(4, Math.round(step * 0.16)));
  const { W, H, colors } = level;
  /** @type {number[]} */
  const perim = [];
  for (let gy = 0; gy < H; gy++) {
    for (let gx = 0; gx < W; gx++) {
      const idx = gy * W + gx;
      if (!colors[idx]) continue;
      if (gx === 0 || gx === W - 1 || gy === 0 || gy === H - 1 || !colors[idx - 1] || !colors[idx + 1] || !colors[idx - W] || !colors[idx + W]) {
        perim.push(gx, gy);
      }
    }
  }

  fctx.fillStyle = UI_COLORS.pixel.contourShadow;
  for (let k = 0; k < perim.length; k += 2) {
    const gx = perim[k], gy = perim[k + 1];
    roundRectPath(fctx, px[gx] - outPx + 1, py[gy] - outPx + 4, (px[gx + 1] - px[gx]) + outPx * 2, (py[gy + 1] - py[gy]) + outPx * 2, outPx + 1);
    fctx.fill();
  }

  fctx.fillStyle = UI_COLORS.pixel.contourDark;
  for (let k = 0; k < perim.length; k += 2) {
    const gx = perim[k], gy = perim[k + 1];
    roundRectPath(fctx, px[gx] - outPx, py[gy] - outPx, (px[gx + 1] - px[gx]) + outPx * 2, (py[gy + 1] - py[gy]) + outPx * 2, Math.max(2, outPx));
    fctx.fill();
  }

  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      const ch = level.colors[gy * level.W + gx];
      if (!ch) continue;
      const rightFilled = gx + 1 < level.W && Boolean(level.colors[gy * level.W + (gx + 1)]);
      const botFilled = gy + 1 < level.H && Boolean(level.colors[(gy + 1) * level.W + gx]);
      fctx.fillStyle = ART_PALETTE[ch] || UI_COLORS.pixel.fallbackOrange;
      fctx.fillRect(
        px[gx],
        py[gy],
        (px[gx + 1] - px[gx]) + (rightFilled ? 0.65 : 0),
        (py[gy + 1] - py[gy]) + (botFilled ? 0.65 : 0)
      );
    }
  }

  // P3 recognizability: darkened storybook seams between clearly contrasting neighbor pixels
  // (lens vs body, face vs wool...) so the enlarged finished painting reads as parts, not flat blocks.
  drawArtSeams(fctx, level.colors, level.W, level.H, px, py, Math.max(1, Math.min(2.2, step * 0.085)));

  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      if (!level.colors[gy * level.W + gx]) continue;
      const w = px[gx + 1] - px[gx];
      const h = py[gy + 1] - py[gy];
      const topEmpty = gy === 0 || !level.colors[(gy - 1) * level.W + gx];
      const botEmpty = gy === level.H - 1 || !level.colors[(gy + 1) * level.W + gx];
      if (topEmpty) {
        fctx.fillStyle = UI_COLORS.pixel.fusedTopHighlight;
        fctx.fillRect(px[gx], py[gy], w, Math.max(1.5, Math.min(2.5, h * 0.16)));
      }
      if (botEmpty) {
        fctx.fillStyle = UI_COLORS.pixel.fusedBotShadow;
        const bh = Math.max(1.5, Math.min(2.5, h * 0.16));
        fctx.fillRect(px[gx], py[gy + 1] - bh, w, bh);
      }
    }
  }

  fctx.restore();
  return pad;
}

/**
 * Soft gallery felt mat that gently melts away empty recessed grid slots on victory.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} alpha
 */
export function drawTableWinBackdrop(r, ctx, skin, alpha) {
  if (alpha <= 0.01) return;
  const { frameX, frameY, frameW, frameH } = r.board;
  const inset = 11;
  const ix = frameX + inset;
  const iy = frameY + inset;
  const iw = frameW - inset * 2;
  const ih = frameH - inset * 2;

  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha) * 0.96;
  const grad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
  if (skin.id === 'warm_wood') {
    grad.addColorStop(0, UI_COLORS.winBackdrop.warmWoodTop);
    grad.addColorStop(0.55, UI_COLORS.winBackdrop.warmWoodMid);
    grad.addColorStop(1, UI_COLORS.winBackdrop.warmWoodBot);
  } else {
    grad.addColorStop(0, skin.feltBg);
    grad.addColorStop(1, skin.feltBgBot || skin.feltBg);
  }
  ctx.fillStyle = grad;
  roundRectPath(ctx, ix, iy, iw, ih, 10);
  ctx.fill();

  ctx.strokeStyle = skin.id === 'starlight_whale'
    ? UI_COLORS.winBackdrop.borderStarlight
    : (skin.id === 'sakura_cat' ? UI_COLORS.winBackdrop.borderSakura : UI_COLORS.winBackdrop.borderDefault);
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, ix + 6, iy + 22, iw - 12, ih - 28, 8);
  ctx.stroke();
  ctx.restore();

  drawSkinAwning(r, ctx, skin, frameX, frameY, frameW);
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {number} nowMs
 */
export function drawStandingDominoes(r, ctx, snap, nowMs) {
  const { W, H, present, types } = snap.level;
  const { gridX, gridY, cellSize, gap } = r.board;
  const step = cellSize + gap;

  /** @type {Map<number, number>} */
  const undoScale = new Map();
  r.undoAnims = r.undoAnims.filter(u => {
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

  const introElapsed = r.boardIntroStartMs >= 0 ? (nowMs - r.boardIntroStartMs) : -1;
  const introActive = introElapsed >= 0 && introElapsed < 340 && snap.used === 0 && !snap.busy && !r.dragVisual;
  if (r.boardIntroStartMs >= 0 && (!introActive || snap.used > 0 || snap.busy || r.dragVisual)) {
    r.boardIntroStartMs = -9999;
  }
  const maxDiag = Math.max(1, (W - 1) + (H - 1));

  for (let i = 0; i < W * H; i++) {
    if (!present[i] || r.visualDown[i] === 1) continue;
    const tp = types[i];
    // Once victory wave/fusion takes over, melt Bridge tiles seamlessly into the revealed artwork
    if (tp === '=' && snap.ended === 'won' && (r.winWaveStartMs > 0 || r.winFusionComplete)) {
      continue;
    }
    const gx = i % W;
    const gy = Math.floor(i / W);
    const x = gridX + gx * step;
    const y = gridY + gy * step;

    let sx = 1;
    let sy = 1;
    let ox = 0;
    let oy = 0;
    let alpha = 1;
    if (introActive) {
      const delay = ((gx + gy) / maxDiag) * 145;
      const local = introElapsed - delay;
      if (local <= 0) {
        sx = 0.55;
        sy = 0.55;
        oy += 4;
        alpha = 0.25;
      } else if (local < 170) {
        const t = local / 170;
        const u = t - 1;
        const back = 1 + 2.3 * u * u * u + 1.3 * u * u;
        const sc = 0.55 + 0.45 * back;
        sx = sc;
        sy = sc;
        oy += (1 - t) * 3.5;
        alpha = Math.min(1, 0.25 + t * 0.95);
      }
    }

    if (undoScale.has(i)) {
      const sc = undoScale.get(i) || 1;
      sx = sc;
      sy = sc;
    }
    if (r.dragVisual && r.dragVisual.cellIndex === i) {
      sx *= 0.94;
      sy *= 0.94;
      oy += 2;
    }
    if (r.wiggleAnim && r.wiggleAnim.cellIndex === i) {
      const el = nowMs - r.wiggleAnim.startMs;
      if (el < 300) {
        ox += Math.sin((el / 300) * Math.PI * 4) * 3;
      } else {
        r.wiggleAnim = null;
      }
    }

    const cue = !snap.activeHint && !r.dragVisual && (r.practiceCell === i || nowMs < r.undoGuideUntilMs);
    if (cue || (snap.activeHint && snap.activeHint.y * W + snap.activeHint.x === i)) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
      ctx.save();
      ctx.strokeStyle = rgba(UI_RGB.hintPulseGold, 0.6 + pulse * 0.4);
      ctx.lineWidth = 3;
      roundRectPath(ctx, x - 1, y - 1, cellSize + 2, cellSize + 2, 8);
      ctx.stroke();
      ctx.restore();
    }

    const drawTp = (tp === '2' && r.visualDown[i] === 2) ? '2c' : tp;
    r.dominoCache.draw(ctx, drawTp, x, y, sx, sy, ox, oy, alpha);

    // Bright sunlit shimmer ring when a domino wave crosses a Bridge ('=')
    if (tp === '=' && r.bridgeFlashes.has(i)) {
      const startMs = r.bridgeFlashes.get(i) || 0;
      const flashEl = nowMs - startMs;
      if (flashEl >= 0 && flashEl < 300) {
        const p = 1 - flashEl / 300;
        ctx.save();
        ctx.strokeStyle = rgba(UI_RGB.bridgeFlashGold, 0.85 * p);
        ctx.lineWidth = 2.4;
        roundRectPath(ctx, x - 1.5, y - 1.5, cellSize + 3, cellSize + 3, Math.max(4, cellSize * 0.22));
        ctx.stroke();
        ctx.restore();
      } else if (flashEl >= 300) {
        r.bridgeFlashes.delete(i);
      }
    }
  }
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} nowMs
 */
export function drawFallingAnims(r, ctx, nowMs) {
  if (!r.fallAnims.length) return;
  const level = r.engine.currentLevel();
  const { W } = level;
  const { gridX, gridY, cellSize, gap } = r.board;
  const step = cellSize + gap;

  r.fallAnims = r.fallAnims.filter(a => {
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
    drawCellTile(r, ctx, level, a.cellIndex, -cellSize / 2, -cellSize / 2, cellSize, 0);
    ctx.restore();

    if (el < FALL_DOMINO_MS) {
      const dt = el / FALL_DOMINO_MS;
      const domSx = dx ? Math.max(0.15, 1 - dt * 0.78) : 1;
      const domSy = dy ? Math.max(0.15, 1 - dt * 0.78) : 1;
      r.dominoCache.draw(
        ctx,
        a.tp === '2' ? '2c' : a.tp,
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
      stampSettledTile(r, a.cellIndex);
      return false;
    }
    return true;
  });
}

/** Final on-board scale cap of the framed painting (smaller pixel art reads as a picture, not blocks). */
export const WIN_FRAME_MAX_SCALE = 0.8;
/** Max logical size of one art pixel inside the settled frame. */
export const WIN_FRAME_MAX_PIXEL = 22;

/**
 * Layout of the framed victory masterpiece (centered on the grid, always inside the board frame).
 * @param {CanvasRenderer} r
 * @param {CompiledLevel} level
 * @returns {{ scale: number; cx: number; cy: number; artW: number; artH: number; matPad: number; border: number }}
 */
export function getWinFrameLayout(r, level) {
  const { gridX, gridY, cellSize, gap, frameW, frameH } = r.board;
  const step = cellSize + gap;
  const artW = level.W * step;
  const artH = level.H * step;
  const matPad = 9;
  const border = 8;
  const deco = (matPad + border) * 2;
  const availW = frameW - 34;
  const cy = gridY - gap * 0.5 + artH * 0.5 + 4;
  const availH = Math.min(frameH - 48, (victoryPanelTop(r) - cy - 9.5) * 2);
  const fitScale = Math.min(WIN_FRAME_MAX_SCALE, (availW - deco) / artW, (availH - deco) / artH);
  // Big early-level cells (e.g. 10x11 @ 33px) also settle to a compact picture: cap ~22px per art pixel.
  const pixelCap = Math.max(0.55, WIN_FRAME_MAX_PIXEL / step);
  const scale = Math.max(0.42, Math.min(fitScale, pixelCap));
  return {
    scale,
    cx: gridX - gap * 0.5 + artW * 0.5,
    cy,
    artW, artH,
    matPad, border
  };
}

/**
 * Champagne-gold picture moulding + skin-tinted paper mat (linear gradients & paths only).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} border
 * @param {string} matColor
 * @param {number} alpha
 */
export function drawGoldPictureFrame(ctx, x, y, w, h, border, matColor, alpha) {
  if (alpha <= 0.01 || w <= border * 2 || h <= border * 2) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);

  const gf = UI_COLORS.goldFrame;
  ctx.fillStyle = gf.shadow;
  roundRectPath(ctx, x + 2, y + 5, w, h, 6);
  ctx.fill();

  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, gf.stop0);
  g.addColorStop(0.35, gf.stop1);
  g.addColorStop(0.7, gf.stop2);
  g.addColorStop(1, gf.stop3);
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.strokeStyle = gf.outerStroke;
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, 6);
  ctx.stroke();
  ctx.strokeStyle = gf.innerHighlight;
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 2.4, y + 2.4, w - 4.8, h - 4.8, 4.5);
  ctx.stroke();

  // Inner dark lip + paper mat
  ctx.fillStyle = gf.lip;
  roundRectPath(ctx, x + border - 1.6, y + border - 1.6, w - border * 2 + 3.2, h - border * 2 + 3.2, 3);
  ctx.fill();
  ctx.fillStyle = matColor;
  ctx.fillRect(x + border, y + border, w - border * 2, h - border * 2);
  ctx.fillStyle = gf.innerShadow;
  ctx.fillRect(x + border, y + border, w - border * 2, 2);
  ctx.fillRect(x + border, y + border, 2, h - border * 2);

  // Tiny bright corner studs on the moulding
  ctx.fillStyle = gf.stud;
  const s = Math.max(1.6, border * 0.28);
  const off = border * 0.5;
  for (const [sx, sy] of [[x + off, y + off], [x + w - off, y + off], [x + off, y + h - off], [x + w - off, y + h - off]]) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx, sy + s);
    ctx.lineTo(sx - s, sy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw the fused finished painting shrinking (settle 0 -> 1) from full-board size into a framed,
 * matted gallery picture. `imageAlpha` fades the fused bitmap in during the golden wave.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {CompiledLevel} level
 * @param {SkinDef} skin
 * @param {number} settle
 * @param {number} imageAlpha
 */
export function drawFramedMasterpiece(r, ctx, level, skin, settle, imageAlpha) {
  const pad = ensureFusedCache(r, level);
  const L = getWinFrameLayout(r, level);
  const t = Math.max(0, Math.min(1, settle));
  const sc = 1 - (1 - L.scale) * t;
  const cy = L.cy + 1.5 * t;

  if (t > 0.01) {
    const deco = (L.matPad + L.border) * t;
    const fx = L.cx - (L.artW * sc) * 0.5 - deco;
    const fy = cy - (L.artH * sc) * 0.5 - deco;
    drawGoldPictureFrame(
      ctx,
      fx,
      fy,
      L.artW * sc + deco * 2,
      L.artH * sc + deco * 2,
      L.border * t,
      WIN_MAT_COLORS[skin.id] || WIN_MAT_COLORS.warm_wood,
      t
    );
  }

  if (imageAlpha > 0.01 && r.fusedCache) {
    const pxScale = r.vp.dpr * r.scale;
    const fw = L.artW + pad * 2;
    const fh = L.artH + pad * 2;
    const drawFw = r.fusedCache.width > 0 && pxScale > 0 ? r.fusedCache.width / pxScale : fw;
    const drawFh = r.fusedCache.height > 0 && pxScale > 0 ? r.fusedCache.height / pxScale : fh;
    if (drawFw * sc > 0 && drawFh * sc > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, imageAlpha);
      ctx.drawImage(
        /** @type {CanvasImageSource} */ (/** @type {unknown} */ (r.fusedCache)),
        L.cx - (fw * sc) * 0.5,
        cy - (fh * sc) * 0.5,
        drawFw * sc,
        drawFh * sc
      );
      ctx.restore();
    }
  }
}

/**
 * Victory animation: diagonal golden wave melting gaps into seamless 2x2 masterpiece + gallery mat + gloss sweep.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {number} nowMs
 * @param {SkinDef} skin
 */
export function drawWinRippleTiles(r, ctx, snap, nowMs, skin) {
  const level = snap.level;
  const { W, H, present, types, colors } = level;
  const { gridX, gridY, cellSize, gap, frameX, frameY, frameW, frameH } = r.board;
  const step = cellSize + gap;
  const el = nowMs - r.winWaveStartMs;

  const maxDiag = Math.max(1, (W - 1) + (H - 1));
  const waveStepMs = Math.min(30, Math.round(480 / maxDiag));
  const cellFusionMs = 320;
  const cellsDoneMs = maxDiag * waveStepMs + cellFusionMs;
  const totalMs = cellsDoneMs + 620;

  const bgT = Math.max(0, Math.min(1, el / 520));
  const bgEase = 1 - Math.pow(1 - bgT, 3);
  drawTableWinBackdrop(r, ctx, skin, bgEase);

  ensureFusedCache(r, level);
  const settleT = Math.max(0, Math.min(1, (el - (cellsDoneMs + 60)) / 460));
  const settleEase = 1 - Math.pow(1 - settleT, 3);
  const outlineAlpha = Math.max(0, Math.min(1, (el - cellsDoneMs * 0.48) / 320));
  drawFramedMasterpiece(r, ctx, level, skin, settleEase, outlineAlpha);

  const cellFadeOut = Math.max(0, Math.min(1, 1 - (el - (cellsDoneMs - 80)) / 180));
  if (cellFadeOut > 0.01) {
    ctx.save();
    ctx.globalAlpha = cellFadeOut;
    for (let i = 0; i < W * H; i++) {
      if (!present[i] || (types[i] !== '=' && r.visualDown[i] !== 1)) continue;
      const gx = i % W;
      const gy = Math.floor(i / W);
      const delay = (gx + gy) * waveStepMs;
      const local = el - delay;
      const cellT = Math.max(0, Math.min(1, local / cellFusionMs));
      const fusionT = 1 - Math.pow(1 - cellT, 3);
      const x = gridX + gx * step;
      const y = gridY + gy * step;
      const hasFlash = local > 0 && local < cellFusionMs;

      if (fusionT >= 0.98 && !hasFlash) {
        const code = colors[i];
        if (code) {
          const expand = gap * fusionT;
          ctx.fillStyle = ART_PALETTE[code] || UI_COLORS.pixel.fallbackOrange;
          ctx.fillRect(x - expand * 0.5, y - expand * 0.5, cellSize + expand + 0.45, cellSize + expand + 0.45);
        }
        continue;
      }

      const pop = hasFlash ? 1 + Math.sin(cellT * Math.PI) * 0.09 : 1;
      ctx.save();
      ctx.translate(x + cellSize / 2, y + cellSize / 2);
      ctx.scale(pop, pop);
      drawCellTile(r, ctx, level, i, -cellSize / 2, -cellSize / 2, cellSize, fusionT);

      if (hasFlash) {
        const flash = Math.sin(cellT * Math.PI) * 0.42;
        if (flash > 0.02) {
          const expand = gap * fusionT;
          const bw = cellSize + expand;
          const bh = cellSize + expand;
          ctx.fillStyle = rgba(UI_RGB.winFlashCream, flash * 0.65);
          ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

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
    sheen.addColorStop(0, UI_COLORS.winBackdrop.glossEdge);
    sheen.addColorStop(0.5, UI_COLORS.winBackdrop.glossPeak);
    sheen.addColorStop(1, UI_COLORS.winBackdrop.glossEdge);
    ctx.fillStyle = sheen;
    ctx.fillRect(-bandW, -frameH, bandW * 2, frameH * 3);
    ctx.restore();
  }

  if (el >= totalMs) {
    r.winWaveStartMs = 0;
    r.winFusionComplete = true;
  }
}

/**
 * Pressed-domino highlight ring + subtle 2-tile initial direction beam + bold thumb-offset push arrow.
 * Ensures direct swipe on 14x14-16x16 phone grids is crystal-clear without needing secondary confirmation.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 */
export function drawSwipePreview(r, ctx, snap) {
  if (!r.dragVisual) return;
  const { W, types } = snap.level;
  const { gridX, gridY, cellSize, gap, frameX, frameY, frameW, frameH } = r.board;
  const step = cellSize + gap;
  const i = r.dragVisual.cellIndex;
  const tp = types[i];
  if (tp === '=') return;

  const gx = i % W;
  const gy = Math.floor(i / W);
  const bx = gridX + gx * step;
  const by = gridY + gy * step;
  const cx = bx + cellSize / 2;
  const cy = by + cellSize / 2;

  const isTurnTile = tp === '^' || tp === '>' || tp === 'v' || tp === '<';
  /** @type {Dir | null} */
  const previewDir = r.dragVisual.dir || (isTurnTile ? /** @type {Dir} */ (tp) : null);

  ctx.save();
  // Crisp highlight around pressed domino so player immediately verifies contact tile
  ctx.strokeStyle = isTurnTile ? UI_COLORS.guide.swipeTurnStroke : UI_COLORS.guide.swipeNormalStroke;
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, bx - 1.5, by - 1.5, cellSize + 3, cellSize + 3, Math.max(4, cellSize * 0.22));
  ctx.stroke();

  if (!previewDir) {
    ctx.restore();
    return;
  }

  const [dy, dx] = DV[previewDir];
  // Follow real turns, splits, cracks and bridge crossings, with softer distant tiles.
  const beamRad = Math.max(3, cellSize * 0.18);
  const near = isTurnTile ? UI_COLORS.guide.swipeTurnBeamNear : UI_COLORS.guide.swipeNormalBeamNear;
  const far = isTurnTile ? UI_COLORS.guide.swipeTurnBeamFar : UI_COLORS.guide.swipeNormalBeamFar;
  ctx.save();
  const route = previewSteps(snap.level, snap.fallen, i, previewDir);
  for (const e of route.steps) {
    const forward = e.layer === 1 && e.x === gx + dx && e.y === gy + dy;
    ctx.fillStyle = forward ? near : far;
    ctx.globalAlpha = e.layer <= 2 ? 1 : e.layer === 3 ? 0.72 : 0.48;
    roundRectPath(ctx, gridX + e.x * step, gridY + e.y * step, cellSize, cellSize, beamRad);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = UI_COLORS.guide.swipeNormalStroke;
  ctx.lineWidth = 2.5;
  const arm = cellSize * 0.18;
  for (const stop of route.stops) {
    const x = gridX + (stop % W) * step + cellSize / 2;
    const y = gridY + Math.floor(stop / W) * step + cellSize / 2;
    ctx.beginPath();
    ctx.moveTo(x - arm, y - arm); ctx.lineTo(x + arm, y + arm);
    ctx.moveTo(x - arm, y + arm); ctx.lineTo(x + arm, y - arm);
    ctx.stroke();
  }
  ctx.restore();

  // Bold arrow cleanly offset outside fingertip (clamped inside frame edges on dense 16x16 boards)
  const rad = DIR_RAD[previewDir];
  const offset = Math.max(16, cellSize * 0.85);
  const rawAx = cx + dx * offset;
  const rawAy = cy + dy * offset;
  const ax = frameW > 24 ? Math.max(frameX + 12, Math.min(frameX + frameW - 12, rawAx)) : rawAx;
  const ay = frameH > 26 ? Math.max(frameY + 14, Math.min(frameY + frameH - 12, rawAy)) : rawAy;
  ctx.translate(ax, ay);
  ctx.rotate(rad);
  ctx.fillStyle = isTurnTile ? UI_COLORS.guide.swipeTurnArrow : UI_COLORS.guide.swipeNormalArrow;
  ctx.strokeStyle = isTurnTile ? UI_COLORS.guide.swipeTurnOutline : UI_COLORS.guide.swipeNormalOutline;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -5.5);
  ctx.lineTo(1, -5.5);
  ctx.lineTo(1, -11);
  ctx.lineTo(13, 0);
  ctx.lineTo(1, 11);
  ctx.lineTo(1, 5.5);
  ctx.lineTo(-7, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {number} nowMs
 */
export function drawGuideHand(r, ctx, snap, nowMs) {
  /** @type {{ y: number; x: number; dir: Dir } | null} */
  let target = snap.activeHint;
  if (!target && snap.showFtueHand && snap.ended === 'playing' && !snap.busy) {
    const first = snap.level.def.sol[0];
    if (first) target = { y: first[0], x: first[1], dir: first[2] };
  }
  if (!target) return;

  const tp = snap.level.types[target.y * snap.level.W + target.x];
  /** @type {Dir} */
  const guideDir = (tp === '^' || tp === '>' || tp === 'v' || tp === '<') ? tp : target.dir;

  const { gridX, gridY, cellSize, gap } = r.board;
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
  ctx.strokeStyle = UI_COLORS.guide.handLine;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + dx * dist * moveT, cy + dy * dist * moveT);
  ctx.stroke();

  const hx = cx + dx * dist * moveT;
  const hy = cy + dy * dist * moveT;
  ctx.fillStyle = UI_COLORS.guide.handFill;
  ctx.strokeStyle = UI_COLORS.guide.handStroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(hx, hy, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = UI_COLORS.guide.handStroke;
  ctx.font = fontSpec(11, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('滑', hx, hy + 0.5);
  ctx.restore();
}
