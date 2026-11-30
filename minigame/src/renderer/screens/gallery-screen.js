// @ts-check
import { COLLAGE_MILESTONE_STEP, getSkinById } from '../../core/constants.js';
import { buildLeaderboard } from '../../core/leaderboard.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { fontSpec } from '../ui-atlas.js';
import {
  drawFallbackAwning,
  drawHangingWoodSign,
  drawMiniArt,
  drawMiniDominoIcon,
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

/**
 * Compute target gallery vertical scroll offset showing the current progress row with context.
 * @param {CanvasRenderer} r
 * @returns {number}
 */
export function getProgressTargetScrollY(r) {
  const cols = 4;
  const targetId = getCurrentProgressLevelId(r);
  const row = Math.floor(Math.max(0, targetId - 1) / cols);
  const viewH = Math.max(1, r.galleryListRect.h);
  const rowTop = r.galleryPadTop + row * r.galleryRowPitch;
  // Place current progress around upper-middle (~1 row below top edge) for instant orientation
  const desired = rowTop - Math.min(r.galleryRowPitch, Math.max(0, (viewH - r.galleryRowPitch) * 0.35));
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
  const cols = 4;
  const targetId = getCurrentProgressLevelId(r);
  const row = Math.floor(Math.max(0, targetId - 1) / cols);
  const rowTop = r.galleryPadTop + row * r.galleryRowPitch - r.galleryScrollY;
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

  // 1) Row 1 (LEFT ONLY): Hanging wood sign "选关画廊" — keeps top-right 100% clear of WeChat "更多游戏" + capsule!
  drawHangingWoodSign(r, ctx, 12, capsuleMidY - 17, 134, 36, '选关画廊');

  // Row 2 (BELOW WeChat capsule & "更多游戏"): gold frame pill on left + 4 round utility buttons on right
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

  // Cozy subtle studio gold-frame pill on the left of Row 2
  const cleared = r.engine.save.countCleared();
  const gold = r.engine.save.countGoldFrames();
  const totalLevels = r.engine.levels.length;
  const allCleared = cleared >= totalLevels;
  const nextPlayId = Math.min(totalLevels, Math.max(1, r.engine.save.data.highestUnlockedLevel));
  const cloudProgress = r.cloudSync ? r.cloudSync.getLeaderboardData('progress') : null;
  const rankLoading = Boolean(r.cloudSync && !cloudProgress && r.cloudSync.isLeaderboardLoading('progress'));
  const rankInfo = buildLeaderboard(r.engine.save, 'progress', cloudProgress);

  ctx.save();
  ctx.fillStyle = 'rgba(26, 30, 62, 0.52)';
  roundRectPath(ctx, 12, row2Cy - 12, Math.max(118, rankCx - 30), 24, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 226, 174, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  drawRichText(
    r,
    ctx,
    `★ 金框 ${gold} / ${totalLevels}`,
    22,
    row2Cy,
    11,
    '#ffe8b6',
    'left',
    { stroke: '#23264a', lineWidth: 2.2 }
  );

  // 2) Carved Wooden Progress & Quick-Start Banner
  const bx = 12;
  const by = row2Cy + 31;
  const bw = r.logicalW - 24;
  const bh = 46;
  if (!r.atlas.drawNineSlice(ctx, 'banner_wood_bar', bx - 2, by - 2, bw + 4, bh + 6, 0.36)) {
    ctx.fillStyle = '#8b512c';
    roundRectPath(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = '#3a1e0e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const allGold = gold >= totalLevels;
  const collageSets = r.getCollageSets();
  const unlockedCollages = collageSets.filter(s => s.unlocked).length;
  if (allCleared) {
    drawRichText(
      r,
      ctx,
      `${totalLevels} 幅画全部点亮 · ★ ${gold}/${totalLevels}`,
      bx + 12,
      by + 16,
      12.5,
      '#fff8eb',
      'left',
      { stroke: '#3b1f0e', lineWidth: 2.6, weight: '900' }
    );
    drawRichText(
      r,
      ctx,
      '更多画作与新机关即将上线，敬请期待',
      bx + 12,
      by + 33,
      10,
      '#ffe0a8',
      'left',
      { stroke: '#3b1f0e', lineWidth: 2.2 }
    );
  } else {
    drawRichText(
      r,
      ctx,
      `已完成 ${cleared} / ${totalLevels} 幅画`,
      bx + 12,
      by + 16,
      12.5,
      '#fff8eb',
      'left',
      { stroke: '#3b1f0e', lineWidth: 2.6, weight: '900' }
    );
    const subRankStr = rankLoading
      ? `★ ${gold} 枚金框 · 最高连 ×${r.engine.save.data.globalBestChain}`
      : `★ ${gold} 枚金框 · 最高连 ×${r.engine.save.data.globalBestChain} · 第${rankInfo.myEntry.rank}名`;
    drawRichText(
      r,
      ctx,
      subRankStr,
      bx + 12,
      by + 33,
      10,
      '#ffe0a8',
      'left',
      { stroke: '#3b1f0e', lineWidth: 2.2 }
    );
  }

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

  // 3) Vertically Scrollable 4-Column Scalloped-Awning Wooden Gallery Grid (no chapters / pagination)
  const cols = 4;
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
  const innerPadBot = 6;
  r.galleryPadTop = innerPadTop;
  r.galleryRowPitch = ch + gap;
  const totalContentH = innerPadTop + innerPadBot + totalRows * ch + Math.max(0, totalRows - 1) * gap;
  r.galleryMaxScrollY = Math.max(0, totalContentH - viewH);
  r.galleryScroll.setBounds(r.galleryMaxScrollY);

  // Auto-scroll to current uncleared progress on initial entry into the gallery
  if (r.galleryNeedsAutoScroll) {
    scrollGalleryToProgress(r, false);
  } else {
    r.galleryScrollY = r.galleryScroll.offset;
  }

  const scrollBarReserve = r.galleryMaxScrollY > 0 ? 7 : 0;
  const cw = (viewW - 4 - scrollBarReserve - (cols - 1) * gap) / cols;

  ctx.save();
  roundRectPath(ctx, viewX, viewY, viewW, viewH, 8);
  ctx.clip();

  for (let idx = 0; idx < totalLevels; idx++) {
    const lv = r.engine.levels[idx];
    const def = lv.def;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = viewX + 2 + col * (cw + gap);
    const y = viewY + innerPadTop + row * (ch + gap) - r.galleryScrollY;

    // Skip off-screen cards outside the vertical scroll viewport
    if (y + ch < viewY - 2 || y > viewY + viewH + 2) continue;

    const rec = r.engine.save.data.clearedLevels[def.levelId];
    const unlocked = r.engine.isLevelUnlocked(def.levelId);
    const isNextPlayable = !rec && def.levelId === nextPlayId;

    const isGold = Boolean(rec && rec.perfect);
    const cardSp = rec
      ? (isGold && r.atlas.has('card_level_gold') ? 'card_level_gold' : 'card_level_cleared')
      : (isNextPlayable ? 'card_level_next' : 'card_level_locked');
    if (!r.atlas.drawSprite(ctx, cardSp, x - 1, y - 1, cw + 2, ch + 3)) {
      ctx.save();
      ctx.fillStyle = isGold ? '#fff8df' : (rec ? '#fcf4e5' : (isNextPlayable ? '#fff3dc' : '#eae0cd'));
      roundRectPath(ctx, x, y, cw, ch, 10);
      ctx.fill();
      ctx.strokeStyle = isGold ? '#e0a214' : (rec ? '#9d6f45' : (isNextPlayable ? '#ff8e24' : '#85603e'));
      ctx.lineWidth = isGold ? 2.6 : (rec || isNextPlayable ? 1.8 : 1.2);
      ctx.stroke();
      ctx.restore();
    }

    // Helper: dainty round corner coin badge for level number (zero artwork occlusion)
    const drawNumCoin = (bgTop, bgBot, borderCol, textCol) => {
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
        drawNumCoin('#f7ce56', '#c98816', '#6b3d07', '#4a2404');
        r.atlas.drawSprite(ctx, 'icon_star_gold', x + cw - 15.5, y - 0.5, 16.5, 16.5);
      } else {
        drawNumCoin('#c69a6d', '#986c44', '#5c381c', '#fffaf0');
      }

      ctx.save();
      ctx.fillStyle = isGold ? '#522905' : '#4a2c16';
      ctx.font = fontSpec(10, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(def.name, x + cw / 2, y + ch - 4.5);
      ctx.restore();
    } else if (isNextPlayable) {
      ctx.save();
      drawNumCoin('#ffa642', '#e06c14', '#7a3506', '#fffaf0');

      const iconY = y + Math.max(12, Math.floor((ch - 44) * 0.42) + 8);
      const ds = Math.min(20, Math.floor(ch * 0.28));
      drawMiniDominoIcon(r, ctx, x + (cw - ds) / 2, iconY, ds, '.', skin);

      const tagW = Math.min(cw - 10, 46);
      const tagH = 16;
      const tagX = x + (cw - tagW) / 2;
      const tagY = y + ch - 32;
      if (!r.atlas.drawSprite(ctx, 'tag_pending_orange', tagX - 1, tagY - 1, tagW + 2, tagH + 2)) {
        ctx.fillStyle = '#ff8e24';
        roundRectPath(ctx, tagX, tagY, tagW, tagH, 8);
        ctx.fill();
        ctx.fillStyle = '#fffaf0';
        ctx.font = fontSpec(9, 'bold');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('待完成', x + cw / 2, tagY + tagH / 2 + 0.5);
      }

      ctx.fillStyle = '#6b3b18';
      ctx.font = fontSpec(9.5, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`第${def.levelId}关`, x + cw / 2, y + ch - 3);
      ctx.restore();
    } else {
      // Redesigned Locked Card ("待解锁"): cohesive muted aged-oak gallery picture frame +
      // twine-veiled sage canvas + crisp square storybook wooden-brass padlock + clean bottom nameplate.
      ctx.save();
      drawNumCoin('#ded0b6', '#bfa888', '#6b533b', '#523b26');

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
        ctx.strokeStyle = '#5c422c';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(lockCx, lby, lbw * 0.30, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#c48f52';
        roundRectPath(ctx, lbx, lby, lbw, lbh, 4);
        ctx.fill();
        ctx.strokeStyle = '#472414';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#472414';
        ctx.beginPath();
        ctx.arc(lockCx, lby + lbh * 0.46, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Clean bottom nameplate centered inside the cream mat band (clear of bottom wood bevel)
      ctx.fillStyle = '#6f553b';
      ctx.font = fontSpec(9.2, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('待解锁', x + cw / 2, y + ch - 11.5);
      ctx.restore();
    }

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
    ctx.fillStyle = `rgba(72, 48, 24, ${(0.12 + r.galleryScroll.activeAlpha * 0.12).toFixed(3)})`;
    roundRectPath(ctx, trackX, trackY, 3.5, trackH, 2);
    ctx.fill();

    ctx.fillStyle = `rgba(128, 76, 36, ${(0.42 + r.galleryScroll.activeAlpha * 0.36).toFixed(3)})`;
    roundRectPath(ctx, trackX, trackY + thumb.thumbPos, 3.5, thumb.thumbLen, 2);
    ctx.fill();
  }

  ctx.restore();

  // 4) Bottom 3 wooden pills: 回到进度 | 排行榜 | 全家福海报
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
      disabled: !hasAnyCollage,
      fontSize: 11.5
    }
  );
}
