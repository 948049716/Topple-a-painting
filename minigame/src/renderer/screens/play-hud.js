// @ts-check
import { FeatureFlags } from '../../core/constants.js';
import { drawCollectionRow } from './collection-row.js';
import { computeDailyStreak, formatShortDateKey } from '../../core/daily-challenge.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { drawOutlinedText, fontSpec } from '../ui-atlas.js';
import { SKIN_PANEL_PAPER, UI_COLORS, UI_RGB, rgba } from '../ui-tokens.js';
import { drawHangingWoodSign, drawMiniDominoIcon, drawRichText, drawWoodBtn, drawWoodCircleBtn } from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').EngineSnapshot} EngineSnapshot */
/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Unsolved-level sign suffix: reveal only the theme category (e.g. `动物·??`) as a gentle recognition
 * anchor, keeping the exact painting name as the completion surprise.
 * @param {{ theme?: string }} def
 * @returns {string}
 */
export function getMysteryTitle(def) {
  const theme = def && typeof def.theme === 'string' ? def.theme.trim() : '';
  return theme ? `${theme}·??` : '??';
}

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
  const titleStr = snap.dailyDateKey
    ? (snap.ended === 'won'
      ? `每日一画 · ${def.name}`
      : `每日一画 · ${formatShortDateKey(snap.dailyDateKey)}`)
    : `第${def.levelId}关 · ${(snap.ended === 'won' || cleared) ? def.name : getMysteryTitle(def)}`;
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
  drawOutlinedText(ctx, '推力', startX - 8, tokY, UI_COLORS.ink.inverseBanner, UI_COLORS.ink.nightStrokeHud, 3, 'right');

  for (let k = 0; k < snap.limit; k++) {
    const tx = startX + k * (tokSize + tokGap);
    const ty = tokY - tokSize / 2;
    const spent = k < snap.used;
    const sp = spent ? 'token_push_spent' : 'token_push_ready';
    if (!r.atlas.drawSprite(ctx, sp, tx - 1, ty - 1, tokSize + 2, tokSize + 3)) {
      ctx.fillStyle = spent ? UI_COLORS.tokenPush.spentFill : UI_COLORS.tokenPush.readyFill;
      roundRectPath(ctx, tx, ty, tokSize, tokSize, 4);
      ctx.fill();
      ctx.strokeStyle = spent ? UI_COLORS.tokenPush.spentStroke : UI_COLORS.tokenPush.readyStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/**
 * Harmonized high-contrast parchment interior tint per skin so HUD cards match active skin frames.
 * @param {SkinDef} skin
 * @returns {string}
 */
function getSkinPanelPaper(skin) {
  return SKIN_PANEL_PAPER[skin.id] || SKIN_PANEL_PAPER.warm_wood;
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
    const tier = r.comboTier || 0;
    const sc = (tier >= 2 ? 1.06 : 1) + bump * 0.28;
    const isWarmWood = r.getSkin().id === 'warm_wood';
    // Avoid covering top domino row & stay clear of perched skin mascots
    const bannerY = isWarmWood ? Math.max(106, r.board.frameY - 12) : (r.board.frameY + 14);
    const fillCol = tier >= 3
      ? UI_COLORS.combo.fillTier3
      : (tier === 2 ? UI_COLORS.combo.fillTier2 : (tier === 1 ? UI_COLORS.combo.fillTier1 : UI_COLORS.combo.fillTier0));
    const strokeCol = tier >= 3
      ? UI_COLORS.combo.strokeTier3
      : (tier === 2 ? UI_COLORS.combo.strokeTier2 : (tier === 1 ? UI_COLORS.combo.strokeTier1 : UI_COLORS.combo.strokeTier0));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(r.logicalW / 2, bannerY);
    ctx.scale(sc, sc);
    ctx.font = fontSpec(tier >= 2 ? 25 : 23, '900');
    drawOutlinedText(ctx, r.comboLabel, 0, 0, fillCol, strokeCol, 5.5);
    if (tier >= 2 && r.atlas.has('icon_star_gold')) {
      const tw = ctx.measureText(r.comboLabel).width;
      const stSz = tier >= 3 ? 20 : 16;
      r.atlas.drawSprite(ctx, 'icon_star_gold', -tw / 2 - stSz - 4, -stSz / 2, stSz, stSz);
      r.atlas.drawSprite(ctx, 'icon_star_gold', tw / 2 + 4, -stSz / 2, stSz, stSz);
    }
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
    ctx.fillStyle = UI_COLORS.toast.bg;
    roundRectPath(ctx, tx, ty, tw, 28, 14);
    ctx.fill();
    ctx.strokeStyle = UI_COLORS.toast.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = UI_COLORS.toast.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.toastMsg, r.logicalW / 2, ty + 14.5);
    ctx.restore();
  }
}

