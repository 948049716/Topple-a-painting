// @ts-check
import { COLLAGE_MILESTONE_STEP, getSkinById } from '../../core/constants.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { drawOutlinedText, fontSpec } from '../ui-atlas.js';
import { drawMiniArt, drawModalBackdrop, drawRichText, drawWoodBtn } from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../../../../types/platform.d.ts').CanvasLike} CanvasLike */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * Partition all levels into milestone collage sets (every 20 paintings per docs/02 §7.2, plus final pack).
 * @param {CanvasRenderer} r
 */
export function getCollageSets(r) {
  const step = COLLAGE_MILESTONE_STEP;
  const all = r.engine.levels;
  const clearedMap = r.engine.save.data.clearedLevels;
  /** @type {{ index: number; startId: number; endId: number; label: string; title: string; levels: CompiledLevel[]; clearedCount: number; goldCount: number; unlocked: boolean }[]} */
  const sets = [];
  for (let offset = 0; offset < all.length; offset += step) {
    const slice = all.slice(offset, offset + step);
    if (!slice.length) continue;
    const startId = slice[0].def.levelId;
    const endId = slice[slice.length - 1].def.levelId;
    let clearedCount = 0;
    let goldCount = 0;
    for (const lv of slice) {
      const rec = clearedMap[lv.def.levelId];
      if (rec) {
        clearedCount++;
        if (rec.perfect) goldCount++;
      }
    }
    sets.push({
      index: sets.length,
      startId,
      endId,
      label: `${startId}~${endId}画`,
      title: `第 ${startId}~${endId} 关全家福`,
      levels: slice,
      clearedCount,
      goldCount,
      unlocked: clearedCount >= slice.length
    });
  }
  return sets;
}

/**
 * Open the graduation collage poster modal, selecting either the requested page or the latest unlocked set.
 * @param {CanvasRenderer} r
 * @param {number} [pageIndex]
 * @param {boolean} [animated=false]
 */
export function openCollage(r, pageIndex, animated = false) {
  const sets = getCollageSets(r);
  r.collagePager.setPageCount(sets.length);
  let targetIdx = 0;
  if (typeof pageIndex === 'number' && pageIndex >= 0 && pageIndex < sets.length) {
    targetIdx = pageIndex;
  } else {
    let latestUnlocked = 0;
    for (let i = 0; i < sets.length; i++) {
      if (sets[i].unlocked) latestUnlocked = i;
    }
    targetIdx = latestUnlocked;
  }
  if (animated && r.overlay === 'collage') {
    r.collagePager.animateToPage(targetIdx);
    r.collageScroll.animateTo(0, 14);
  } else {
    r.collagePager.jumpToPage(targetIdx);
    r.collageScroll.jumpTo(0);
  }
  r.collagePageIndex = r.collagePager.pageIndex;
  r.overlay = 'collage';
}

/**
 * Draw a single collage milestone page inside the clipped album frame.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof getCollageSets>[number]} set
 * @param {number} pageX
 * @param {number} fy
 * @param {number} fw
 * @param {number} fh
 * @param {number} scrollY
 * @param {number} pad
 * @param {number} gap
 * @param {number} cw
 * @param {number} ch
 * @param {number} topOffset
 */
function drawCollagePageCells(r, ctx, set, pageX, fy, fw, fh, scrollY, pad, gap, cw, ch, topOffset) {
  const clearedMap = r.engine.save.data.clearedLevels;
  const count = set.levels.length;
  const cols = count <= 12 ? 2 : 4;
  for (let i = 0; i < count; i++) {
    const lv = set.levels[i];
    const x = pageX + pad + (i % cols) * (cw + gap);
    const y = fy + topOffset + Math.floor(i / cols) * (ch + gap) - scrollY;
    if (y + ch < fy - 2 || y > fy + fh + 2) continue;
    const isCleared = Boolean(clearedMap[lv.def.levelId]);
    ctx.save();
    ctx.fillStyle = isCleared ? 'rgba(255, 251, 240, 0.24)' : 'rgba(60, 48, 32, 0.16)';
    roundRectPath(ctx, x, y, cw, ch, 6);
    ctx.fill();
    if (isCleared) {
      drawMiniArt(r, ctx, lv, x + 4, y + 3, cw - 8, ch - 16);
      ctx.font = fontSpec(count <= 12 ? 10 : 8.5, 'bold');
      drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 6, '#fff9ec', '#3d4c2a', 1.8);
    } else {
      ctx.fillStyle = 'rgba(255, 249, 236, 0.72)';
      ctx.font = fontSpec(11, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`第${lv.def.levelId}关`, x + cw / 2, y + ch / 2);
    }
    ctx.restore();
  }
}

