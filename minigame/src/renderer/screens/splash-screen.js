// @ts-check
import { GAME_TITLE, GAME_VERSION } from '../../core/constants.js';
import { roundRectPath } from '../domino-cache.js';
import { drawOutlinedText, fontSpec } from '../ui-atlas.js';
import { UI_COLORS, UI_MOTION } from '../ui-tokens.js';
import { drawMiniArt } from '../ui-widgets.js';

/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

export const SPLASH_DURATION_MS = UI_MOTION.splashDurationMs;

// =========================================================================
// SCREEN 01: STARTUP SHOWCASE SPLASH (Heart Hero + Bursting Flying Paintings)
// =========================================================================
/**
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} nowMs
 */
export function drawSplashScreen(r, ctx, nowMs) {
  const safeTop = Math.max(8, Math.round(r.vp.safeTop / r.scale));
  const safeBot = Math.max(8, Math.round(r.vp.safeBottom / r.scale));
  const elapsed = r.splashStartMs >= 0 ? Math.max(0, nowMs - r.splashStartMs) : 520;
  const progress = r.splashStartMs >= 0
    ? Math.min(1, Math.max(0.18, elapsed / SPLASH_DURATION_MS))
    : 0.78;

  // Smooth outward flying-burst progress (already 74% expanded on frame 1, gliding out to 100%)
  const burstRaw = Math.min(1, elapsed / 720);
  const burstT = 0.74 + 0.26 * (1 - Math.pow(1 - burstRaw, 3));
  const cx = r.logicalW / 2;

  // Adaptive vertical anchors across both compact (640px) and tall iPhone (780-844px) screens
  const titleY = Math.max(safeTop + 52, Math.round(r.logicalH * 0.135));
  const barY = r.logicalH - safeBot - 102;
  const heroCy = Math.round((titleY + 52 + barY - 22) * 0.5);

  // -----------------------------------------------------------------------
  // 1) HERO CENTER AURA + FLYING-OUT PAINTINGS BURSTING FROM BEHIND "爱心"
  // -----------------------------------------------------------------------
  // Soft warm layered starlight glow behind center artwork (zero shadowBlur / radialGradient)
  ctx.save();
  for (const ring of [
    { rad: 158, col: UI_COLORS.splash.auraOuter },
    { rad: 120, col: UI_COLORS.splash.auraMid },
    { rad: 86, col: UI_COLORS.splash.auraInner }
  ]) {
    ctx.fillStyle = ring.col;
    ctx.beginPath();
    ctx.arc(cx, heroCy, ring.rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6 vibrant pixel paintings soaring freely outward toward & past the screen edges (no connecting lines!)
  const flyers = [
    { lvIdx: 0, dx: -136, dy: -128, w: 80, h: 88, rot: -20, phase: 0.4 }, // 小花 (top-left)
    { lvIdx: 4, dx: 138, dy: -124, w: 82, h: 90, rot: 19, phase: 1.5 }, // 蝴蝶 (top-right)
    { lvIdx: 3, dx: -168, dy: 2, w: 84, h: 92, rot: -14, phase: 2.3 }, // 小猫 (bursting out left edge)
    { lvIdx: 6, dx: 168, dy: 6, w: 84, h: 92, rot: 15, phase: 3.1 }, // 草莓 (bursting out right edge)
    { lvIdx: 9, dx: -126, dy: 132, w: 80, h: 88, rot: -16, phase: 4.2 }, // 热气球 (bottom-left)
    { lvIdx: 14, dx: 128, dy: 128, w: 82, h: 90, rot: 16, phase: 5.0 } // 彩虹云 (bottom-right)
  ];

  // Render each flying painting card cleanly with soft ambient drop shadow
  for (const f of flyers) {
    const lv = r.engine.levels[f.lvIdx] || r.engine.levels[0];
    const bob = Math.sin(nowMs * 0.0022 + f.phase) * 3.5;
    const fx = cx + f.dx * burstT;
    const fy = heroCy + f.dy * burstT + bob;
    const sc = 0.88 + 0.12 * burstT;

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(((f.rot + Math.sin(nowMs * 0.0018 + f.phase) * 1.4) * Math.PI) / 180);
    ctx.scale(sc, sc);

    const cw = f.w;
    const ch = f.h;
    ctx.fillStyle = UI_COLORS.splash.flyerShadow;
    roundRectPath(ctx, -cw / 2 + 2, -ch / 2 + 6, cw, ch, 12);
    ctx.fill();
    const sp = r.atlas.has('card_level_cleared') ? 'card_level_cleared' : 'card_level_gold';
    if (!r.atlas.drawSprite(ctx, sp, -cw / 2, -ch / 2, cw, ch)) {
      ctx.fillStyle = UI_COLORS.splash.flyerFallback;
      roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 10);
      ctx.fill();
    }
    drawMiniArt(r, ctx, lv, -cw / 2 + 10, -ch / 2 + 10, cw - 20, ch - 30);
    ctx.fillStyle = UI_COLORS.splash.flyerInk;
    ctx.font = fontSpec(9.5, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(lv.def.name, 0, ch / 2 - 7);
    ctx.restore();
  }

  // -----------------------------------------------------------------------
  // 2) CENTRAL HERO MASTERPIECE: "爱心" (Level 2) IN GLEAMING GOLD FRAME
  // -----------------------------------------------------------------------
  const heartLv = r.engine.levels[1] || r.engine.levels[0];
  const heroBob = Math.sin(nowMs * 0.0026) * 3.5;
  const hw = 148;
  const hh = 160;

  ctx.save();
  ctx.translate(cx, heroCy + heroBob);
  ctx.rotate((Math.sin(nowMs * 0.0015) * 1.4 * Math.PI) / 180);

  // Warm soft shadow cushion behind hero gold frame
  ctx.fillStyle = UI_COLORS.splash.heroShadow;
  roundRectPath(ctx, -hw / 2 + 3, -hh / 2 + 9, hw, hh, 18);
  ctx.fill();

  if (!r.atlas.drawSprite(ctx, 'card_level_gold', -hw / 2, -hh / 2, hw, hh)) {
    ctx.fillStyle = UI_COLORS.splash.heroGoldFallback;
    roundRectPath(ctx, -hw / 2, -hh / 2, hw, hh, 16);
    ctx.fill();
    ctx.fillStyle = UI_COLORS.splash.heroFeltFallback;
    roundRectPath(ctx, -hw / 2 + 12, -hh / 2 + 12, hw - 24, hh - 46, 10);
    ctx.fill();
  }

  // Big crisp HD "爱心" painting centered inside the golden hero frame
  drawMiniArt(r, ctx, heartLv, -hw / 2 + 16, -hh / 2 + 15, hw - 32, hh - 52);

  // Gleaming AI gold star crest at top-right corner of the hero Heart frame
  r.atlas.drawSprite(ctx, 'icon_star_gold', hw / 2 - 22, -hh / 2 - 6, 26, 26);

  // Hero painting nameplate centered cleanly inside the bottom gilded ribbon
  ctx.fillStyle = UI_COLORS.splash.heroInk;
  ctx.font = fontSpec(13.5, '900');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(heartLv.def.name, 0, hh / 2 - 20);
  ctx.restore();

  // Twinkling starlight sprites & warm sparkle motes around the bursting collage
  const stars = [
    { x: cx - 84, y: heroCy - 72, sz: 16, ph: 0.2 },
    { x: cx + 88, y: heroCy - 66, sz: 14, ph: 1.7 },
    { x: cx - 88, y: heroCy + 64, sz: 13, ph: 2.9 },
    { x: cx + 84, y: heroCy + 68, sz: 15, ph: 4.1 }
  ];
  for (const st of stars) {
    const pulse = 0.85 + 0.18 * Math.sin(nowMs * 0.004 + st.ph);
    const sz = st.sz * pulse;
    r.atlas.drawSprite(ctx, 'icon_star_gold', st.x - sz / 2, st.y - sz / 2, sz, sz);
  }

  // -----------------------------------------------------------------------
  // 3) TOP FLOATING STORYBOOK GAME TITLE (NO WOODEN PLANK BACKGROUND!)
  // -----------------------------------------------------------------------
  const titleChars = Array.from(GAME_TITLE); // ['推','出','一','幅','画']
  const charStep = 44;
  const totalTitleW = (titleChars.length - 1) * charStep;
  const tilts = [-4.5, 3.0, -2.0, 3.2, -3.5];
  const yOffs = [2, -3, 1, -2.5, 2];

  // Soft glowing starlight ribbon behind floating title
  ctx.save();
  ctx.fillStyle = UI_COLORS.splash.titleRibbon;
  roundRectPath(ctx, cx - 122, titleY - 26, 244, 52, 26);
  ctx.fill();
  ctx.restore();

  // Playful bouncing sculpted 3D rounded fairytale characters
  for (let i = 0; i < titleChars.length; i++) {
    const ch = titleChars[i];
    const tx = cx - totalTitleW / 2 + i * charStep;
    const ty = titleY + yOffs[i] + Math.sin(nowMs * 0.003 + i * 0.7) * 1.8;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate((tilts[i] * Math.PI) / 180);
    ctx.font = fontSpec(38, '900');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Extruded warm 3D drop shadow
    ctx.fillStyle = UI_COLORS.splash.titleExtrude;
    ctx.strokeStyle = UI_COLORS.splash.titleExtrude;
    ctx.lineWidth = 8.5;
    ctx.strokeText(ch, 0, 4);
    ctx.fillText(ch, 0, 4);

    // Rich chocolate-amber outer contour
    ctx.strokeStyle = UI_COLORS.splash.titleContour;
    ctx.lineWidth = 7.2;
    ctx.strokeText(ch, 0, 0);

    // Luscious warm cream-to-honey-gold vertical gradient fill
    const tg = ctx.createLinearGradient(0, -18, 0, 18);
    tg.addColorStop(0.0, UI_COLORS.splash.titleGrad0);
    tg.addColorStop(0.45, UI_COLORS.splash.titleGrad1);
    tg.addColorStop(1.0, UI_COLORS.splash.titleGrad2);
    ctx.fillStyle = tg;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }

  // Flanking mini stars beside title
  r.atlas.drawSprite(ctx, 'icon_star_gold', cx - 126, titleY - 12, 18, 18);
  r.atlas.drawSprite(ctx, 'icon_star_gold', cx + 108, titleY - 12, 18, 18);

  // Translucent midnight frosted pill subtitle (clean, airy, zero heavy wood sign)
  const subW = 176;
  const subH = 24;
  const subY = titleY + 38;
  ctx.save();
  ctx.fillStyle = UI_COLORS.splash.subBg;
  roundRectPath(ctx, cx - subW / 2, subY - subH / 2, subW, subH, 12);
  ctx.fill();
  ctx.strokeStyle = UI_COLORS.splash.subBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  ctx.font = fontSpec(11, 'bold');
  drawOutlinedText(ctx, '单指多米诺 · 连锁像素画', cx, subY + 0.5, UI_COLORS.splash.subText, UI_COLORS.splash.subStroke, 2.2);

  // -----------------------------------------------------------------------
  // 4) BOTTOM LOADING BAR + CLEAN 2-LINE HEALTH GAME ADVICE + VERSION CAPTION
  // -----------------------------------------------------------------------
  const barX = 56;
  const barW = r.logicalW - 112;
  const barH = 18;
  if (!r.atlas.drawNineSlice(ctx, 'progress_bar_track', barX, barY, barW, barH, 0.4)) {
    ctx.fillStyle = UI_COLORS.progress.splashTrackFallback;
    roundRectPath(ctx, barX, barY, barW, barH, 9);
    ctx.fill();
  }
  const fillW = Math.max(16, Math.round((barW - 8) * progress));
  if (!r.atlas.drawNineSlice(ctx, 'progress_bar_fill', barX + 4, barY + 3, fillW, barH - 6, 0.35)) {
    ctx.fillStyle = UI_COLORS.progress.splashFillFallback;
    roundRectPath(ctx, barX + 4, barY + 3, fillW, barH - 6, 6);
    ctx.fill();
  }

  ctx.font = fontSpec(11, 'bold');
  drawOutlinedText(ctx, `正在摆放骨牌与颜料... ${Math.round(progress * 100)}%`, cx, barY + 29, UI_COLORS.splash.loadingText, UI_COLORS.splash.loadingStroke, 2.6);

  const adviceY1 = r.logicalH - safeBot - 39;
  const adviceY2 = r.logicalH - safeBot - 26;
  ctx.save();
  ctx.globalAlpha = 0.84;
  ctx.font = fontSpec(8.8, 'bold');
  drawOutlinedText(
    ctx,
    '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。',
    cx,
    adviceY1,
    UI_COLORS.splash.adviceText,
    UI_COLORS.ink.nightStroke,
    2.0,
    'center'
  );
  drawOutlinedText(
    ctx,
    '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
    cx,
    adviceY2,
    UI_COLORS.splash.adviceText,
    UI_COLORS.ink.nightStroke,
    2.0,
    'center'
  );
  ctx.globalAlpha = 0.68;
  ctx.font = fontSpec(8.8, 'bold');
  drawOutlinedText(ctx, `v${GAME_VERSION} · 点击屏幕直接进入`, cx, r.logicalH - safeBot - 10, UI_COLORS.ink.inverseFooter, UI_COLORS.ink.nightStroke, 2.0);
  ctx.restore();

  r.hitBoxes.push({ id: 'skip_splash', x: 0, y: 0, w: r.logicalW, h: r.logicalH });
}