/**
 * Lightweight 1-line mechanism onboarding tips for Lv.1-5, Heavy/Bridge debuts, and Daily Challenge.
 * @param {number} levelId
 * @param {boolean} [hasHeavy=false]
 * @param {boolean} [hasBridge=false]
 * @param {string | null} [dailyDateKey=null]
 * @returns {string}
 */
export function getLevelOnboardingTip(levelId, hasHeavy = false, hasBridge = false, dailyDateKey = null) {
  if (dailyDateKey) {
    if (hasHeavy && hasBridge) return '每日一画 · 重牌需撞 2 次 · 桥牌直穿不断链';
    if (hasHeavy) return '每日一画 · 重骨牌 ×2 需撞击 2 次，先裂再倒';
    if (hasBridge) return '每日一画 · 桥牌直穿不断链 · 桥牌不可直接推';
    return '每日一画 · 全服同题挑战，独立记录不改主线进度';
  }
  if (hasHeavy && hasBridge) return '重牌需撞 2 次 · 桥牌直穿不断链 · 撤销免费';
  if (hasHeavy) return '重骨牌 ×2：需两路或两次撞击，先裂开再倒下';
  if (hasBridge) return '桥牌：连锁直穿跨过不断链 · 桥牌不可直接推';
  if (levelId === 1) return '按住骨牌朝方向滑动，一推点亮首幅画 · 撤销免费';
  if (levelId === 2) return '已倒骨牌会挡路 · 撤销不影响完美金框';
  if (levelId === 3) return '已倒骨牌会挡住后续连锁 · 换个顺序试试';
  if (levelId === 4) return '轻点箭头牌可直接按方向推倒 · 撤销永久免费';
  if (levelId === 5) return '1 推爽关！选好起点一推全部点亮';
  return '已倒骨牌会挡住后续连锁 · 撤销永久免费';
}

/**
 * Draw the 3-domino rule legend strip styled with the active skin's bespoke emblems.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} innerX
 * @param {number} innerW
 * @param {number} legendCy
 * @param {number} icSize
 */
function drawDominoLegendRow(r, ctx, skin, innerX, innerW, legendCy, icSize) {
  /** @type {readonly { tp: '.' | '>' | '+'; label: string; color: string }[]} */
  const legendItems = [
    { tp: '.', label: '四向滑推', color: UI_COLORS.ink.legendNormal },
    { tp: '>', label: '强制转向', color: UI_COLORS.ink.legendTurn },
    { tp: '+', label: '三路分岔', color: UI_COLORS.ink.legendSplit }
  ];
  const slotW = innerW / 3;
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
}

/**
 * Draw advanced mechanic legend row (Heavy '2' and/or Bridge '=') inside the '?' popover.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 * @param {number} innerX
 * @param {number} innerW
 * @param {number} legendCy
 * @param {number} icSize
 * @param {boolean} hasHeavy
 * @param {boolean} hasBridge
 */
