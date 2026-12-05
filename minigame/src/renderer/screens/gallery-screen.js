// @ts-check
import { COLLAGE_MILESTONE_STEP, getSkinById } from '../../core/constants.js';
import { buildLeaderboard } from '../../core/leaderboard.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { fontSpec } from '../ui-atlas.js';
import { UI_COLORS, UI_RGB, rgba } from '../ui-tokens.js';
import {
  drawFallbackAwning,
  drawHangingWoodSign,
  drawMiniArt,
  drawMiniDominoIcon,
  drawMiniSilhouette,
  drawRichText,
  drawWoodBtn,
  drawWoodCircleBtn
} from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Level ID representing the player's current uncleared progress frontier.
 * @param {CanvasRenderer} r
 * @returns {number}
 */
export function getCurrentProgressLevelId(r) {
  const total = r.engine.levels.length;
  const cleared = r.engine.save.data.clearedLevels;
  const nextPlayId = Math.min(total, Math.max(1, r.engine.save.data.highestUnlockedLevel));
  if (!cleared[nextPlayId]) return nextPlayId;
  const firstUncleared = r.engine.levels.find(lv => !cleared[lv.def.levelId]);
  return firstUncleared ? firstUncleared.def.levelId : total;
}

const GALLERY_COLS = 4;
const GALLERY_ROWS_PER_SEC = Math.max(1, Math.ceil(COLLAGE_MILESTONE_STEP / GALLERY_COLS));

/**
 * Top Y (content coordinates) of a 20-level milestone section ribbon inside the gallery viewport.
 * @param {CanvasRenderer} r
 * @param {number} secIdx
 * @returns {number}
 */
export function getGallerySectionTopY(r, secIdx) {
  const ribbonStep = (r.galleryRibbonH || 22) + 5;
  const secGap = 4;
  return r.galleryPadTop + secIdx * (ribbonStep + GALLERY_ROWS_PER_SEC * r.galleryRowPitch + secGap);
}

/**
 * Top Y (content coordinates) of a given 4-column card row, accounting for 20-level section ribbons.
 * @param {CanvasRenderer} r
 * @param {number} row
 * @returns {number}
 */
export function getGalleryRowTopY(r, row) {
  const secIdx = Math.floor(row / GALLERY_ROWS_PER_SEC);
  const localRow = row % GALLERY_ROWS_PER_SEC;
  const ribbonStep = (r.galleryRibbonH || 22) + 5;
  return getGallerySectionTopY(r, secIdx) + ribbonStep + localRow * r.galleryRowPitch;
}

/**
 * Compute target gallery vertical scroll offset showing the current progress row with context.
 * @param {CanvasRenderer} r
 * @returns {number}
 */
export function getProgressTargetScrollY(r) {
  const targetId = getCurrentProgressLevelId(r);
  const row = Math.floor(Math.max(0, targetId - 1) / GALLERY_COLS);
  const viewH = Math.max(1, r.galleryListRect.h);
  const rowTop = getGalleryRowTopY(r, row);
  // Place current progress around upper-middle (~1 row below top edge) for instant orientation
  const desired = rowTop - Math.min(r.galleryRowPitch + 24, Math.max(0, (viewH - r.galleryRowPitch) * 0.35));
  return Math.max(0, Math.min(r.galleryMaxScrollY, desired));
}

/**
 * Jump or smoothly animate gallery scroll position to the player's current uncleared progress.
 * @param {CanvasRenderer} r
 * @param {boolean} [animated=false]
 */
export function scrollGalleryToProgress(r, animated = false) {
  const target = getProgressTargetScrollY(r);
  r.galleryScroll.setBounds(r.galleryMaxScrollY);
  if (animated) {
    r.galleryScroll.animateTo(target, 11.5);
  } else {
    r.galleryScroll.jumpTo(target);
  }
  r.galleryScrollY = r.galleryScroll.offset;
  r.galleryNeedsAutoScroll = false;
}

