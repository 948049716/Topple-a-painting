// @ts-check
import { COLLAGE_MILESTONE_STEP, getSkinById } from '../../core/constants.js';
import { drawArtSeams } from '../art-contour.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { drawMiniArtDirect } from '../mini-art-cache.js';
import { drawOutlinedText, fontSpec } from '../ui-atlas.js';
import { UI_COLORS, UI_RGB, rgba } from '../ui-tokens.js';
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
 * Open the graduation collage poster modal, selecting either the requested page, the latest unlocked set,
 * or the player's current in-progress set when no set is fully unlocked yet.
 * @param {CanvasRenderer} r
 * @param {number} [pageIndex]
 * @param {boolean} [animated=false]
 */
export function openCollage(r, pageIndex, animated = false) {
  const sets = r.getCachedCollageSets();
  r.collagePager.setPageCount(sets.length);
  let targetIdx = 0;
  if (typeof pageIndex === 'number' && pageIndex >= 0 && pageIndex < sets.length) {
    targetIdx = pageIndex;
  } else {
    let latestUnlocked = -1;
    for (let i = 0; i < sets.length; i++) {
      if (sets[i].unlocked) latestUnlocked = i;
    }
    if (latestUnlocked >= 0) {
      targetIdx = latestUnlocked;
    } else {
      const progId = r.getCurrentProgressLevelId();
      targetIdx = Math.max(0, Math.min(sets.length - 1, Math.floor((progId - 1) / COLLAGE_MILESTONE_STEP)));
    }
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
 * Supports both completed posters and live in-progress collection-wall previews.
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
    const rec = clearedMap[lv.def.levelId];
    const isCleared = Boolean(rec);
    const isGold = Boolean(rec && rec.perfect);
    ctx.save();
    if (isCleared) {
      ctx.fillStyle = isGold ? UI_COLORS.collage.cellGoldBg : UI_COLORS.collage.cellClearedBg;
      roundRectPath(ctx, x, y, cw, ch, 6);
      ctx.fill();
      if (isGold) {
        ctx.strokeStyle = UI_COLORS.collage.cellGoldBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      drawMiniArt(r, ctx, lv, x + 4, y + 3, cw - 8, ch - 16);
      ctx.font = fontSpec(count <= 12 ? 10 : 8.5, 'bold');
      drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 6, UI_COLORS.collage.cellLabelFill, UI_COLORS.collage.cellLabelStroke, 1.8);
    } else {
      // Cozy unlit picture frame slot waiting to be illuminated on the collection wall
      ctx.fillStyle = UI_COLORS.collage.cellLockedBg;
      roundRectPath(ctx, x, y, cw, ch, 6);
      ctx.fill();
      ctx.strokeStyle = UI_COLORS.collage.cellLockedDash;
      ctx.lineWidth = 1;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([3, 3]);
      roundRectPath(ctx, x + 3, y + 3, cw - 6, ch - 6, 4.5);
      ctx.stroke();
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
      if (r.atlas.has('icon_lock_wood')) {
        const lsz = Math.min(18, Math.round(cw * 0.28));
        ctx.globalAlpha = 0.65;
        r.atlas.drawSprite(ctx, 'icon_lock_wood', x + (cw - lsz) / 2, y + (ch - lsz) * 0.38, lsz, lsz);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = UI_COLORS.collage.cellLockedText;
      ctx.font = fontSpec(9.5, '900');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`第${lv.def.levelId}关`, x + cw / 2, y + ch - 6);
    }
    ctx.restore();
  }
}

/**
 * 09 Milestone Graduation Collage Poster & Live Collection Wall Modal (every 20 paintings).
 * Supports continuous horizontal inertia album swiping between milestone sets and
 * vertical momentum scrolling when compact viewports overflow.
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} _skin
 */