function drawSpecialMechanicLegendRow(r, ctx, skin, innerX, innerW, legendCy, icSize, hasHeavy, hasBridge) {
  /** @type {{ tp: '2' | '='; label: string; color: string }[]} */
  const items = [];
  if (hasHeavy) items.push({ tp: '2', label: hasBridge ? '重牌撞2次' : '重骨牌 · 需撞击 2 次', color: UI_COLORS.ink.legendHeavy });
  if (hasBridge) items.push({ tp: '=', label: hasHeavy ? '桥牌跨过不断链' : '桥牌 · 跨过不断链', color: UI_COLORS.ink.legendBridge });
  if (!items.length) return;
  const slotW = innerW / items.length;
  ctx.save();
  ctx.font = fontSpec(10.5, 'bold');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const textW = ctx.measureText(item.label).width;
    const itemTotalW = icSize + 5 + textW;
    const ix = innerX + idx * slotW + (slotW - itemTotalW) / 2;
    drawMiniDominoIcon(r, ctx, ix, legendCy - icSize / 2, icSize, item.tp, skin);
    ctx.fillStyle = item.color;
    ctx.fillText(item.label, ix + icSize + 5, legendCy + 0.5);
  }
  ctx.restore();
}

/**
 * Gameplay Bottom Zone: adaptive Skin-Matched Progress Card (full 3-domino legend on Lv.1-5;
 * compact card + on-demand '?' rule popover on Lv.6+ to reclaim ~28px for larger grids) + 3 Carved Pill Buttons.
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
  const levelId = snap.level.def.levelId;
  const compactLegend = levelId > 5;
  const hasAdvanced = Boolean(snap.level.hasHeavy || snap.level.hasBridge);

  let barY = boardBottom + 14;
  let tipY = -1;
  let cardAnchorX = padX;
  let cardAnchorY = boardBottom + 10;
  let cardAnchorW = r.logicalW - padX * 2;
  let drewCard = false;

  const minCardAvail = compactLegend ? 104 : 136;

  if (availBelow >= minCardAvail) {
    drewCard = true;
    const isTall = availBelow >= (compactLegend ? 150 : 182);
    const cardH = compactLegend
      ? (isTall ? 52 : 48)
      : (isTall ? 84 : 76);
    const topGap = isTall
      ? Math.min(20, Math.max(12, Math.round((availBelow - cardH - bh - 34) * 0.32)))
      : Math.max(7, Math.round((availBelow - cardH - bh - 12) * 0.44));
    const botMargin = isTall ? 14 : 8;
    const cardX = padX;
    const cardW = r.logicalW - padX * 2;
    const cardY = boardBottom + topGap;
    cardAnchorX = cardX;
    cardAnchorY = cardY;
    cardAnchorW = cardW;
    barY = Math.max(cardY + cardH + 10, footerTop - botMargin - bh);

    // Skin-harmonized outer frame + crisp light parchment card interior
    drawBoardFrame(ctx, skin, cardX, cardY, cardW, cardH, 0.28, getSkinPanelPaper(skin));

    const innerX = cardX + 14;
    const innerW = cardW - 28;
    const row1Y = cardY + (compactLegend ? (isTall ? 18 : 16.5) : (isTall ? 20 : 18));
    const trackY = cardY + (compactLegend ? (isTall ? 31 : 28.5) : (isTall ? 31 : 28));
    const trackH = isTall ? 10 : 9;

    ctx.save();
    // Row 1: Painting progress stats + live best chain (plus '?' rule toggle when compactLegend is active)
    ctx.fillStyle = pulseAmt > 0.25 ? UI_COLORS.status.accentOrangeDeep : UI_COLORS.ink.primary;
    ctx.font = fontSpec(11, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`成画进度 ${fallenCount} / ${snap.level.total} · ${pct}%`, innerX, row1Y);

    const helpReserve = compactLegend ? 24 : 0;
    ctx.textAlign = 'right';
    if (liveBestChain > 0) {
      ctx.fillStyle = UI_COLORS.status.accentOrangeText;
      ctx.font = fontSpec(11, '900');
      ctx.fillText(`最长连 ×${liveBestChain}`, innerX + innerW - helpReserve, row1Y);
    } else {
      ctx.fillStyle = UI_COLORS.ink.captionMid;
      ctx.font = fontSpec(10.5, 'bold');
      ctx.fillText(`剩 ${liveRemaining} 块待推`, innerX + innerW - helpReserve, row1Y);
    }

    // Mini '?' button on compact progress card to toggle the skin-matched rule popover
    if (compactLegend) {
      const qCx = innerX + innerW - 9;
      const qCy = row1Y;
      const qR = 8.5;
      const qPressed = typeof r.isHitPressed === 'function' && r.isHitPressed('toggle_legend_tip');
      ctx.fillStyle = (r.legendTipOpen || qPressed)
        ? UI_COLORS.status.accentOrange
        : (hasAdvanced ? UI_COLORS.status.accentGold : UI_COLORS.progress.helpBtnIdleBg);
      ctx.beginPath();
      ctx.arc(qCx, qCy + (qPressed ? 0.8 : 0), qR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (r.legendTipOpen || qPressed)
        ? UI_COLORS.progress.helpBtnActiveBorder
        : (hasAdvanced ? UI_COLORS.status.accentGoldBorder : UI_COLORS.ink.captionMid);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = (r.legendTipOpen || qPressed) ? UI_COLORS.ink.inverseCream : UI_COLORS.ink.helpBtnInk;
      ctx.font = fontSpec(10, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', qCx, qCy + 0.5 + (qPressed ? 0.8 : 0));
      r.hitBoxes.push({ id: 'toggle_legend_tip', x: qCx - 16, y: cardY + 2, w: 32, h: 30 });
    }

    // Row 2: Warm tactile progress bar with smooth sub-pixel growth & cascade sheen
    ctx.fillStyle = UI_COLORS.progress.track;
    roundRectPath(ctx, innerX, trackY, innerW, trackH, trackH / 2);
    ctx.fill();
    ctx.strokeStyle = UI_COLORS.progress.trackBorder;
    ctx.lineWidth = 1;
    roundRectPath(ctx, innerX + 0.5, trackY + 0.5, innerW - 1, trackH - 1, trackH / 2);
    ctx.stroke();

    if (ratio > 0.002) {
      const fillW = Math.min(innerW, Math.max(trackH, innerW * ratio));
      const barGrad = ctx.createLinearGradient(innerX, trackY, innerX + fillW, trackY + trackH);
      barGrad.addColorStop(0, UI_COLORS.progress.fillTop);
      barGrad.addColorStop(0.65, UI_COLORS.progress.fillMid);
      barGrad.addColorStop(1, pulseAmt > 0 ? UI_COLORS.progress.fillPulseBot : UI_COLORS.progress.fillBot);
      ctx.fillStyle = barGrad;
      roundRectPath(ctx, innerX, trackY, fillW, trackH, trackH / 2);
      ctx.fill();

      // Top glossy cream highlight
      ctx.fillStyle = UI_COLORS.progress.gloss;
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
        tipGrad.addColorStop(0, UI_COLORS.progress.sheenTransparent);
        tipGrad.addColorStop(1, rgba(UI_RGB.progressSheen, 0.68 * pulseAmt, 2));
        ctx.fillStyle = tipGrad;
        ctx.fillRect(tipX - sheenW, trackY, sheenW, trackH);
        ctx.restore();

        // Warm bright bead at leading edge while advancing
        ctx.fillStyle = rgba(UI_RGB.progressBead, 0.85 * pulseAmt, 2);
        ctx.beginPath();
        ctx.arc(innerX + fillW - trackH * 0.45, trackY + trackH * 0.5, trackH * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Row 3 (Lv.1-5 novice onboarding only): always-visible 3-domino legend matching current skin
    if (!compactLegend) {
      const legendCy = cardY + (isTall ? 60 : 54);
      drawDominoLegendRow(r, ctx, skin, innerX, innerW, legendCy, isTall ? 17 : 15);
    }

    // Show novice / mechanic / daily onboarding tip when breathing room exists
    const highlightTip = levelId <= 5 || hasAdvanced || Boolean(snap.dailyDateKey);
    const minTipGap = highlightTip ? 18 : 28;
    if (barY - (cardY + cardH) >= minTipGap) {
      tipY = Math.round((cardY + cardH + barY) * 0.5);
    }
  } else {
    // Ultra-compact fallback: vertically center buttons + progress caption
    barY = Math.max(boardBottom + 10, boardBottom + Math.round((availBelow - bh - 22) * 0.45));
    tipY = barY + bh + 15;
  }

  const undoDisabled = !snap.canUndo || snap.busy;
  const undoGuided = !undoDisabled && nowMs > 0 && nowMs < r.undoGuideUntilMs;
  const hintCanRefill = snap.hintsLeft <= 0 && r.engine.canOfferExtraHints();
  const hintLabel = snap.hintsLeft > 0
    ? `提示 ${snap.hintsLeft}`
    : (hintCanRefill ? (FeatureFlags.adEnabled ? '视频+2' : '补提示') : '提示 0');
  const hintDisabled = snap.busy || (snap.hintsLeft <= 0 && !hintCanRefill);

  if (undoGuided) {
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.012);
    ctx.save();
    ctx.strokeStyle = rgba(UI_RGB.undoPulseGold, 0.55 + pulse * 0.45);
    ctx.lineWidth = 3.2;
    roundRectPath(ctx, padX - 2.5, barY - 2.5, bw + 5, bh + 5, bh / 2 + 2.5);
    ctx.stroke();
    ctx.restore();
  }

  drawWoodBtn(r, ctx, padX, barY, bw, bh, '撤销', 'undo', {
    variant: undoGuided ? 'orange' : 'wood',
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
    const highlightTip = levelId <= 5 || hasAdvanced || Boolean(snap.dailyDateKey);
    ctx.font = fontSpec(highlightTip ? 10.8 : 10.5, 'bold');
    const tipText = !drewCard
      ? `进度 ${fallenCount}/${snap.level.total} (${pct}%) · 撤销永久免费`
      : getLevelOnboardingTip(levelId, snap.level.hasHeavy, snap.level.hasBridge, snap.dailyDateKey);
    const tipColor = highlightTip ? UI_COLORS.ink.inverseHighlight : UI_COLORS.ink.inverseTipMuted;
    const tipCx = (!drewCard && compactLegend) ? (r.logicalW / 2 - 12) : (r.logicalW / 2);
    drawOutlinedText(ctx, tipText, tipCx, tipY, tipColor, UI_COLORS.ink.nightStrokeTip, 2.4);

    if (!drewCard && compactLegend) {
      const qCx = r.logicalW - padX - 10;
      const qCy = tipY;
      const qR = 8.5;
      const qPressed = typeof r.isHitPressed === 'function' && r.isHitPressed('toggle_legend_tip');
      ctx.save();
      ctx.fillStyle = (r.legendTipOpen || qPressed)
        ? UI_COLORS.status.accentOrange
        : (hasAdvanced ? UI_COLORS.status.accentGold : UI_COLORS.progress.helpBtnIdleBg);
      ctx.beginPath();
      ctx.arc(qCx, qCy + (qPressed ? 0.8 : 0), qR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (r.legendTipOpen || qPressed)
        ? UI_COLORS.progress.helpBtnActiveBorder
        : (hasAdvanced ? UI_COLORS.status.accentGoldBorder : UI_COLORS.ink.captionMid);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = (r.legendTipOpen || qPressed) ? UI_COLORS.ink.inverseCream : UI_COLORS.ink.helpBtnInk;
      ctx.font = fontSpec(10, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', qCx, qCy + 0.5 + (qPressed ? 0.8 : 0));
      ctx.restore();
      r.hitBoxes.push({ id: 'toggle_legend_tip', x: qCx - 16, y: qCy - 14, w: 32, h: 28 });
    }
  }

  // On-demand skin-matched '?' rule popover floating neatly above the compact progress card (or toolbar on 16x16 mascot boards)
  if (compactLegend && r.legendTipOpen) {
    const popH = hasAdvanced ? 102 : 74;
    const popX = cardAnchorX;
    const popW = cardAnchorW;
    const anchorTopY = drewCard ? cardAnchorY : barY;
    const popY = Math.max(86, anchorTopY - popH - 6);
    drawBoardFrame(ctx, skin, popX, popY, popW, popH, 0.28, getSkinPanelPaper(skin));

    ctx.save();
    ctx.fillStyle = UI_COLORS.ink.primary;
    ctx.font = fontSpec(10.5, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('骨牌指引', popX + 14, popY + 17);

    ctx.fillStyle = UI_COLORS.ink.captionRule;
    ctx.font = fontSpec(9.5, 'bold');
    ctx.textAlign = 'right';
    ctx.fillText('轻点关闭', popX + popW - 14, popY + 17);
    ctx.restore();

    drawDominoLegendRow(r, ctx, skin, popX + 14, popW - 28, popY + 39, 16);
    if (hasAdvanced) {
      drawSpecialMechanicLegendRow(
        r,
        ctx,
        skin,
        popX + 14,
        popW - 28,
        popY + 66,
        16,
        snap.level.hasHeavy,
        snap.level.hasBridge
      );
    }

    ctx.save();
    ctx.fillStyle = UI_COLORS.ink.captionRuleSub;
    ctx.font = fontSpec(9.2, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('已倒骨牌会挡住后续连锁 · 撤销永久免费', popX + popW / 2, popY + (hasAdvanced ? 88 : 60));
    ctx.restore();

    r.hitBoxes.push({ id: 'toggle_legend_tip', x: popX, y: popY, w: popW, h: popH });
  }
}

/**
 * Non-occluding Skin-Matched Victory Panel matching 05_gameplay_win.png.
 * Vertically centered comfortably in the bottom thumb zone on tall screens.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} skin
 * @param {number} [nowMs=0]
 */
