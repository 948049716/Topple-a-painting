// @ts-check
import {
  ART_PALETTE,
  DIR_RAD,
  DV,
  FALL_DOMINO_MS,
  FALL_TILE_MS
} from '../core/constants.js';
import { drawSkinAwning } from './board-decor.js';
import { roundRectPath } from './domino-cache.js';
import { fontSpec } from './ui-atlas.js';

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
  const col = ART_PALETTE[code] || '#f59d45';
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
    ctx.fillStyle = `rgba(38, 16, 12, ${(0.16 * rimAlpha).toFixed(3)})`;
    roundRectPath(ctx, bx + pad, by + pad + h - sh, w, sh, rad * 0.5);
    ctx.fill();
    // Crisp glossy top highlight gleam (the Level 1 signature!)
    const hi = Math.max(1.6, h * 0.15);
    const hiInset = Math.max(1.2, w * 0.09);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.34 * rimAlpha).toFixed(3)})`;
    roundRectPath(ctx, bx + pad + hiInset, by + pad + Math.max(0.8, h * 0.06), Math.max(1, w - hiInset * 2), hi, rad * 0.4);
    ctx.fill();
  }

  if (rimAlpha > 0.06) {
    ctx.strokeStyle = `rgba(58, 30, 14, ${(0.48 * rimAlpha).toFixed(3)})`;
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
  r.settledCtx.restore();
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

  fctx.fillStyle = 'rgba(34, 20, 10, 0.24)';
  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      if (!level.colors[gy * level.W + gx]) continue;
      roundRectPath(
        fctx,
        px[gx] - outPx + 1,
        py[gy] - outPx + 4,
        (px[gx + 1] - px[gx]) + outPx * 2,
        (py[gy + 1] - py[gy]) + outPx * 2,
        outPx + 1
      );
      fctx.fill();
    }
  }

  fctx.fillStyle = '#3b2216';
  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      if (!level.colors[gy * level.W + gx]) continue;
      roundRectPath(
        fctx,
        px[gx] - outPx,
        py[gy] - outPx,
        (px[gx + 1] - px[gx]) + outPx * 2,
        (py[gy + 1] - py[gy]) + outPx * 2,
        Math.max(2, outPx)
      );
      fctx.fill();
    }
  }

  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      const ch = level.colors[gy * level.W + gx];
      if (!ch) continue;
      const rightFilled = gx + 1 < level.W && Boolean(level.colors[gy * level.W + (gx + 1)]);
      const botFilled = gy + 1 < level.H && Boolean(level.colors[(gy + 1) * level.W + gx]);
      fctx.fillStyle = ART_PALETTE[ch] || '#f59d45';
      fctx.fillRect(
        px[gx],
        py[gy],
        (px[gx + 1] - px[gx]) + (rightFilled ? 0.65 : 0),
        (py[gy + 1] - py[gy]) + (botFilled ? 0.65 : 0)
      );
    }
  }

  for (let gy = 0; gy < level.H; gy++) {
    for (let gx = 0; gx < level.W; gx++) {
      if (!level.colors[gy * level.W + gx]) continue;
      const w = px[gx + 1] - px[gx];
      const h = py[gy + 1] - py[gy];
      const topEmpty = gy === 0 || !level.colors[(gy - 1) * level.W + gx];
      const botEmpty = gy === level.H - 1 || !level.colors[(gy + 1) * level.W + gx];
      if (topEmpty) {
        fctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        fctx.fillRect(px[gx], py[gy], w, Math.max(1.5, Math.min(2.5, h * 0.16)));
      }
      if (botEmpty) {
        fctx.fillStyle = 'rgba(38, 12, 16, 0.16)';
        const bh = Math.max(1.5, Math.min(2.5, h * 0.16));
        fctx.fillRect(px[gx], py[gy + 1] - bh, w, bh);
      }
    }
  }

  fctx.restore();
  return pad;
}

/**
 * Soft gallery felt mat that gently melts away empty recessed grid slots on victory (Scheme B).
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
    grad.addColorStop(0, '#acc491');
    grad.addColorStop(0.55, '#9ab680');
    grad.addColorStop(1, '#87a36e');
  } else {
    grad.addColorStop(0, skin.feltBg);
    grad.addColorStop(1, skin.feltBgBot || skin.feltBg);
  }
  ctx.fillStyle = grad;
  roundRectPath(ctx, ix, iy, iw, ih, 10);
  ctx.fill();

  ctx.strokeStyle = skin.id === 'starlight_whale'
    ? 'rgba(244, 214, 138, 0.45)'
    : (skin.id === 'sakura_cat' ? 'rgba(255, 236, 240, 0.48)' : 'rgba(255, 246, 214, 0.48)');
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

    if (snap.activeHint && snap.activeHint.y * W + snap.activeHint.x === i) {
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
      ctx.save();
      ctx.strokeStyle = `rgba(255,218,68,${0.6 + pulse * 0.4})`;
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
        ctx.strokeStyle = `rgba(255, 240, 148, ${(0.85 * p).toFixed(3)})`;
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

  if (r.isHdMode(level)) {
    const maxDiag = Math.max(1, (W - 1) + (H - 1));
    const waveStepMs = Math.min(30, Math.round(480 / maxDiag));
    const cellFusionMs = 320;
    const cellsDoneMs = maxDiag * waveStepMs + cellFusionMs;
    const totalMs = cellsDoneMs + 480;

    const bgT = Math.max(0, Math.min(1, el / 520));
    const bgEase = 1 - Math.pow(1 - bgT, 3);
    drawTableWinBackdrop(r, ctx, skin, bgEase);

    const pad = ensureFusedCache(r, level);
    const fw = W * step + pad * 2;
    const fh = H * step + pad * 2;
    const settleT = Math.max(0, Math.min(1, (el - (cellsDoneMs - 40)) / 320));
    const settleEase = 1 - Math.pow(1 - settleT, 3);
    const sc = 1 - 0.06 * settleEase;
    const cx = gridX - gap * 0.5 + (W * step) * 0.5;
    const cy = gridY - gap * 0.5 + (H * step) * 0.5 + 5 * settleEase;
    const outlineAlpha = Math.max(0, Math.min(1, (el - cellsDoneMs * 0.48) / 320));
    if (outlineAlpha > 0.01 && r.fusedCache) {
      ctx.save();
      ctx.globalAlpha = outlineAlpha;
      ctx.drawImage(
        /** @type {CanvasImageSource} */ (/** @type {unknown} */ (r.fusedCache)),
        cx - (fw * sc) * 0.5,
        cy - (fh * sc) * 0.5,
        fw * sc,
        fh * sc
      );
      ctx.restore();
    }

    const cellFadeOut = Math.max(0, Math.min(1, 1 - (el - (cellsDoneMs - 80)) / 180));
    if (cellFadeOut > 0.01) {
      for (let i = 0; i < W * H; i++) {
        if (!present[i] || (types[i] !== '=' && r.visualDown[i] !== 1)) continue;
        const gx = i % W;
        const gy = Math.floor(i / W);
        const delay = (gx + gy) * waveStepMs;
        const local = el - delay;
        const cellT = Math.max(0, Math.min(1, local / cellFusionMs));
        const fusionT = 1 - Math.pow(1 - cellT, 3);
        const pop = (local > 0 && local < cellFusionMs)
          ? 1 + Math.sin(cellT * Math.PI) * 0.09
          : 1;
        const x = gridX + gx * step;
        const y = gridY + gy * step;

        ctx.save();
        ctx.globalAlpha = cellFadeOut;
        ctx.translate(x + cellSize / 2, y + cellSize / 2);
        ctx.scale(pop, pop);
        drawCellTile(r, ctx, level, i, -cellSize / 2, -cellSize / 2, cellSize, fusionT);

        if (local > 0 && local < cellFusionMs) {
          const flash = Math.sin(cellT * Math.PI) * 0.42;
          if (flash > 0.02) {
            const expand = gap * fusionT;
            const bw = cellSize + expand;
            const bh = cellSize + expand;
            ctx.fillStyle = `rgba(255, 250, 214, ${(flash * 0.65).toFixed(3)})`;
            ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
          }
        }
        ctx.restore();
      }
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
      sheen.addColorStop(0, 'rgba(255, 252, 230, 0)');
      sheen.addColorStop(0.5, 'rgba(255, 252, 230, 0.36)');
      sheen.addColorStop(1, 'rgba(255, 252, 230, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-bandW, -frameH, bandW * 2, frameH * 3);
      ctx.restore();
    }

    if (el >= totalMs) {
      r.winWaveStartMs = 0;
      r.winFusionComplete = true;
    }
    return;
  }

  let anyActive = false;
  for (let i = 0; i < W * H; i++) {
    if (!present[i] || (types[i] !== '=' && r.visualDown[i] !== 1)) continue;
    const gx = i % W;
    const gy = Math.floor(i / W);
    const delay = (gx + gy) * 32;
    const local = el - delay;
    let sc = 1;
    if (local > 0 && local < 420) {
      sc = 1 + Math.sin((local / 420) * Math.PI) * 0.14;
      anyActive = true;
    } else if (local <= 0) {
      anyActive = true;
    }
    const x = gridX + gx * step;
    const y = gridY + gy * step;
    ctx.save();
    ctx.translate(x + cellSize / 2, y + cellSize / 2);
    ctx.scale(sc, sc);
    drawPixelTile(r, ctx, -cellSize / 2, -cellSize / 2, cellSize, colors[i]);
    ctx.restore();
  }
  if (!anyActive && el > 600) {
    r.winWaveStartMs = 0;
    rebuildSettledCache(r);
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
  const { W, H, present, types } = snap.level;
  const { gridX, gridY, cellSize, gap } = r.board;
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
  ctx.strokeStyle = isTurnTile ? '#3fa9ff' : '#ff6b22';
  ctx.lineWidth = 2.4;
  roundRectPath(ctx, bx - 1.5, by - 1.5, cellSize + 3, cellSize + 3, Math.max(4, cellSize * 0.22));
  ctx.stroke();

  if (!previewDir) {
    ctx.restore();
    return;
  }

  const [dy, dx] = DV[previewDir];
  // Subtle 2-tile initial direction preview beam (turn tiles show immediately on press!)
  for (let s = 1; s <= 2; s++) {
    const nx = gx + dx * s;
    const ny = gy + dy * s;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) break;
    const ni = ny * W + nx;
    if (!present[ni] || snap.fallen[ni] === 1) break;
    ctx.fillStyle = isTurnTile
      ? (s === 1 ? 'rgba(92, 192, 255, 0.42)' : 'rgba(92, 192, 255, 0.22)')
      : (s === 1 ? 'rgba(255, 217, 66, 0.44)' : 'rgba(255, 217, 66, 0.22)');
    roundRectPath(ctx, gridX + nx * step, gridY + ny * step, cellSize, cellSize, Math.max(3, cellSize * 0.18));
    ctx.fill();
  }

  // Bold arrow cleanly offset outside fingertip
  const rad = DIR_RAD[previewDir];
  const offset = Math.max(16, cellSize * 0.85);
  ctx.translate(cx + dx * offset, cy + dy * offset);
  ctx.rotate(rad);
  ctx.fillStyle = isTurnTile ? 'rgba(116, 208, 255, 0.98)' : 'rgba(255, 198, 42, 0.98)';
  ctx.strokeStyle = isTurnTile ? '#143c6b' : '#4a240a';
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
  ctx.strokeStyle = '#ffe052';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + dx * dist * moveT, cy + dy * dist * moveT);
  ctx.stroke();

  const hx = cx + dx * dist * moveT;
  const hy = cy + dy * dist * moveT;
  ctx.fillStyle = '#ffd645';
  ctx.strokeStyle = '#4a2610';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(hx, hy, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#4a2610';
  ctx.font = fontSpec(11, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('滑', hx, hy + 0.5);
  ctx.restore();
}