/**
 * Immediately scroll the vertical level gallery by `deltaY` logical pixels (clamped, zero inertia).
 * @param {CanvasRenderer} r
 * @param {number} deltaY
 */
export function scrollGallery(r, deltaY) {
  if (r.screen !== 'select' || r.overlay !== 'none') return;
  r.galleryNeedsAutoScroll = false;
  r.galleryScroll.setBounds(r.galleryMaxScrollY);
  r.galleryScroll.scrollByImmediate(deltaY);
  r.galleryScrollY = r.galleryScroll.offset;
}

/**
 * Whether the player's current progress level row is already fully visible inside the gallery viewport.
 * @param {CanvasRenderer} r
 * @returns {boolean}
 */
export function isGalleryProgressVisible(r) {
  const targetId = getCurrentProgressLevelId(r);
  const row = Math.floor(Math.max(0, targetId - 1) / GALLERY_COLS);
  const rowTop = getGalleryRowTopY(r, row) - r.galleryScrollY;
  const rowBot = rowTop + r.galleryRowPitch - 6;
  return rowTop >= 0 && rowBot <= r.galleryListRect.h;
}

// =========================================================================
// SCREEN 02 & 03: LEVEL-SELECT HOME SCREEN (Completed Art vs 待完成)
// =========================================================================
/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} skin
 */
