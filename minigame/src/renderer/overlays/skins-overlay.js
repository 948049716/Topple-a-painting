// @ts-check
import { SKINS } from '../../core/constants.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { selectMascotFrame } from '../mascot-controller.js';
import { fontSpec } from '../ui-atlas.js';
import { drawMiniDominoIcon, drawModalBackdrop, drawWoodBtn } from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * 08 Skins & Sound Packs Modal.
 * Shows themed mini-board + mascot swatches and per-skin unlock flows:
 * - Default: 暖木绿呢
 * - Free Gift: 星海小鲸鱼 (免费领取)
 * - 3-Day Check-in: 粉樱猫猫屋 (今日签到 / 3-day stamps)
 * - Level Clear: 翠竹熊猫院 (通关第 30 关解锁)
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} _skin
 * @param {number} [nowMs=0]
 */
export function drawSkinsOverlay(r, ctx, _skin, nowMs = 0) {
  r.hitBoxes = [];
  const unlockedCount = r.engine.save.data.unlockedSkins.length;
  const activeId = r.engine.save.getActiveSkinId();
  const checkInCount = r.engine.save.getCheckInCount();
  const checkedToday = r.engine.save.hasCheckedInToday(r.getTodayDateKey());
  const clearedLevels = r.engine.save.data.clearedLevels;

  const mx = 14;
  const mh = Math.min(r.logicalH - 96, 494);
  const my = Math.max(54, Math.round((r.logicalH - mh) * 0.46));
  const mw = r.logicalW - 28;
  drawModalBackdrop(r, ctx, '骨牌皮肤与音色', `已收集 ${unlockedCount}/${SKINS.length} 套 · 换上喜欢的主题棋盘与治愈音色`, my, mh);

  const listX = mx + 15;
  const listY = my + 78;
  const listW = mw - 30;
  const listH = Math.max(180, my + mh - 14 - listY);
  r.skinsListRect = { x: listX, y: listY, w: listW, h: listH };

  const cardH = 88;
  const gap = 8;
  const padTop = 4;
  const padBot = 6;
  const totalContentH = padTop + padBot + SKINS.length * cardH + Math.max(0, SKINS.length - 1) * gap;
  const maxScrollY = Math.max(0, totalContentH - listH);
  r.skinsScroll.setBounds(maxScrollY);
  const scrollY = r.skinsScroll.offset;
  const cardW = listW - (maxScrollY > 0 ? 7 : 0);

  ctx.save();
  roundRectPath(ctx, listX - 2, listY - 2, listW + 4, listH + 4, 12);
  ctx.clip();

  let cy = listY + padTop - scrollY;

  for (const s of SKINS) {
    if (cy + cardH < listY - 6 || cy > listY + listH + 6) {
      cy += cardH + gap;
      continue;
    }
    const unlocked = r.engine.save.isSkinUnlocked(s.id);
    const isActive = activeId === s.id;
    const cardSp = isActive ? 'card_rank_row_me' : 'card_rank_row_normal';
    if (!r.atlas.drawNineSlice(ctx, cardSp, listX - 1, cy - 1, cardW + 2, cardH + 2, 0.35)) {
      ctx.fillStyle = isActive ? '#fff2d4' : '#f4e6ce';
      roundRectPath(ctx, listX, cy, cardW, cardH, 12);
      ctx.fill();
    }

    // Miniature themed board + mascot awning + hero domino swatch
    const sx = listX + 9;
    const sw = 62;
    const sh = 58;
    const sy = cy + 20;
    ctx.save();
    drawBoardFrame(ctx, s, sx, sy, sw, sh, 0.16);
    // Mini themed awning (exact natural aspect) + 1:1 living mini mascot perched cleanly on top
    if (s.id !== 'warm_wood' && r.atlas.has(s.awningSprite)) {
      const af = r.atlas.frames[s.awningSprite];
      const aw = sw + 4;
      const ah = Math.round(aw * (af.h / af.w));
      r.atlas.drawSprite(ctx, s.awningSprite, sx - 2, sy + 11 - ah, aw, ah);
      const idleIdx = selectMascotFrame(s.id, 'idle', nowMs);
      const mascotSp = r.atlas.has(`mascot_${s.id}_idle_${idleIdx}`)
        ? `mascot_${s.id}_idle_${idleIdx}`
        : `mascot_${s.id}_idle_0`;
      if (r.atlas.has(mascotSp)) {
        const msz = 23;
        const breath = Math.sin(nowMs * 0.003 + cy * 0.05) * 0.03;
        const mCx = sx + sw * (s.id === 'sakura_cat' ? 0.50 : 0.44);
        const mBaseY = sy + (s.id === 'bamboo_panda' ? 3 : 2);
        ctx.save();
        ctx.translate(mCx, mBaseY);
        ctx.scale(1 + breath, 1 - breath);
        r.atlas.drawSprite(ctx, mascotSp, -msz * 0.5, -msz * 0.96875, msz, msz);
        ctx.restore();
      }
    } else if (r.atlas.has(s.awningSprite)) {
      const af = r.atlas.frames[s.awningSprite];
      const aw = sw + 4;
      const ah = Math.round(aw * (af.h / af.w));
      r.atlas.drawSprite(ctx, s.awningSprite, sx - 2, sy + 10 - ah, aw, ah);
      // 4 subtle antique-brass corner pins matching the redesigned humble warm_wood frame
      const pins = [
        [sx + 4, sy + 11],
        [sx + sw - 4, sy + 11],
        [sx + 4, sy + sh - 4],
        [sx + sw - 4, sy + sh - 4]
      ];
      ctx.fillStyle = '#e5b864';
      ctx.strokeStyle = '#472112';
      ctx.lineWidth = 0.8;
      for (const [px, py] of pins) {
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (r.atlas.has('awning_strip_red_cream')) {
      r.atlas.drawSprite(ctx, 'awning_strip_red_cream', sx + 4, sy - 2, sw - 8, 10);
    }

    // Centered miniature normal domino of this skin
    const ds = 28;
    const dx = sx + (sw - ds) / 2;
    const dy = sy + 14 + (sh - 16 - ds) / 2;
    drawMiniDominoIcon(r, ctx, dx, dy, ds, '.', s);

    // Skin title & sound label
    const infoX = sx + sw + 10;
    ctx.fillStyle = '#422613';
    ctx.font = fontSpec(13.5, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.name, infoX, cy + 23);

    ctx.fillStyle = '#855c39';
    ctx.font = fontSpec(10, 'bold');
    ctx.fillText(`音色：${s.soundName}`, infoX, cy + 43);

    // Unlock status / progress row
    if (unlocked) {
      const doneLabel = s.unlockType === 'default'
        ? '✓ 默认已拥有'
        : (s.unlockType === 'free_gift'
          ? '✓ 免费福利已领取'
          : (s.unlockType === 'checkin'
            ? (checkInCount >= s.unlockTarget ? '✓ 签到满 3 天已解锁' : '✓ 已通过兑换码解锁')
            : (clearedLevels[s.unlockTarget] ? `✓ 通关第 ${s.unlockTarget} 关已解锁` : '✓ 已通过兑换码解锁')));
      ctx.fillStyle = '#3f8f4d';
      ctx.font = fontSpec(10, 'bold');
      ctx.fillText(doneLabel, infoX, cy + 64);
    } else if (s.unlockType === 'free_gift') {
      ctx.fillStyle = '#d45a0a';
      ctx.font = fontSpec(10, 'bold');
      ctx.fillText('限时福利 · 直接免费送', infoX, cy + 64);
    } else if (s.unlockType === 'checkin') {
      const shown = Math.min(s.unlockTarget, checkInCount);
      const label = `签到 ${shown}/${s.unlockTarget} 天`;
      ctx.fillStyle = '#b86c14';
      ctx.font = fontSpec(10, 'bold');
      ctx.fillText(label, infoX, cy + 64);
      const labelW = ctx.measureText(label).width;
      // 3 mini check-in stamp dots right beside the label
      for (let d = 0; d < s.unlockTarget; d++) {
        const dotX = infoX + labelW + 10 + d * 14;
        const dotY = cy + 64;
        const done = d < shown;
        ctx.fillStyle = done ? '#52b362' : '#e6d4b5';
        ctx.strokeStyle = done ? '#2c6e37' : '#a8895e';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (done) {
          ctx.fillStyle = '#fff';
          ctx.font = fontSpec(7.5, '900');
          ctx.textAlign = 'center';
          ctx.fillText('✓', dotX, dotY + 0.5);
          ctx.textAlign = 'left';
        }
      }
    } else {
      ctx.fillStyle = '#b86c14';
      ctx.font = fontSpec(10, 'bold');
      ctx.fillText(`通关第 ${s.unlockTarget} 关解锁`, infoX, cy + 64);
    }
    ctx.restore();

    // Right action button (only register clickable hitBox inside visible list viewport)
    const bw = 74;
    const bh = 32;
    const bx = listX + cardW - bw - 8;
    const by = cy + (cardH - bh) / 2;
    const prevHitCount = r.hitBoxes.length;
    if (unlocked) {
      drawWoodBtn(r, ctx, bx, by, bw, bh, isActive ? '使用中' : '使用', 'equip_skin', {
        variant: isActive ? 'green' : 'orange',
        disabled: isActive,
        fontSize: 11,
        payload: s.id
      });
    } else if (s.unlockType === 'free_gift') {
      drawWoodBtn(r, ctx, bx, by, bw, bh, '免费领取', 'claim_free_skin', {
        variant: 'orange',
        redDot: true,
        fontSize: 11,
        payload: s.id
      });
    } else if (s.unlockType === 'checkin') {
      drawWoodBtn(r, ctx, bx, by, bw, bh, checkedToday ? '明日再来' : '今日签到', 'checkin_skin', {
        variant: checkedToday ? 'wood' : 'orange',
        redDot: !checkedToday,
        fontSize: 11,
        payload: s.id
      });
    } else {
      drawWoodBtn(r, ctx, bx, by, bw, bh, '去闯关', 'goto_skin_level', {
        variant: 'wood',
        fontSize: 11,
        payload: s.unlockTarget
      });
    }
    if (r.hitBoxes.length > prevHitCount) {
      const hb = r.hitBoxes[r.hitBoxes.length - 1];
      const top = Math.max(listY, hb.y);
      const bot = Math.min(listY + listH, hb.y + hb.h);
      if (bot <= top + 4) {
        r.hitBoxes.pop();
      } else {
        hb.y = top;
        hb.h = bot - top;
      }
    }
    cy += cardH + gap;
  }

  if (maxScrollY > 0) {
    const thumb = r.skinsScroll.getThumbMetrics(listH, totalContentH, listH);
    ctx.fillStyle = `rgba(130, 92, 56, ${(0.28 + r.skinsScroll.activeAlpha * 0.34).toFixed(3)})`;
    roundRectPath(ctx, listX + listW - 4, listY + thumb.thumbPos, 3.5, thumb.thumbLen, 2);
    ctx.fill();
  }
  ctx.restore();
}
