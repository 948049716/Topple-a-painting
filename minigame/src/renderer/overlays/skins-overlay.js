// @ts-check
import { FeatureFlags, SKINS } from '../../core/constants.js';
import { drawBoardFrame } from '../board-decor.js';
import { roundRectPath } from '../domino-cache.js';
import { selectMascotFrame } from '../mascot-controller.js';
import { fontSpec } from '../ui-atlas.js';
import { UI_COLORS, UI_RGB, rgba } from '../ui-tokens.js';
import { drawMiniDominoIcon, drawModalBackdrop, drawWoodBtn } from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * 08 Skins & Sound Packs Modal.
 * Shows themed mini-board + 3-domino complete preview (normal / turn / split) + live mascot & tap-to-audition sound:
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
  const trial = r.engine.save.data.skinTrial;
  const checkInCount = r.engine.save.getCheckInCount();
  const checkedToday = r.engine.save.hasCheckedInToday(r.getTodayDateKey());
  const clearedLevels = r.engine.save.data.clearedLevels;

  const mx = 14;
  const mh = Math.min(r.logicalH - 96, 502);
  const my = Math.max(54, Math.round((r.logicalH - mh) * 0.46));
  const mw = r.logicalW - 28;
  drawModalBackdrop(r, ctx, '骨牌皮肤与音色', `已收集 ${unlockedCount}/${SKINS.length} 套 · 点画框试音 · 换上喜欢的棋盘与音色`, my, mh);

  const listX = mx + 15;
  const listY = my + 78;
  const listW = mw - 30;
  const listH = Math.max(180, my + mh - 14 - listY);
  r.skinsListRect = { x: listX, y: listY, w: listW, h: listH };

  const cardH = 92;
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
    const isTrialActive = Boolean(!unlocked && trial && trial.skinId === s.id && trial.remainingLevels > 0);
    const isActive = activeId === s.id;
    const isAuditioning = Boolean(
      r.skinPreviewAnim &&
      r.skinPreviewAnim.skinId === s.id &&
      nowMs >= r.skinPreviewAnim.startMs &&
      nowMs < r.skinPreviewAnim.untilMs
    );
    const audT = isAuditioning
      ? Math.max(0, Math.min(1, (nowMs - r.skinPreviewAnim.startMs) / Math.max(1, r.skinPreviewAnim.untilMs - r.skinPreviewAnim.startMs)))
      : 0;
    const swatchPressed = typeof r.isHitPressed === 'function' && r.isHitPressed('preview_skin_sound', s.id);

    const cardSp = isActive ? 'card_rank_row_me' : 'card_rank_row_normal';
    if (!r.atlas.drawNineSlice(ctx, cardSp, listX - 1, cy - 1, cardW + 2, cardH + 2, 0.35)) {
      ctx.fillStyle = isActive ? UI_COLORS.surface.parchmentSkinActive : UI_COLORS.surface.parchmentRow;
      roundRectPath(ctx, listX, cy, cardW, cardH, 12);
      ctx.fill();
    }

    // Miniature themed board + mascot awning + complete 3-domino preview (normal / turn / split)
    const sx = listX + 8;
    const sw = 78;
    const sh = 62;
    const sy = cy + 20 + (swatchPressed ? 1.2 : 0);
    ctx.save();
    drawBoardFrame(ctx, s, sx, sy, sw, sh, 0.16);

    // Audition golden highlight pulse around the preview board while playing timbre
    if (isAuditioning) {
      ctx.save();
      ctx.strokeStyle = rgba(UI_RGB.auditionGold, 0.88 * (1 - audT * 0.7));
      ctx.lineWidth = 2.4;
      roundRectPath(ctx, sx - 1.5, sy - 1.5, sw + 3, sh + 3, 10);
      ctx.stroke();
      ctx.restore();
    }

    // Mini themed awning (exact natural aspect) + 1:1 living mini mascot perched cleanly on top
    if (s.id !== 'warm_wood' && r.atlas.has(s.awningSprite)) {
      const af = r.atlas.frames[s.awningSprite];
      const aw = sw + 4;
      const ah = Math.round(aw * (af.h / af.w));
      r.atlas.drawSprite(ctx, s.awningSprite, sx - 2, sy + 11 - ah, aw, ah);
      const pose = isAuditioning ? 'pet' : 'idle';
      const frameIdx = selectMascotFrame(s.id, pose, nowMs);
      const mascotSp = r.atlas.has(`mascot_${s.id}_${pose}_${frameIdx}`)
        ? `mascot_${s.id}_${pose}_${frameIdx}`
        : `mascot_${s.id}_idle_0`;
      if (r.atlas.has(mascotSp)) {
        const msz = 23;
        const hopOffset = isAuditioning ? Math.sin(audT * Math.PI) * 5.5 : 0;
        const breath = Math.sin(nowMs * 0.003 + cy * 0.05) * 0.03;
        const mCx = sx + sw * (s.id === 'sakura_cat' ? 0.50 : 0.45);
        const mBaseY = sy + (s.id === 'bamboo_panda' ? 3 : 2) - hopOffset;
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
      ctx.fillStyle = UI_COLORS.wood.brassPinSmall;
      ctx.strokeStyle = UI_COLORS.wood.brassStroke;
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

    // Complete 3-domino side-by-side preview (normal '.', turn '>', split '+')
    const ds = 18.5;
    const dGap = 2;
    const trioW = ds * 3 + dGap * 2;
    const startDx = sx + (sw - trioW) / 2;
    const baseDy = sy + 17;
    /** @type {readonly ('.' | '>' | '+')[]} */
    const trio = ['.', '>', '+'];
    for (let ti = 0; ti < trio.length; ti++) {
      // Gentle wave bounce across the 3 dominoes during sound audition
      const notePhase = isAuditioning ? Math.max(0, Math.min(1, (audT - ti * 0.14) / 0.36)) : 0;
      const bounceY = (isAuditioning && notePhase > 0 && notePhase < 1) ? -Math.sin(notePhase * Math.PI) * 3.5 : 0;
      drawMiniDominoIcon(r, ctx, startDx + ti * (ds + dGap), baseDy + bounceY, ds, trio[ti], s);
    }

    // Compact bottom-center "试音" pill with crisp vector soundwave bars (zero Unicode tofu risk)
    const pillW = 38;
    const pillH = 13;
    const pillX = sx + (sw - pillW) / 2;
    const pillY = sy + sh - pillH - 4;
    ctx.fillStyle = isAuditioning ? UI_COLORS.skins.auditionActiveBg : UI_COLORS.skins.auditionIdleBg;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 6.5);
    ctx.fill();
    ctx.fillStyle = UI_COLORS.skins.auditionText;
    const barHeights = isAuditioning
      ? [3.5 + Math.sin(audT * 18) * 1.5, 6.2, 4.2 + Math.cos(audT * 18) * 1.5]
      : [3.2, 5.6, 3.8];
    for (let bi = 0; bi < 3; bi++) {
      const bhBar = barHeights[bi];
      ctx.fillRect(pillX + 6 + bi * 2.5, pillY + (pillH - bhBar) * 0.5, 1.5, bhBar);
    }
    ctx.font = fontSpec(8, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('试音', pillX + 15, pillY + pillH / 2 + 0.5);

    // Register clipped audition hit-box over the preview board
    const swTop = Math.max(listY, cy + 4);
    const swBot = Math.min(listY + listH, cy + cardH - 4);
    if (swBot > swTop + 6) {
      r.hitBoxes.push({
        id: 'preview_skin_sound',
        x: sx - 2,
        y: swTop,
        w: sw + 4,
        h: swBot - swTop,
        payload: s.id
      });
    }

    // Skin title & sound label
    const infoX = sx + sw + 9;
    ctx.fillStyle = UI_COLORS.ink.primaryDark;
    ctx.font = fontSpec(13, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.name, infoX, cy + 23);

    ctx.fillStyle = UI_COLORS.ink.body;
    ctx.font = fontSpec(9.8, 'bold');
    ctx.fillText(`音色：${s.soundName}`, infoX, cy + 44);

    // Unlock status / progress row
    if (isTrialActive && trial) {
      ctx.fillStyle = UI_COLORS.status.warningHighlight;
      ctx.font = fontSpec(9.8, '900');
      ctx.fillText(`试用中 · 试用剩 ${trial.remainingLevels} 关`, infoX, cy + 66);
    } else if (unlocked) {
      const doneLabel = s.unlockType === 'default'
        ? '✓ 默认已拥有'
        : (s.unlockType === 'free_gift'
          ? '✓ 免费福利已领取'
          : (s.unlockType === 'checkin'
            ? (checkInCount >= s.unlockTarget ? '✓ 签到满 3 天已解锁' : '✓ 已通过兑换码解锁')
            : (clearedLevels[s.unlockTarget] ? `✓ 通关第 ${s.unlockTarget} 关已解锁` : '✓ 已通过兑换码解锁')));
      ctx.fillStyle = UI_COLORS.status.successText;
      ctx.font = fontSpec(9.8, 'bold');
      ctx.fillText(doneLabel, infoX, cy + 66);
    } else if (s.unlockType === 'free_gift') {
      ctx.fillStyle = UI_COLORS.status.warningHighlight;
      ctx.font = fontSpec(9.8, 'bold');
      ctx.fillText('限时福利 · 直接免费送', infoX, cy + 66);
    } else if (s.unlockType === 'checkin') {
      const shown = Math.min(s.unlockTarget, checkInCount);
      const label = `签到 ${shown}/${s.unlockTarget} 天`;
      ctx.fillStyle = UI_COLORS.status.warningMuted;
      ctx.font = fontSpec(9.8, 'bold');
      ctx.fillText(label, infoX, cy + 66);
      const labelW = ctx.measureText(label).width;
      // 3 mini check-in stamp dots right beside the label
      for (let d = 0; d < s.unlockTarget; d++) {
        const dotX = infoX + labelW + 9 + d * 13;
        const dotY = cy + 66;
        const done = d < shown;
        ctx.fillStyle = done ? UI_COLORS.status.successStamp : UI_COLORS.skins.stampTodoBg;
        ctx.strokeStyle = done ? UI_COLORS.status.successStampBorder : UI_COLORS.skins.stampTodoBorder;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (done) {
          ctx.fillStyle = UI_COLORS.ink.inverseShort;
          ctx.font = fontSpec(7, '900');
          ctx.textAlign = 'center';
          ctx.fillText('✓', dotX, dotY + 0.5);
          ctx.textAlign = 'left';
        }
      }
    } else {
      ctx.fillStyle = UI_COLORS.status.warningMuted;
      ctx.font = fontSpec(9.8, 'bold');
      ctx.fillText(`通关第 ${s.unlockTarget} 关解锁`, infoX, cy + 66);
    }
    ctx.restore();

    // Right action button(s) clipped cleanly to visible list viewport
    const bw = 72;
    const bx = listX + cardW - bw - 7;
    const showTrialBtn = Boolean(FeatureFlags.adEnabled && !unlocked && !isTrialActive && s.unlockType !== 'free_gift');
    const bh = showTrialBtn ? 28 : 32;
    const by = showTrialBtn ? (cy + 14) : (cy + (cardH - bh) / 2);

    const clipLastHit = prevCount => {
      if (r.hitBoxes.length <= prevCount) return;
      const hb = r.hitBoxes[r.hitBoxes.length - 1];
      const top = Math.max(listY, hb.y);
      const bot = Math.min(listY + listH, hb.y + hb.h);
      if (bot <= top + 4) {
        r.hitBoxes.pop();
      } else {
        hb.y = top;
        hb.h = bot - top;
      }
    };

    const prevHitCount = r.hitBoxes.length;
    if (unlocked || isTrialActive) {
      drawWoodBtn(r, ctx, bx, by, bw, bh, isTrialActive ? '试用中' : (isActive ? '使用中' : '使用'), 'equip_skin', {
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
        fontSize: 10.5,
        payload: s.id
      });
    } else {
      drawWoodBtn(r, ctx, bx, by, bw, bh, '去闯关', 'goto_skin_level', {
        variant: 'wood',
        fontSize: 11,
        payload: s.unlockTarget
      });
    }
    clipLastHit(prevHitCount);

    // Optional A3 rewarded-ad skin trial CTA when traffic-master ads are enabled
    if (showTrialBtn) {
      const prev2 = r.hitBoxes.length;
      drawWoodBtn(r, ctx, bx, by + bh + 6, bw, 26, '试用', 'trial_skin', {
        variant: 'orange',
        iconSprite: 'icon_play',
        fontSize: 10.5,
        payload: s.id
      });
      clipLastHit(prev2);
    }

    cy += cardH + gap;
  }

  if (maxScrollY > 0) {
    const thumb = r.skinsScroll.getThumbMetrics(listH, totalContentH, listH);
    ctx.fillStyle = rgba(UI_RGB.scrollThumbModal, 0.28 + r.skinsScroll.activeAlpha * 0.34);
    roundRectPath(ctx, listX + listW - 4, listY + thumb.thumbPos, 3.5, thumb.thumbLen, 2);
    ctx.fill();
  }
  ctx.restore();
}