export function drawWinPanel(r, ctx, snap, skin, nowMs = 0) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const footerTop = r.logicalH - safeBot - 22;
  const boardBottom = r.board.frameY + r.board.frameH;
  const availBelow = footerTop - boardBottom;

  const pop = r.getEndPanelPopState(nowMs);
  const x = 10;
  const w = r.logicalW - 20;
  const h = 122;
  const idealY = boardBottom + Math.max(8, Math.min(46, Math.round((availBelow - h) * 0.44)));
  const maxY = Math.max(86, footerTop - h);
  const y = Math.min(idealY, maxY) + pop.offsetY;
  const def = snap.level.def;
  const totalLevels = r.engine.levels.length;
  const isDaily = Boolean(snap.dailyDateKey);
  const dailyStreak = snap.dailyDateKey
    ? computeDailyStreak(r.engine.save.data.dailyRecords, snap.dailyDateKey)
    : 0;
  const isLast = !isDaily && def.levelId >= totalLevels;
  const allCleared = r.engine.save.countCleared() >= totalLevels;
  const perfectTag = !snap.usedHelpInRun ? ' · ★ 完美金框' : '';

  ctx.save();
  ctx.globalAlpha = pop.alpha;
  drawBoardFrame(ctx, skin, x, y, w, h, 0.34, getSkinPanelPaper(skin));

  // Small share circle button in top-right of win panel
  drawWoodCircleBtn(r, ctx, x + w - 26, y + 28, 14, 'btn_circle_share', 'share_win');

  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.captionLight;
  ctx.font = fontSpec(11, 'bold');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const dailyHeader = dailyStreak > 1 ? `今日挑战完成！连挑 ${dailyStreak} 天` : '今日挑战完成！点亮每日一画';
  if (isDaily || (allCleared && isLast)) ctx.fillText(isDaily ? dailyHeader : `全部 ${totalLevels} 关推倒通关！`, r.logicalW / 2, y + 20);
  else drawCollectionRow(r, ctx, def.levelId, y + 18);

  ctx.fillStyle = UI_COLORS.ink.primary;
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
    UI_COLORS.ink.captionAlt,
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
  if (isDaily) {
    drawWoodBtn(
      r,
      ctx,
      x + 11 + wSelect + wReplay + gap * 2,
      by,
      wNext,
      bh,
      '分享今日战绩',
      'share_win',
      { variant: 'orange', fontSize: 13 }
    );
  } else if (isLast) {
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
  ctx.restore();
}