export function drawCollageOverlay(r, ctx, _skin) {
  r.hitBoxes = [];
  const sets = r.getCachedCollageSets();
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
    set ? set.title : '全家福画册',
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
      drawWoodBtn(r, ctx, tx, fy, tabW, tabH, tabText, 'switch_collage_page', {
        variant: tabVariant,
        fontSize: compactTabs ? 9.5 : (s.unlocked ? 10.5 : 9),
        payload: i
      });
    });
    fy += tabH + 8;
  }

  const canExport = Boolean(set && set.unlocked);
  const lockHintH = !canExport && set ? 16 : 0;
  const btnY = my + mh - 54;
  const dotsH = sets.length > 1 ? 14 : 0;
  const fh = Math.max(200, btnY - 8 - lockHintH - dotsH - fy);
  r.collageListRect = { x: fx, y: fy, w: fw, h: fh };

  ctx.save();
  ctx.fillStyle = UI_COLORS.surface.collageFelt;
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
    const ch = Math.max(64, Math.min(90, fitCh));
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
      ctx.fillStyle = rgba(UI_RGB.scrollThumbCollage, 0.24 + r.collageScroll.activeAlpha * 0.34);
      roundRectPath(ctx, fx + fw - 6.5, fy + 8 + thumb.thumbPos, 3.2, thumb.thumbLen, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.strokeStyle = UI_COLORS.collage.frameBorder;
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
        ? UI_COLORS.collage.dotActive
        : (sets[i].unlocked ? UI_COLORS.collage.dotUnlocked : UI_COLORS.collage.dotLocked);
      roundRectPath(ctx, cx - w / 2, dotY - h / 2, w, h, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  // Friendly progress nudge when viewing an incomplete milestone set
  if (!canExport && set) {
    const rem = Math.max(1, count - set.clearedCount);
    ctx.save();
    ctx.fillStyle = UI_COLORS.collage.nudgeText;
    ctx.font = fontSpec(9.8, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`再推倒 ${rem} 幅点亮整套即可保存海报`, r.logicalW / 2, btnY - 10);
    ctx.restore();
  }

  const halfW = (fw - 8) / 2;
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
 * Format collector date string `YYYY.MM.DD` using authoritative cloud date key when available.
 * @param {CanvasRenderer} r
 * @returns {string}
 */
function formatCollectorDate(r) {
  const key = r.getTodayDateKey();
  if (key && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return key.replace(/-/g, '.');
  }
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

/**
 * Generate an offscreen high-res Graduation Collage canvas for the active milestone set ready for saving to photo album.
 * Includes player collector signature, completion date, and vermilion studio seal stamp.
 * @param {CanvasRenderer} r
 * @returns {CanvasLike}
 */
export function renderCollageExportCanvas(r) {
  const sets = r.getCachedCollageSets();
  const set = sets[Math.max(0, Math.min(sets.length - 1, r.collagePageIndex))] || sets[0];
  const items = set ? set.levels : r.engine.levels;
  const count = items.length;
  const allGoldInSet = Boolean(set && set.goldCount >= count && count > 0);

  const W = 750;
  const H = 1000;
  const c = r.platform.createOffscreenCanvas(W, H);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  r.atlas.drawBgCover(ctx, W, H);
  drawBoardFrame(ctx, getSkinById('warm_wood'), 30, 48, W - 60, H - 96, 0.72, UI_COLORS.surface.parchment);
  r.atlas.drawSprite(ctx, 'awning_strip_red_cream', 54, 34, W - 108, 66);
  ctx.fillStyle = UI_COLORS.ink.primary;
  ctx.font = fontSpec(34, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`《推出一幅画》${set ? set.title : '全家福'}`, W / 2, 132);
  const subTxt = `最高连锁 ×${r.engine.save.data.globalBestChain} · ★ ${set ? set.goldCount : r.engine.save.countGoldFrames()}/${count} 完美金框`;
  drawRichText(r, ctx, subTxt, W / 2, 168, 20, UI_COLORS.ink.secondary, 'center');

  const fx = 66;
  const fy = 196;
  const fw = W - 132;
  const fh = 664;
  ctx.fillStyle = UI_COLORS.surface.collageFelt;
  roundRectPath(ctx, fx, fy, fw, fh, 20);
  ctx.fill();
  ctx.strokeStyle = UI_COLORS.collage.frameBorder;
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
    ctx.fillStyle = UI_COLORS.collage.exportCellBg;
    roundRectPath(ctx, x, y, cw, ch, 10);
    ctx.fill();
    const ax = x + 8;
    const ay = y + 6;
    const aw = cw - 16;
    const ah = ch - 28;
    drawMiniArtDirect(ctx, lv, ax, ay, aw, ah);
    const sub = Math.min((aw - 2) / lv.W, (ah - 2) / lv.H);
    if (sub >= 3) {
      const ox = ax + (aw - sub * lv.W) / 2;
      const oy = ay + (ah - sub * lv.H) / 2;
      const px = Array.from({ length: lv.W + 1 }, (_, k) => ox + k * sub);
      const py = Array.from({ length: lv.H + 1 }, (_, k) => oy + k * sub);
      drawArtSeams(ctx, lv.colors, lv.W, lv.H, px, py, Math.max(0.9, Math.min(1.8, sub * 0.12)));
    }
    ctx.font = fontSpec(count <= 12 ? 18 : 15, 'bold');
    drawOutlinedText(ctx, lv.def.name, x + cw / 2, y + ch - 11, UI_COLORS.collage.cellLabelFill, UI_COLORS.collage.cellLabelStroke, 2.8);
  }

  // Ceremonial collector signature & vermilion studio seal stamp at bottom of poster
  const footY = fy + fh + 38;
  const rawNick = (r.engine.save.data.profile && r.engine.save.data.profile.nickname || '').trim();
  const nick = rawNick ? rawNick.slice(0, 12) : '暖心画师';
  const dateStr = formatCollectorDate(r);

  ctx.save();
  ctx.fillStyle = UI_COLORS.collage.sigInk;
  ctx.font = fontSpec(20, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`画师：${nick}`, fx + 4, footY - 10);

  ctx.fillStyle = UI_COLORS.collage.sigSub;
  ctx.font = fontSpec(15, 'bold');
  ctx.fillText(`${dateStr} · 推出一幅画`, fx + 4, footY + 14);

  // Classic vermilion-red square collector seal stamp (rotated subtly -4 deg)
  const sealSz = 56;
  const sealCx = fx + fw - sealSz / 2 - 4;
  const sealCy = footY + 2;
  ctx.translate(sealCx, sealCy);
  ctx.rotate(-0.07);
  ctx.fillStyle = UI_COLORS.collage.sealBg;
  roundRectPath(ctx, -sealSz / 2, -sealSz / 2, sealSz, sealSz, 9);
  ctx.fill();
  ctx.strokeStyle = UI_COLORS.surface.parchment;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, -sealSz / 2 + 4.5, -sealSz / 2 + 4.5, sealSz - 9, sealSz - 9, 5.5);
  ctx.stroke();
  ctx.fillStyle = UI_COLORS.surface.parchment;
  ctx.font = fontSpec(18, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sealTop = allGoldInSet ? '完美' : '推出';
  const sealBot = allGoldInSet ? '金框' : '画室';
  ctx.fillText(sealTop, 0, -10.5);
  ctx.fillText(sealBot, 0, 11.5);
  ctx.restore();

  return c;
}