/**
 * 09 Milestone Graduation Collage Poster Modal (every 20 paintings per docs/02 §7.2).
 * Supports continuous horizontal inertia album swiping between milestone sets and
 * vertical momentum scrolling when compact viewports overflow.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} _skin
 */
export function drawCollageOverlay(r, ctx, _skin) {
  r.hitBoxes = [];
  const sets = getCollageSets(r);
  r.collagePager.setPageCount(sets.length);
  const activeIdx = Math.max(0, Math.min(sets.length - 1, r.collagePager.pageIndex));
  r.collagePageIndex = activeIdx;
  const set = sets[activeIdx];
  const count = set ? set.levels.length : 0;

  const mx = 14;
  const my = 56;
  const mw = r.logicalW - 28;
  const mh = r.logicalH - 94;
  drawModalBackdrop(
    r,
    ctx,
    set ? set.title : '画作全家福',
    set
      ? (set.unlocked
        ? `最高连锁 ×${r.engine.save.data.globalBestChain} · ★ ${set.goldCount}/${count} 完美金框`
        : `已点亮 ${set.clearedCount}/${count} 幅 · ★ ${set.goldCount}/${count} 完美金框`)
      : '',
    my,
    mh
  );

  const fx = mx + 16;
  const fw = mw - 32;
  let fy = my + 78;

  // Set selector pills when multiple collage milestone sets exist (e.g. 5 sets for 100 levels)
  if (sets.length > 1) {
    const compactTabs = sets.length > 3;
    const tabH = 26;
    const tabGap = compactTabs ? 5 : 6;
    const tabW = (fw - (sets.length - 1) * tabGap) / sets.length;
    sets.forEach((s, i) => {
      const tx = fx + i * (tabW + tabGap);
      const tabText = compactTabs
        ? `${s.startId}~${s.endId}`
        : (s.unlocked ? s.label : `${s.label}(${s.clearedCount}/${s.levels.length})`);
      const tabVariant = i === activeIdx ? 'orange' : (s.unlocked ? 'green' : 'wood');
      drawWoodBtn(
        r,
        ctx,
        tx,
        fy,
        tabW,
        tabH,
        tabText,
        'switch_collage_page',
        {
          variant: tabVariant,
          fontSize: compactTabs ? 9.5 : (s.unlocked ? 10.5 : 9),
          payload: i
        }
      );
    });
    fy += tabH + 8;
  }

  const btnY = my + mh - 54;
  const dotsH = sets.length > 1 ? 14 : 0;
  const fh = Math.max(210, btnY - 10 - dotsH - fy);
  r.collageListRect = { x: fx, y: fy, w: fw, h: fh };

  ctx.save();
  ctx.fillStyle = '#92ab78';
  roundRectPath(ctx, fx, fy, fw, fh, 12);
  ctx.fill();

  if (set) {
    const cols = count <= 12 ? 2 : 4;
    const rows = Math.max(1, Math.ceil(count / cols));
    const pad = 8;
    const gap = 5;
    const cw = (fw - pad * 2 - (cols - 1) * gap) / cols;
    const fitCh = (fh - pad * 2 - (rows - 1) * gap) / rows;
    // Keep square-ish painting proportions: scroll vertically on compact screens, center neatly on tall screens
    const ch = Math.max(66, Math.min(90, fitCh));
    const totalContentH = pad * 2 + rows * ch + (rows - 1) * gap;
    const maxScrollY = Math.max(0, totalContentH - fh);
    r.collageScroll.setBounds(maxScrollY);
    const scrollY = r.collageScroll.offset;
    const topOffset = maxScrollY > 0 ? pad : Math.max(pad, Math.round((fh - (rows * ch + (rows - 1) * gap)) * 0.5));

    ctx.save();
    roundRectPath(ctx, fx + 1.5, fy + 1.5, fw - 3, fh - 3, 10.5);
    ctx.clip();

    const pageStride = fw + 12;
    const pos = r.collagePager.pos;
    const minP = Math.max(0, Math.floor(pos) - 1);
    const maxP = Math.min(sets.length - 1, Math.ceil(pos) + 1);
    for (let p = minP; p <= maxP; p++) {
      const pageX = fx + (p - pos) * pageStride;
      const pageSet = sets[p];
      if (!pageSet) continue;
      // Only active page uses vertical scrollY; adjacent pages start cleanly at top while swiping in
      const pageScroll = p === activeIdx ? scrollY : 0;
      drawCollagePageCells(r, ctx, pageSet, pageX, fy, fw, fh, pageScroll, pad, gap, cw, ch, topOffset);
    }

    if (maxScrollY > 0) {
      const trackH = Math.max(24, fh - 16);
      const thumb = r.collageScroll.getThumbMetrics(trackH, totalContentH, fh);
      ctx.fillStyle = `rgba(60, 46, 28, ${(0.24 + r.collageScroll.activeAlpha * 0.34).toFixed(3)})`;
      roundRectPath(ctx, fx + fw - 6.5, fy + 8 + thumb.thumbPos, 3.2, thumb.thumbLen, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.strokeStyle = '#e8a81c';
  ctx.lineWidth = 3.5;
  roundRectPath(ctx, fx, fy, fw, fh, 12);
  ctx.stroke();
  ctx.restore();

  // Subtle album pager dots below the frame indicating swipeable milestone sets
  if (sets.length > 1) {
    const dotY = fy + fh + dotsH * 0.5 + 1;
    const dotStep = 14;
    const startX = fx + fw / 2 - ((sets.length - 1) * dotStep) / 2;
    ctx.save();
    for (let i = 0; i < sets.length; i++) {
      const cx = startX + i * dotStep;
      const dist = Math.min(1, Math.abs(r.collagePager.pos - i));
      const w = 5.5 + (1 - dist) * 8.5;
      const h = 5.5;
      ctx.fillStyle = dist < 0.5
        ? '#e87c1e'
        : (sets[i].unlocked ? 'rgba(78, 146, 86, 0.72)' : 'rgba(138, 102, 68, 0.38)');
      roundRectPath(ctx, cx - w / 2, dotY - h / 2, w, h, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  const halfW = (fw - 8) / 2;
  const canExport = Boolean(set && set.unlocked);
  drawWoodBtn(r, ctx, fx, btnY, halfW, 38, '保存海报', 'save_collage', {
    variant: 'wood',
    disabled: !canExport,
    fontSize: 12
  });
  drawWoodBtn(r, ctx, fx + halfW + 8, btnY, halfW, 38, '分享全家福', 'share_collage', {
    variant: 'orange',
    disabled: !canExport,
    fontSize: 12
  });
}

/**
 * Generate an offscreen high-res Graduation Collage canvas for the active milestone set ready for saving to photo album.
 * @param {CanvasRenderer} r
 * @returns {CanvasLike}
 */
export function renderCollageExportCanvas(r) {
  const sets = getCollageSets(r);
  const set = sets[Math.max(0, Math.min(sets.length - 1, r.collagePageIndex))] || sets[0];
  const items = set ? set.levels : r.engine.levels;
  const count = items.length;

  const W = 750;
  const H = 1000;
  const c = r.platform.createOffscreenCanvas(W, H);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  r.atlas.drawBgCover(ctx, W, H);
  drawBoardFrame(ctx, getSkinById('warm_wood'), 30, 48, W - 60, H - 96, 0.72, '#faf0dc');
  r.atlas.drawSprite(ctx, 'awning_strip_red_cream', 54, 34, W - 108, 66);
  ctx.fillStyle = '#4a2b17';
  ctx.font = fontSpec(34, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`《推出一幅画》${set ? set.title : '全家福'}`, W / 2, 134);
  drawRichText(
    r,
    ctx,
    `最高连锁 ×${r.engine.save.data.globalBestChain} · ★ ${set ? set.goldCount : r.engine.save.countGoldFrames()}/${count} 完美金框`,
    W / 2,
    172,
    20,
    '#8b6340',
    'center'
  );

  const fx = 66;
  const fy = 204;
  const fw = W - 132;
  const fh = 708;
  ctx.fillStyle = '#92ab78';
  roundRectPath(ctx, fx, fy, fw, fh, 20);
  ctx.fill();
  ctx.strokeStyle = '#e8a81c';
  ctx.lineWidth = 6;
  ctx.stroke();

  const cols = count <= 12 ? 2 : 4;
  const rows = Math.max(1, Math.ceil(count / cols));
  const pad = 14;
  const gap = 10;
  const cw = (fw - pad * 2 - (cols - 1) * gap) / cols;
  const ch = (fh - pad * 2 - (rows - 1) * gap) / rows;
  for (let i = 0; i < count; i++) {
    const lv = items[i];
    const x = fx + pad + (i % cols) * (cw + gap);
    const y = fy + pad + Math.floor(i / cols) * (ch + gap);
    ctx.fillStyle = 'rgba(255,251,240,0.22)';
    roundRectPath(ctx, x, y, cw, ch, 10);
    ctx.fill();
    drawMiniArt(r, ctx, lv, x + 8, y + 6, cw - 16, ch - 28);
    ctx.font = fontSpec(count <= 12 ? 18 : 15, 'bold');
    drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 11, '#fff9ec', '#3d4c2a', 2.8);
  }
  return c;
}