/**
 * Non-occluding Skin-Matched Fail / Rescue Panel matching 06_gameplay_fail.png.
 * Vertically centered comfortably in the bottom thumb zone on tall screens.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {EngineSnapshot} snap
 * @param {SkinDef} skin
 * @param {number} [nowMs=0]
 */
export function drawFailPanel(r, ctx, snap, skin, nowMs = 0) {
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const footerTop = r.logicalH - safeBot - 22;
  const boardBottom = r.board.frameY + r.board.frameH;
  const availBelow = footerTop - boardBottom;

  const pop = r.getEndPanelPopState(nowMs);
  const x = 10;
  const w = r.logicalW - 20;
  const h = 118;
  const idealY = boardBottom + Math.max(8, Math.min(46, Math.round((availBelow - h) * 0.44)));
  const maxY = Math.max(86, footerTop - h);
  const y = Math.min(idealY, maxY) + pop.offsetY;
  const canExtra = r.engine.canOfferExtraPush();

  ctx.save();
  ctx.globalAlpha = pop.alpha;
  drawBoardFrame(ctx, skin, x, y, w, h, 0.34, getSkinPanelPaper(skin));

  // "发给好友出主意" — top-right share circle with a tiny caption on its left (pure help, no reward)
  const helpCx = x + w - 26;
  const helpCy = y + 27;
  drawWoodCircleBtn(r, ctx, helpCx, helpCy, 13, 'btn_circle_share', 'help_share');
  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.captionLight;
  ctx.font = fontSpec(9, 'bold');
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('问好友', helpCx - 17, helpCy - 5);
  ctx.fillText('出主意', helpCx - 17, helpCy + 6);
  ctx.restore();
  r.hitBoxes.push({ id: 'help_share', x: helpCx - 50, y: helpCy - 16, w: 66, h: 32 });

  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.primary;
  ctx.font = fontSpec(17, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('推力用完啦', r.logicalW / 2, y + 28);

  ctx.fillStyle = UI_COLORS.ink.bodyWarm;
  ctx.font = fontSpec(11.5, 'bold');
  ctx.fillText(snap.limit === 1 ? `还差 ${snap.remainingStanding} 块，换个起点滑推试试` : `还差 ${snap.remainingStanding} 块，撤销一步换个方向吧`, r.logicalW / 2, y + 51);
  ctx.restore();

  const by = y + 68;
  const bh = 38;
  const gap = 7;
  if (canExtra) {
    const bw = (w - 22 - gap * 2) / 3;
    drawWoodBtn(r, ctx, x + 11, by, bw, bh, '撤销', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
    const extraLabel = FeatureFlags.adEnabled ? '+1推力' : '+1 推力';
    const extraIcon = FeatureFlags.adEnabled ? 'icon_play' : 'icon_star_gold';
    drawWoodBtn(r, ctx, x + 11 + bw + gap, by, bw, bh, extraLabel, 'extra_push', { variant: 'orange', iconSprite: extraIcon, fontSize: 12 });
    drawWoodBtn(r, ctx, x + 11 + (bw + gap) * 2, by, bw, bh, '重摆', 'reset', { variant: 'wood', iconSprite: 'icon_reset', fontSize: 12 });
  } else {
    const bw = (w - 22 - gap) / 2;
    drawWoodBtn(r, ctx, x + 11, by, bw, bh, '撤销一步', 'undo', { variant: 'wood', iconSprite: 'icon_undo', fontSize: 12 });
    drawWoodBtn(r, ctx, x + 11 + bw + gap, by, bw, bh, '重新摆好', 'reset', { variant: 'orange', iconSprite: 'icon_reset', fontSize: 12 });
  }
  ctx.restore();
}
