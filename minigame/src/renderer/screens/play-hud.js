// @ts-check
import { FeatureFlags } from '../../core/constants.js';
import { roundRectPath } from '../domino-cache.js';
import { drawOutlinedText, fontSpec } from '../ui-atlas.js';
import {
  drawHangingWoodSign,
  drawMiniDominoIcon,
  drawRichText,
  drawWoodBtn,
  drawWoodCircleBtn
} from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').EngineSnapshot} EngineSnapshot */
/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Gameplay Top HUD matching 04_gameplay_active.png (Back circle + hanging level sign + wood icon buttons + push tokens).
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} _skin
 */
export function drawTopHud(r, ctx, snap, _skin) {
  const safeTop = Math.max(8, Math.round(r.vp.safeTop / r.scale));
  const capsuleMidY = r.vp.capsuleRect
    ? Math.round(((r.vp.capsuleRect.top + r.vp.capsuleRect.bottom) * 0.5) / r.scale)
    : safeTop + 21;
  const capsuleBot = r.vp.capsuleRect
    ? Math.ceil(r.vp.capsuleRect.bottom / r.scale)
    : safeTop + 36;

  // Reserve right half of Row 1 for WeChat capsule [•••|⊙] AND its floating "[🎮 更多游戏]" pill!
  const row1SafeRight = r.vp.capsuleRect
    ? Math.min(204, Math.max(176, Math.floor((r.vp.capsuleRect.left - r.offsetX) / r.scale) - 86))
    : 212;

  // Row 1 (LEFT ONLY): Back button + auto-sized hanging level sign (never collides with "更多游戏")
  drawWoodCircleBtn(r, ctx, 25, capsuleMidY, 15, 'btn_circle_back', 'back_select');

  const def = snap.level.def;
  const cleared = Boolean(r.engine.save.data.clearedLevels[def.levelId]);
  const nameShown = (snap.ended === 'won' || cleared) ? def.name : '??';
  const titleStr = `第${def.levelId}关 · ${nameShown}`;
  ctx.save();
  ctx.font = fontSpec(13.5, '900');
  const neededW = Math.ceil(ctx.measureText(titleStr).width) + 28;
  ctx.restore();
  const maxSignW = Math.max(122, row1SafeRight - 46);
  const signW = Math.min(maxSignW, Math.max(120, neededW));
  drawHangingWoodSign(r, ctx, 46, capsuleMidY - 17, signW, 36, titleStr);

  // Row 2 (BELOW WeChat capsule & "更多游戏"): 3 utility buttons on left + push tokens on right
  const row2Cy = Math.max(safeTop + 62, capsuleBot + 20);
  const rad = 14.5;
  const btnStep = 36;
  drawWoodCircleBtn(r, ctx, 26, row2Cy, rad, 'btn_circle_trophy', 'open_leaderboard');
  drawWoodCircleBtn(
    r,
    ctx,
    26 + btnStep,
    row2Cy,
    rad,
    'btn_circle_palette',
    'open_skins',
    undefined,
    r.engine.save.hasSkinRedDot(r.getTodayDateKey())
  );
  drawWoodCircleBtn(
    r,
    ctx,
    26 + btnStep * 2,
    row2Cy,
    rad,
    r.engine.save.data.settings.muted ? 'btn_circle_mute' : 'btn_circle_sound',
    'toggle_mute'
  );

  // Push counter neatly aligned on the right side of Row 2
  const tokY = row2Cy;
  const tokSize = 18;
  const tokGap = 5;
  const totalTokW = snap.limit * tokSize + Math.max(0, snap.limit - 1) * tokGap;
  const startX = r.logicalW - 14 - totalTokW;

  ctx.font = fontSpec(13, '900');
  drawOutlinedText(ctx, '推力', startX - 8, tokY, '#fff6e6', '#2b2042', 3, 'right');

  for (let k = 0; k < snap.limit; k++) {
    const tx = startX + k * (tokSize + tokGap);
    const ty = tokY - tokSize / 2;
    const spent = k < snap.used;
    const sp = spent ? 'token_push_spent' : 'token_push_ready';
    if (!r.atlas.drawSprite(ctx, sp, tx - 1, ty - 1, tokSize + 2, tokSize + 3)) {
      ctx.fillStyle = spent ? '#89a1bf' : '#fcead2';
      roundRectPath(ctx, tx, ty, tokSize, tokSize, 4);
      ctx.fill();
      ctx.strokeStyle = spent ? '#445875' : '#734627';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} nowMs
 */
export function drawComboBanner(r, ctx, nowMs) {
  if (r.comboLabel && nowMs < r.comboHideAtMs) {
    const rem = r.comboHideAtMs - nowMs;
    const alpha = rem < 300 ? rem / 300 : 1;
    const bump = Math.max(0, 1 - (nowMs - r.comboBumpMs) / 140);
    const sc = 1 + bump * 0.28;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(r.logicalW / 2, r.board.frameY + 26);
    ctx.scale(sc, sc);
    ctx.font = fontSpec(24, '900');
    drawOutlinedText(ctx, r.comboLabel, 0, 0, '#fffaf0', '#c45208', 5.5);
    ctx.restore();
  }
}

/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} nowMs
 */
export function drawToast(r, ctx, nowMs) {
  if (r.toastMsg && nowMs < r.toastHideAtMs) {
    const rem = r.toastHideAtMs - nowMs;
    const alpha = rem < 250 ? rem / 250 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = fontSpec(12, 'bold');
    const tw = Math.min(r.logicalW - 28, ctx.measureText(r.toastMsg).width + 28);
    const tx = (r.logicalW - tw) / 2;
    const safeTop = Math.max(8, Math.round(r.vp.safeTop / r.scale));
    const ty = (r.screen === 'play' && r.overlay === 'none')
      ? r.board.frameY + r.board.frameH - 36
      : safeTop + 44;
    ctx.fillStyle = 'rgba(54, 30, 16, 0.94)';
    roundRectPath(ctx, tx, ty, tw, 28, 14);
    ctx.fill();
    ctx.strokeStyle = '#f2b75c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff9f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.toastMsg, r.logicalW / 2, ty + 14.5);
    ctx.restore();
  }
}

/**
 * Gameplay Bottom Zone: adaptive Wooden Progress & Mini-Legend Card + Thumb-Zone 3 Carved Pill Buttons.
 * Automatically adapts cleanly across tall phones (390x780 / 390x844) and compact screens (360x640).
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} skin
 * @param {number} [nowMs=0]
 */
export function drawBottomToolbar(r, ctx, snap, skin, nowMs = 0) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const footerTop = r.logicalH - safeBot - 18;
  const boardBottom = r.board.frameY + r.board.frameH;
  const availBelow = footerTop - boardBottom;

  const padX = 12;
  const gap = 8;
  const bw = (r.logicalW - padX * 2 - gap * 2) / 3;
  const bh = 44;

  const total = Math.max(1, snap.level.total);
  const animFallen = Math.min(total, Math.max(0, r.progressAnimCount));
  const fallenCount = Math.min(total, Math.max(0, Math.round(animFallen)));
  const ratio = animFallen / total;
  const pct = Math.round(ratio * 100);
  const liveRemaining = Math.max(0, snap.level.total - fallenCount);
  const liveBestChain = snap.busy
    ? Math.max(r.preCascadeBestChain, r.comboCount)
    : snap.bestChainInLevel;
  const pulseAge = nowMs - r.progressPulseMs;
  const pulseAmt = (pulseAge >= 0 && pulseAge < 420) ? (1 - pulseAge / 420) : 0;

  let barY = boardBottom + 14;
  let tipY = -1;

  if (availBelow >= 136) {
    // Wooden Progress & Mini-Legend Card + thumb-anchored action buttons
    const isTall = availBelow >= 182;
    const cardH = isTall ? 84 : 76;
    const topGap = isTall
      ? Math.min(20, Math.max(14, Math.round((availBelow - 164) * 0.28)))
      : Math.max(8, Math.round((availBelow - cardH - bh - 12) * 0.45));
    const botMargin = isTall ? 14 : 8;
    const cardX = padX;
    const cardW = r.logicalW - padX * 2;
    const cardY = boardBottom + topGap;
    barY = Math.max(cardY + cardH + 10, footerTop - botMargin - bh);

    // Carved wooden parchment container
    if (!r.atlas.drawNineSlice(ctx, 'frame_modal_wood', cardX, cardY, cardW, cardH, 0.28)) {
      ctx.save();
      ctx.fillStyle = '#8b512c';
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 14);
      ctx.fill();
      ctx.fillStyle = '#faf0dc';
      roundRectPath(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 9);
      ctx.fill();
      ctx.restore();
    }

    const innerX = cardX + 14;
    const innerW = cardW - 28;
    const row1Y = cardY + (isTall ? 20 : 18);
    const trackY = cardY + (isTall ? 31 : 28);
    const trackH = isTall ? 10 : 9;
    const legendCy = cardY + (isTall ? 60 : 54);

    ctx.save();
    // Row 1: Painting progress stats + live best chain (ticks up synchronously with falling dominoes)
    ctx.fillStyle = pulseAmt > 0.25 ? '#9c4308' : '#4a2b17';
    ctx.font = fontSpec(11, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`成画进度 ${fallenCount} / ${snap.level.total} · ${pct}%`, innerX, row1Y);

    ctx.textAlign = 'right';
    if (liveBestChain > 0) {
      ctx.fillStyle = '#c75e0c';
      ctx.font = fontSpec(11, '900');
      ctx.fillText(`最长连 ×${liveBestChain}`, innerX + innerW, row1Y);
    } else {
      ctx.fillStyle = '#8a623c';
      ctx.font = fontSpec(10.5, 'bold');
      ctx.fillText(`剩 ${liveRemaining} 块待推`, innerX + innerW, row1Y);
    }

    // Row 2: Warm tactile progress bar with smooth sub-pixel growth & cascade sheen
    ctx.fillStyle = '#e2cfb0';
    roundRectPath(ctx, innerX, trackY, innerW, trackH, trackH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 88, 44, 0.22)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, innerX + 0.5, trackY + 0.5, innerW - 1, trackH - 1, trackH / 2);
    ctx.stroke();

    if (ratio > 0.002) {
      const fillW = Math.min(innerW, Math.max(trackH, innerW * ratio));
      const barGrad = ctx.createLinearGradient(innerX, trackY, innerX + fillW, trackY + trackH);
      barGrad.addColorStop(0, '#f9be55');
      barGrad.addColorStop(0.65, '#f08e29');
      barGrad.addColorStop(1, pulseAmt > 0 ? '#ffcf5c' : '#e07219');
      ctx.fillStyle = barGrad;
      roundRectPath(ctx, innerX, trackY, fillW, trackH, trackH / 2);
      ctx.fill();

      // Top glossy cream highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      roundRectPath(ctx, innerX + 2, trackY + 1.5, Math.max(4, fillW - 4), Math.max(2, trackH * 0.32), 2);
      ctx.fill();

      // Active cascade glow pulse & sliding specular sheen at the bar's growing tip
      if (pulseAmt > 0.02) {
        ctx.save();
        roundRectPath(ctx, innerX, trackY, fillW, trackH, trackH / 2);
        ctx.clip();
        const tipX = innerX + fillW;
        const sheenW = Math.min(34, fillW * 0.45);
        const tipGrad = ctx.createLinearGradient(tipX - sheenW, trackY, tipX, trackY);
        tipGrad.addColorStop(0, 'rgba(255, 250, 210, 0)');
        tipGrad.addColorStop(1, `rgba(255, 252, 224, ${(0.68 * pulseAmt).toFixed(2)})`);
        ctx.fillStyle = tipGrad;
        ctx.fillRect(tipX - sheenW, trackY, sheenW, trackH);
        ctx.restore();

        // Warm bright bead at leading edge while advancing
        ctx.fillStyle = `rgba(255, 248, 200, ${(0.85 * pulseAmt).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(innerX + fillW - trackH * 0.45, trackY + trackH * 0.5, trackH * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Row 3: 3 Plan B mini domino legends matching current skin
    /** @type {readonly { tp: '.' | '>' | '+'; label: string; color: string }[]} */
    const legendItems = [
      { tp: '.', label: '四向滑推', color: '#5c3e24' },
      { tp: '>', label: '强制转向', color: '#1b5a96' },
      { tp: '+', label: '三路分岔', color: '#9a4604' }
    ];
    const slotW = innerW / 3;
    const icSize = isTall ? 17 : 15;
    ctx.save();
    ctx.font = fontSpec(10.5, 'bold');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let idx = 0; idx < legendItems.length; idx++) {
      const item = legendItems[idx];
      const textW = ctx.measureText(item.label).width;
      const itemTotalW = icSize + 5 + textW;
      const ix = innerX + idx * slotW + (slotW - itemTotalW) / 2;
      drawMiniDominoIcon(r, ctx, ix, legendCy - icSize / 2, icSize, item.tp, skin);
      ctx.fillStyle = item.color;
      ctx.fillText(item.label, ix + icSize + 5, legendCy + 0.5);
    }
    ctx.restore();

    // When extra vertical breathing room exists on tall screens, place a soft 1-line tip between card & buttons
    if (barY - (cardY + cardH) >= 34) {
      tipY = Math.round((cardY + cardH + barY) * 0.5);
    }
  } else {
    // Ultra-compact fallback (< 136px below tall-ratio grid): vertically center buttons + progress caption
    barY = Math.max(boardBottom + 10, boardBottom + Math.round((availBelow - bh - 22) * 0.45));
    tipY = barY + bh + 15;
  }

  const undoDisabled = !snap.canUndo || snap.busy;
  const hintCanRefill = snap.hintsLeft <= 0 && r.engine.canOfferExtraHints();
  const hintLabel = snap.hintsLeft > 0
    ? `提示 ${snap.hintsLeft}`
    : (hintCanRefill ? (FeatureFlags.adEnabled ? '视频+2' : '补提示') : '提示 0');
  const hintDisabled = snap.busy || (snap.hintsLeft <= 0 && !hintCanRefill);

  drawWoodBtn(r, ctx, padX, barY, bw, bh, '撤销', 'undo', {
    variant: 'wood',
    iconSprite: 'icon_undo',
    disabled: undoDisabled
  });
  drawWoodBtn(r, ctx, padX + bw + gap, barY, bw, bh, hintLabel, 'hint', {
    variant: 'wood',
    iconSprite: 'icon_bulb',
    redDot: snap.hintsLeft > 0,
    disabled: hintDisabled
  });
  drawWoodBtn(r, ctx, padX + (bw + gap) * 2, barY, bw, bh, '重摆', 'reset', {
    variant: 'wood',
    iconSprite: 'icon_reset',
    disabled: snap.busy
  });

  if (tipY > 0) {
    ctx.font = fontSpec(11, 'bold');
    const tipText = availBelow < 136
      ? `进度 ${fallenCount}/${snap.level.total} (${pct}%) · 撤销永久免费`
      : (snap.level.def.levelId === 1
          ? '按住一块骨牌朝方向滑动推倒 · 撤销永久免费'
          : '已倒骨牌会挡住后续连锁 · 撤销永久免费');
    drawOutlinedText(ctx, tipText, r.logicalW / 2, tipY, '#d4d8f8', '#22264a', 2.4);
  }
}

/**
 * Non-occluding Carved Wood Victory Panel matching 05_gameplay_win.png.
 * Vertically centered comfortably in the bottom thumb zone on tall screens.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} _skin
 */
export function drawWinPanel(r, ctx, snap, _skin) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const footerTop = r.logicalH - safeBot - 22;
  const boardBottom = r.board.frameY + r.board.frameH;
  const availBelow = footerTop - boardBottom;

  const x = 10;
  const w = r.logicalW - 20;
  const h = 122;
  const y = boardBottom + Math.max(10, Math.min(46, Math.round((availBelow - h) * 0.44)));
  const def = snap.level.def;
  const totalLevels = r.engine.levels.length;
  const isLast = def.levelId >= totalLevels;
  const allCleared = r.engine.save.countCleared() >= totalLevels;
  const perfectTag = !snap.usedHelpInRun ? ' · ★ 完美金框' : '';

  if (!r.atlas.drawNineSlice(ctx, 'frame_modal_wood', x, y, w, h, 0.34)) {
    ctx.fillStyle = '#8b512c';
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.fillStyle = '#fcf2df';
    roundRectPath(ctx, x + 7, y + 7, w - 14, h - 14, 10);
    ctx.fill();
  }

  // Small share circle button in top-right of win panel
  drawWoodCircleBtn(r, ctx, x + w - 26, y + 28, 14, 'btn_circle_share', 'share_win');

  ctx.save();
  ctx.fillStyle = '#9c6b3b';
  ctx.font = fontSpec(11, 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(allCleared && isLast ? `全部 ${totalLevels} 关推倒通关！` : '全部推倒！点亮新画作', r.logicalW / 2, y + 20);

  ctx.fillStyle = '#4a2b17';
  ctx.font = fontSpec(19, '900');
  ctx.fillText(def.name, r.logicalW / 2, y + 41);

  ctx.restore();
  drawRichText(
    r,
    ctx,
    `${snap.used} 推推倒 ${snap.level.total} 块 · 最长连 ×${snap.bestChainInLevel}${perfectTag}`,
    r.logicalW / 2,
    y + 60,
    10.5,
    '#7a5230',
    'center'
  );

  const by = y + 73;
  const bh = 38;
  const gap = 6;
  const innerW = w - 22;
  const wSelect = 66;
  const wReplay = 68;
  const wNext = innerW - wSelect - wReplay - gap * 2;

  drawWoodBtn(r, ctx, x + 11, by, wSelect, bh, '选关', 'back_select', { variant: 'wood', fontSize: 12 });
  drawWoodBtn(r, ctx, x + 11 + wSelect + gap, by, wReplay, bh, '重玩', 'replay', { variant: 'wood', fontSize: 12 });
  if (isLast) {
    drawWoodBtn(
      r,
      ctx,
      x + 11 + wSelect + wReplay + gap * 2,
      by,
      wNext,
      bh,
      allCleared ? '查看全家福海报' : '返回选关',
      allCleared ? 'open_collage' : 'back_select',
      { variant: 'orange', fontSize: 13 }
    );
  } else {
    drawWoodBtn(r, ctx, x + 11 + wSelect + wReplay + gap * 2, by, wNext, bh, '下一关 →', 'next_level', { variant: 'orange', fontSize: 13 });
  }
}

/**
 * Non-occluding Carved Wood Fail / Rescue Panel matching 06_gameplay_fail.png.
 * Vertically centered comfortably in the bottom thumb zone on tall screens.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} _skin
 */
export function drawFailPanel(r, ctx, snap, _skin) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const footerTop = r.logicalH - safeBot - 22;
  const boardBottom = r.board.frameY + r.board.frameH;
  const availBelow = footerTop - boardBottom;

  const x = 10;
  const w = r.logicalW - 20;
  const h = 118;
  const y = boardBottom + Math.max(10, Math.min(46, Math.round((availBelow - h) * 0.44)));
  const canExtra = r.engine.canOfferExtraPush();

  if (!r.atlas.drawNineSlice(ctx, 'frame_modal_wood', x, y, w, h, 0.34)) {
    ctx.fillStyle = '#8b512c';
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.fillStyle = '#fcf2df';
    roundRectPath(ctx, x + 7, y + 7, w - 14, h - 14, 10);
    ctx.fill();
  }

  // "发给好友出主意" — top-right share circle with a tiny caption on its left (pure help, no reward)
  const helpCx = x + w - 26;
  const helpCy = y + 27;
  drawWoodCircleBtn(r, ctx, helpCx, helpCy, 13, 'btn_circle_share', 'help_share');
  ctx.save();
  ctx.fillStyle = '#9c6b3b';
  ctx.font = fontSpec(9, 'bold');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('问好友', helpCx - 17, helpCy - 5);
  ctx.fillText('出主意', helpCx - 17, helpCy + 6);
  ctx.restore();
  r.hitBoxes.push({ id: 'help_share', x: helpCx - 50, y: helpCy - 16, w: 66, h: 32 });

  ctx.save();
  ctx.fillStyle = '#4a2b17';
  ctx.font = fontSpec(17, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('推力用完啦', r.logicalW / 2, y + 28);

  ctx.fillStyle = '#855a37';
  ctx.font = fontSpec(11.5, 'bold');
  ctx.fillText(`还有 ${snap.remainingStanding} 块骨牌站着，换个顺序试试？`, r.logicalW / 2, y + 51);
  ctx.restore();

  const by = y + 68;
  const bh = 38;
  const gap = 7;
  if (canExtra) {
    const bw = (w - 22 - gap * 2) / 3;
    drawWoodBtn(r, ctx, x + 11, by, bw, bh, '撤销', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
    const extraLabel = FeatureFlags.adEnabled ? '+1推力' : '+1 推力';
    drawWoodBtn(r, ctx, x + 11 + bw + gap, by, bw, bh, extraLabel, 'extra_push', { variant: 'orange', iconSprite: 'icon_play', fontSize: 12 });
    drawWoodBtn(r, ctx, x + 11 + (bw + gap) * 2, by, bw, bh, '重摆', 'reset', { variant: 'wood', iconSprite: 'icon_reset', fontSize: 12 });
  } else {
    const bw = (w - 22 - gap) / 2;
    drawWoodBtn(r, ctx, x + 11, by, bw, bh, '撤销一步', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
    drawWoodBtn(r, ctx, x + 11 + bw + gap, by, bw, bh, '重新摆好', 'reset', { variant: 'orange', iconSprite: 'icon_reset', fontSize: 12 });
  }
}