export function drawLevelSelectScreen(r, ctx, skin) {
  const safeTop = Math.max(8, Math.round(r.vp.safeTop / r.scale));
  const safeBot = Math.max(6, Math.round(r.vp.safeBottom / r.scale));
  const capsuleMidY = r.vp.capsuleRect
    ? Math.round(((r.vp.capsuleRect.top + r.vp.capsuleRect.bottom) * 0.5) / r.scale)
    : safeTop + 20;
  const capsuleBot = r.vp.capsuleRect
    ? Math.ceil(r.vp.capsuleRect.bottom / r.scale)
    : safeTop + 34;

  // 1) Row 1 (LEFT ONLY, strictly x < 198): Hanging wood sign "选关画廊" + compact "每日一画" pill — keeps top-right 100% clear of WeChat "更多游戏" + capsule!
  drawHangingWoodSign(r, ctx, 12, capsuleMidY - 17, 102, 36, '选关画廊');
  const todayKey = r.getTodayDateKey();
  const dailyDone = Boolean(todayKey && r.engine.save.hasCompletedDaily(todayKey));
  drawWoodBtn(
    r,
    ctx,
    118,
    capsuleMidY - 13,
    78,
    28,
    dailyDone ? '✓ 每日画' : '每日一画',
    'open_daily',
    {
      variant: dailyDone ? 'green' : 'orange',
      redDot: !dailyDone,
      fontSize: 10.5
    }
  );

  // Row 2 (BELOW WeChat capsule & "更多游戏"): interactive gold frame pill on left + 4 round utility buttons on right
  const row2Cy = Math.max(safeTop + 56, capsuleBot + 18);
  const rad = 14;
  const btnStep = 36;
  const gearCx = r.logicalW - 14 - rad;
  const muteCx = gearCx - btnStep;
  const skinCx = muteCx - btnStep;
  const rankCx = skinCx - btnStep;

  drawWoodCircleBtn(r, ctx, rankCx, row2Cy, rad, 'btn_circle_trophy', 'open_leaderboard', '排行');
  drawWoodCircleBtn(
    r,
    ctx,
    skinCx,
    row2Cy,
    rad,
    'btn_circle_palette',
    'open_skins',
    '皮肤',
    r.engine.save.hasSkinRedDot(r.getTodayDateKey())
  );
  drawWoodCircleBtn(
    r,
    ctx,
    muteCx,
    row2Cy,
    rad,
    r.engine.save.data.settings.muted ? 'btn_circle_mute' : 'btn_circle_sound',
    'toggle_mute',
    '音效'
  );
  drawWoodCircleBtn(r, ctx, gearCx, row2Cy, rad, 'btn_circle_gear', 'open_info', '设置');

  // Interactive gold-frame pill on the left of Row 2 — tapping jumps straight to the first cleared level missing a gold frame
  const cleared = r.engine.save.countCleared();
  const gold = r.engine.save.countGoldFrames();
  const totalLevels = r.engine.levels.length;
  const allCleared = cleared >= totalLevels;
  const hasMissingGold = cleared > gold;
  const nextPlayId = Math.min(totalLevels, Math.max(1, r.engine.save.data.highestUnlockedLevel));
  const cloudProgress = r.cloudSync ? r.cloudSync.getLeaderboardData('progress') : null;
  const rankLoading = Boolean(r.cloudSync && !cloudProgress && r.cloudSync.isLeaderboardLoading('progress'));
  const rankInfo = buildLeaderboard(r.engine.save, 'progress', cloudProgress);

  const goldPillX = 12;
  const goldPillW = Math.max(126, rankCx - 30);
  const goldPillPressed = typeof r.isHitPressed === 'function' && r.isHitPressed('jump_gold');
  const goldPillY = row2Cy - 12 + (goldPillPressed ? 1.2 : 0);

  ctx.save();
  ctx.fillStyle = goldPillPressed ? UI_COLORS.gallery.goldPillPressed : UI_COLORS.gallery.goldPillBg;
  roundRectPath(ctx, goldPillX, goldPillY, goldPillW, 24, 12);
  ctx.fill();
  ctx.strokeStyle = hasMissingGold ? UI_COLORS.gallery.goldPillBorderActive : UI_COLORS.gallery.goldPillBorderIdle;
  ctx.lineWidth = hasMissingGold ? 1.4 : 1;
  ctx.stroke();
  ctx.restore();

  drawRichText(
    r,
    ctx,
    `★ 金框 ${gold}/${totalLevels}`,
    goldPillX + 10,
    goldPillY + 12,
    10.5,
    UI_COLORS.ink.inverseHighlight,
    'left',
    { stroke: UI_COLORS.ink.nightStrokePill, lineWidth: 2.2 }
  );
  if (hasMissingGold) {
    const tagW = 36;
    const tagX = goldPillX + goldPillW - tagW - 4;
    const tagY = goldPillY + 4;
    ctx.save();
    ctx.fillStyle = UI_COLORS.status.accentOrange;
    roundRectPath(ctx, tagX, tagY, tagW, 16, 8);
    ctx.fill();
    ctx.fillStyle = UI_COLORS.gallery.goldTagText;
    ctx.font = fontSpec(8.5, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('补框→', tagX + tagW / 2, tagY + 8.5);
    ctx.restore();
  }
  r.hitBoxes.push({ id: 'jump_gold', x: goldPillX, y: row2Cy - 14, w: goldPillW, h: 28 });

  // 2) Carved Wooden Progress & Next-Milestone Countdown Banner (de-duplicated from Row 2 & bottom bar)
  const bx = 12;
  const by = row2Cy + 31;
  const bw = r.logicalW - 24;
  const bh = 46;
  if (!r.atlas.drawNineSlice(ctx, 'banner_wood_bar', bx - 2, by - 2, bw + 4, bh + 6, 0.36)) {
    ctx.fillStyle = UI_COLORS.wood.fallbackFill;
    roundRectPath(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = UI_COLORS.wood.fallbackStroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const allGold = gold >= totalLevels;
  const collageSets = r.getCollageSets();
  const unlockedCollages = collageSets.filter(s => s.unlocked).length;
  const bestChain = r.engine.save.data.globalBestChain;
  const pandaUnlocked = r.engine.save.isSkinUnlocked('bamboo_panda');

  let bannerTitle = `已完成 ${cleared} / ${totalLevels} 幅画`;
  let bannerSub = '';
  if (allCleared) {
    bannerTitle = `${totalLevels} 幅画全部点亮`;
    bannerSub = allGold
      ? `完美集齐全部金框 · 最高连 ×${bestChain}`
      : `还有 ${totalLevels - gold} 幅待补金框 · 最高连 ×${bestChain}`;
  } else if (cleared < COLLAGE_MILESTONE_STEP) {
    const rem = Math.max(1, COLLAGE_MILESTONE_STEP - cleared);
    bannerSub = `再亮 ${rem} 幅解锁全家福 · 最高连 ×${bestChain}`;
  } else if (!pandaUnlocked && cleared < 30) {
    const rem = Math.max(1, 30 - cleared);
    bannerSub = `再通 ${rem} 关解锁「翠竹熊猫院」· 最高连 ×${bestChain}`;
  } else {
    const nextMilestone = Math.min(totalLevels, (Math.floor(cleared / COLLAGE_MILESTONE_STEP) + 1) * COLLAGE_MILESTONE_STEP);
    const rem = Math.max(1, nextMilestone - cleared);
    bannerSub = `再亮 ${rem} 幅解锁全家福 · 最高连 ×${bestChain}`;
  }

  drawRichText(
    r,
    ctx,
    bannerTitle,
    bx + 12,
    by + 16,
    12.5,
    UI_COLORS.ink.inverseTitle,
    'left',
    { stroke: UI_COLORS.ink.woodStrokeAlt, lineWidth: 2.6, weight: '900' }
  );
  drawRichText(
    r,
    ctx,
    bannerSub,
    bx + 12,
    by + 33,
    9.8,
    UI_COLORS.ink.inverseSub,
    'left',
    { stroke: UI_COLORS.ink.woodStrokeAlt, lineWidth: 2.1 }
  );

  const ctaW = 94;
  const ctaH = 33;
  if (allCleared && !allGold) {
    drawWoodBtn(r, ctx, bx + bw - ctaW - 8, by + 6.5, ctaW, ctaH, `补金框 ${gold}/${totalLevels}`, 'jump_gold', {
      variant: 'orange',
      iconSprite: 'icon_star_gold',
      fontSize: 11
    });
  } else if (allCleared) {
    drawWoodBtn(r, ctx, bx + bw - ctaW - 8, by + 6.5, ctaW, ctaH, '全家福', 'open_collage', {
      variant: 'orange',
      iconSprite: 'icon_star_gold',
      fontSize: 12
    });
  } else {
    drawWoodBtn(
      r,
      ctx,
      bx + bw - ctaW - 8,
      by + 6.5,
      ctaW,
      ctaH,
      cleared === 0 ? '开始第1关' : `继续第${nextPlayId}关`,
      'select_level',
      { variant: 'orange', fontSize: 12, payload: nextPlayId }
    );
  }

  // 3) Vertically Scrollable 4-Column Scalloped-Awning Wooden Gallery Grid with 20-level Milestone Ribbons
  const cols = GALLERY_COLS;
  const visibleRowsTarget = 5;
  const padX = 13;
  const padTop = 26;
  const padBot = 12;
  const gap = 6;
  const gridBoxX = 12;
  const gridBoxW = r.logicalW - 24;
  const gridBoxTop = by + bh + 10;
  const bottomBarH = 38;
  const bottomBarY = r.logicalH - safeBot - 24 - bottomBarH - 6;
  const availH = Math.max(280, bottomBarY - 8 - gridBoxTop);

  const gridBoxY = gridBoxTop;
  const gridBoxH = availH;

  drawBoardFrame(ctx, getSkinById('warm_wood'), gridBoxX, gridBoxY, gridBoxW, gridBoxH, 0.36);
  if (r.atlas.loaded && r.atlas.has('awning_strip_red_cream')) {
    r.atlas.drawSprite(ctx, 'awning_strip_red_cream', gridBoxX + 12, gridBoxY - 7, gridBoxW - 24, 34);
  } else {
    drawFallbackAwning(ctx, gridBoxX + 12, gridBoxY - 5, gridBoxW - 24, 28, 11);
  }

  // Clipped inner scroll viewport inside the wooden gallery frame
  const viewX = gridBoxX + padX - 2;
  const viewY = gridBoxY + padTop;
  const viewW = gridBoxW - (padX - 2) * 2;
  const viewH = Math.max(120, gridBoxH - padTop - padBot);
  r.galleryListRect = { x: viewX, y: viewY, w: viewW, h: viewH };

  const totalRows = Math.ceil(totalLevels / cols);
  const ch = Math.max(64, Math.min(82, Math.floor((viewH - 8 - (visibleRowsTarget - 1) * gap) / visibleRowsTarget)));
  const innerPadTop = 4;
  const innerPadBot = 8;
  r.galleryPadTop = innerPadTop;
  r.galleryRibbonH = 22;
  r.galleryRowPitch = ch + gap;
  const lastRowTop = totalRows > 0 ? getGalleryRowTopY(r, totalRows - 1) : innerPadTop;
  const totalContentH = lastRowTop + ch + innerPadBot;
  r.galleryMaxScrollY = Math.max(0, totalContentH - viewH);
  r.galleryScroll.setBounds(r.galleryMaxScrollY);

  // Auto-scroll to current uncleared progress on initial entry into the gallery
  if (r.galleryNeedsAutoScroll) {
    scrollGalleryToProgress(r, false);
  } else {
    r.galleryScrollY = r.galleryScroll.offset;
  }

  const scrollBarReserve = r.galleryMaxScrollY > 0 ? 7 : 0;
  const innerW = viewW - 4 - scrollBarReserve;
  const cw = (innerW - (cols - 1) * gap) / cols;

  ctx.save();
  roundRectPath(ctx, viewX, viewY, viewW, viewH, 8);
  ctx.clip();

  // Draw lightweight 20-level milestone ribbons inside the scrollable canvas
  for (let s = 0; s < collageSets.length; s++) {
    const set = collageSets[s];
    const ry = viewY + getGallerySectionTopY(r, s) - r.galleryScrollY;
    const rh = r.galleryRibbonH;
    if (ry + rh < viewY - 2 || ry > viewY + viewH + 2) continue;

    ctx.save();
    const rx = viewX + 2;
    ctx.fillStyle = set.unlocked ? UI_COLORS.gallery.ribbonUnlockedBg : UI_COLORS.gallery.ribbonLockedBg;
    roundRectPath(ctx, rx, ry, innerW, rh, 9);
    ctx.fill();
    ctx.strokeStyle = set.unlocked ? UI_COLORS.gallery.ribbonUnlockedBorder : UI_COLORS.gallery.ribbonLockedBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = set.unlocked ? UI_COLORS.gallery.ribbonUnlockedInk : UI_COLORS.gallery.ribbonLockedInk;
    ctx.font = fontSpec(10, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`第 ${set.startId}~${set.endId} 画`, rx + 9, ry + rh / 2 + 0.5);

    const statusStr = set.unlocked
      ? `✓ 已解锁全家福 · ★ ${set.goldCount}/${set.levels.length}`
      : `${set.clearedCount}/${set.levels.length} · 满 ${set.levels.length} 画解锁全家福`;
    drawRichText(
      r,
      ctx,
      statusStr,
      rx + innerW - 9,
      ry + rh / 2 + 0.5,
      9.2,
      set.unlocked ? UI_COLORS.gallery.ribbonUnlockedSub : UI_COLORS.gallery.ribbonLockedSub,
      'right'
    );
    ctx.restore();
  }

  for (let idx = 0; idx < totalLevels; idx++) {
    const lv = r.engine.levels[idx];
    const def = lv.def;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = viewX + 2 + col * (cw + gap);
    const y = viewY + getGalleryRowTopY(r, row) - r.galleryScrollY;

    // Skip off-screen cards outside the vertical scroll viewport
    if (y + ch < viewY - 2 || y > viewY + viewH + 2) continue;

    const rec = r.engine.save.data.clearedLevels[def.levelId];
    const unlocked = r.engine.isLevelUnlocked(def.levelId);
    const isNextPlayable = !rec && def.levelId === nextPlayId;
    const cardHitId = unlocked ? 'select_level' : 'locked_level';
    const cardPressed = typeof r.isHitPressed === 'function' && r.isHitPressed(cardHitId, def.levelId);
    const drawY = cardPressed ? y + 1.6 : y;

    const isGold = Boolean(rec && rec.perfect);
    const cardSp = rec
      ? (isGold && r.atlas.has('card_level_gold') ? 'card_level_gold' : 'card_level_cleared')
      : (isNextPlayable ? 'card_level_next' : 'card_level_locked');
    ctx.save();
    if (cardPressed) {
      ctx.translate(x + cw / 2, drawY + ch / 2);
      ctx.scale(0.97, 0.97);
      ctx.translate(-(x + cw / 2), -(y + ch / 2));
    }
    if (!r.atlas.drawSprite(ctx, cardSp, x - 1, y - 1, cw + 2, ch + 3)) {
      ctx.save();
      ctx.fillStyle = isGold
        ? UI_COLORS.gallery.cardGoldBg
        : (rec ? UI_COLORS.gallery.cardClearedBg : (isNextPlayable ? UI_COLORS.gallery.cardNextBg : UI_COLORS.gallery.cardLockedBg));
      roundRectPath(ctx, x, y, cw, ch, 10);
      ctx.fill();
      ctx.strokeStyle = isGold
        ? UI_COLORS.gallery.cardGoldBorder
        : (rec ? UI_COLORS.gallery.cardClearedBorder : (isNextPlayable ? UI_COLORS.gallery.cardNextBorder : UI_COLORS.gallery.cardLockedBorder));
      ctx.lineWidth = isGold ? 2.6 : (rec || isNextPlayable ? 1.8 : 1.2);
      ctx.stroke();
      ctx.restore();
    }

    // Helper: dainty round corner coin badge for level number (zero artwork occlusion)
    const drawNumCoin = (/** @type {readonly [string, string, string, string]} */ pal) => {
      const [bgTop, bgBot, borderCol, textCol] = pal;
      const isThreeDigit = def.levelId >= 100;
      const cx = x + (isThreeDigit ? 8 : 7.5);
      const cy = y + (isThreeDigit ? 8 : 7.5);
      const cr = isThreeDigit ? 8.8 : 8.2;
      ctx.save();
      const cg = ctx.createLinearGradient(cx, cy - cr, cx, cy + cr);
      cg.addColorStop(0, bgTop);
      cg.addColorStop(1, bgBot);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = textCol;
      ctx.font = fontSpec(isThreeDigit ? 7.2 : 8.5, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(def.levelId), cx, cy + 0.5);
      ctx.restore();
    };

    if (rec) {
      const artPad = isGold ? 10.5 : 9;
      drawMiniArt(r, ctx, lv, x + artPad, y + 9, cw - artPad * 2, ch - 29);

      if (isGold) {
        drawNumCoin(UI_COLORS.gallery.coinGold);
        r.atlas.drawSprite(ctx, 'icon_star_gold', x + cw - 15.5, y - 0.5, 16.5, 16.5);
      } else {
        drawNumCoin(UI_COLORS.gallery.coinCleared);
      }

      ctx.save();
      ctx.fillStyle = isGold ? UI_COLORS.gallery.cardGoldInk : UI_COLORS.gallery.cardClearedInk;
      ctx.font = fontSpec(10, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(def.name, x + cw / 2, y + ch - 4.5);
      ctx.restore();
    } else if (isNextPlayable) {
      ctx.save();
      drawNumCoin(UI_COLORS.gallery.coinNext);

      const iconY = y + Math.max(12, Math.floor((ch - 44) * 0.42) + 8);
      const ds = Math.min(20, Math.floor(ch * 0.28));
      // P3 recognizability teaser: show the upcoming painting's silhouette (exactly what the board shows
      // at level start, zero color spoilers) so players start forming a guess before entering.
      const silTop = y + 12;
      const silH = (y + ch - 32) - 4 - silTop;
      const teased = silH >= 18 && drawMiniSilhouette(
        ctx, lv, x + 12, silTop, cw - 24, silH,
        UI_COLORS.gallery.silhouetteFill,
        UI_COLORS.gallery.silhouetteContour
      );
      if (!teased) {
        drawMiniDominoIcon(r, ctx, x + (cw - ds) / 2, iconY, ds, '.', skin);
      }

      const tagW = Math.min(cw - 10, 46);
      const tagH = 16;
      const tagX = x + (cw - tagW) / 2;
      const tagY = y + ch - 32;
      if (!r.atlas.drawSprite(ctx, 'tag_pending_orange', tagX - 1, tagY - 1, tagW + 2, tagH + 2)) {
        ctx.fillStyle = UI_COLORS.gallery.cardNextBorder;
        roundRectPath(ctx, tagX, tagY, tagW, tagH, 8);
        ctx.fill();
        ctx.fillStyle = UI_COLORS.ink.inverseCream;
        ctx.font = fontSpec(9, 'bold');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('待完成', x + cw / 2, tagY + tagH / 2 + 0.5);
      }

      ctx.fillStyle = UI_COLORS.gallery.cardNextInk;
      ctx.font = fontSpec(9.5, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`第${def.levelId}关`, x + cw / 2, y + ch - 3);
      ctx.restore();
    } else {
      // Redesigned Locked Card ("待解锁"): cohesive muted aged-oak gallery picture frame +
      // twine-veiled sage canvas + crisp square storybook wooden-brass padlock + clean bottom nameplate.
      ctx.save();
      drawNumCoin(UI_COLORS.gallery.coinLocked);

      // Align padlock optically centered over the twine X inside card_level_locked's recessed window
      const lockCx = (x - 1) + (cw + 2) * 0.493;
      const lockCy = (y - 1) + (ch + 3) * 0.422;
      const lockSz = Math.min(31, Math.max(22, Math.round(Math.min(cw * 0.75, ch * 0.62) * 0.64)));

      if (!r.atlas.drawSprite(ctx, 'icon_lock_wood', lockCx - lockSz / 2, lockCy - lockSz / 2, lockSz, lockSz)) {
        // Storybook procedural fallback padlock matching warm wood + antique bronze palette
        const lbw = lockSz * 0.68;
        const lbh = lockSz * 0.52;
        const lbx = lockCx - lbw / 2;
        const lby = lockCy - lbh * 0.25;
        ctx.strokeStyle = UI_COLORS.wood.padlockShackle;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(lockCx, lby, lbw * 0.30, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = UI_COLORS.wood.padlockBody;
        roundRectPath(ctx, lbx, lby, lbw, lbh, 4);
        ctx.fill();
        ctx.strokeStyle = UI_COLORS.wood.awningStroke;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = UI_COLORS.wood.awningStroke;
        ctx.beginPath();
        ctx.arc(lockCx, lby + lbh * 0.46, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clean bottom nameplate centered inside the cream mat band (clear of bottom wood bevel)
      ctx.fillStyle = UI_COLORS.gallery.cardLockedInk;
      ctx.font = fontSpec(9.2, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('待解锁', x + cw / 2, y + ch - 11.5);
      ctx.restore();
    }

    // Lv.30 milestone badge: highlight the permanent "翠竹熊猫院" skin unlock reward until unlocked
    if (def.levelId === 30 && !pandaUnlocked) {
      const bW = 36;
      const bH = 14;
      const bX = x + cw - bW - 1;
      const bY = y + 1;
      ctx.save();
      ctx.fillStyle = UI_COLORS.gallery.giftBadgeBg;
      roundRectPath(ctx, bX, bY, bW, bH, 7);
      ctx.fill();
      ctx.strokeStyle = UI_COLORS.gallery.giftBadgeBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = UI_COLORS.ink.inverse;
      ctx.font = fontSpec(8, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('送皮肤', bX + bW / 2, bY + bH / 2 + 0.5);
      ctx.restore();
    }
    ctx.restore();

    // Register clipped visible hit-box inside the viewport so scrolled-out cards never capture taps
    const hitTop = Math.max(viewY, y);
    const hitBot = Math.min(viewY + viewH, y + ch);
    if (hitBot > hitTop + 4) {
      r.hitBoxes.push({
        id: unlocked ? 'select_level' : 'locked_level',
        x,
        y: hitTop,
        w: cw,
        h: hitBot - hitTop,
        payload: def.levelId
      });
    }
  }

  // Wooden scrollbar thumb along right edge of gallery viewport (rubber-band aware & fade-highlighted)
  if (r.galleryMaxScrollY > 0) {
    const trackX = viewX + viewW - 4.5;
    const trackY = viewY + 4;
    const trackH = Math.max(24, viewH - 8);
    const thumb = r.galleryScroll.getThumbMetrics(trackH, totalContentH, viewH);
    ctx.fillStyle = rgba(UI_RGB.scrollTrack, 0.12 + r.galleryScroll.activeAlpha * 0.12);
    roundRectPath(ctx, trackX, trackY, 3.5, trackH, 2);
    ctx.fill();

    ctx.fillStyle = rgba(UI_RGB.scrollThumbGallery, 0.42 + r.galleryScroll.activeAlpha * 0.36);
    roundRectPath(ctx, trackX, trackY + thumb.thumbPos, 3.5, thumb.thumbLen, 2);
    ctx.fill();
  }

  ctx.restore();

  // 4) Bottom 3 wooden pills: 回到进度 | 排行榜 | 全家福画册 (always previewable per P1-4)
  const bGap = 6;
  const totalBarW = r.logicalW - 24;
  const wProgress = Math.floor((totalBarW - bGap * 2) * 0.29);
  const wRank = Math.floor((totalBarW - bGap * 2) * 0.34);
  const wCollage = totalBarW - bGap * 2 - wProgress - wRank;
  const progressAway = !isGalleryProgressVisible(r);

  drawWoodBtn(r, ctx, 12, bottomBarY, wProgress, bottomBarH, '回到进度', 'scroll_to_progress', {
    variant: progressAway ? 'orange' : 'wood',
    fontSize: 11.5
  });
  drawWoodBtn(
    r,
    ctx,
    12 + wProgress + bGap,
    bottomBarY,
    wRank,
    bottomBarH,
    rankLoading ? '排行榜' : `排行 · 第${rankInfo.myEntry.rank}名`,
    'open_leaderboard',
    {
      variant: 'wood',
      iconSprite: 'icon_star_gold',
      fontSize: 11.5
    }
  );
  const hasAnyCollage = unlockedCollages > 0;
  const firstMilestone = Math.min(COLLAGE_MILESTONE_STEP, totalLevels);
  const collageLabel = hasAnyCollage
    ? (collageSets.length > 1 ? `全家福 (${unlockedCollages}/${collageSets.length})` : '全家福海报')
    : `全家福 (${cleared}/${firstMilestone})`;
  drawWoodBtn(
    r,
    ctx,
    12 + wProgress + bGap + wRank + bGap,
    bottomBarY,
    wCollage,
    bottomBarH,
    collageLabel,
    'open_collage',
    {
      variant: hasAnyCollage ? 'orange' : 'wood',
      iconSprite: hasAnyCollage ? 'icon_star_gold' : undefined,
      fontSize: 11.5
    }
  );
}
