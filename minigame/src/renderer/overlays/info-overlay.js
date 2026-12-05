// @ts-check
import { GAME_TITLE, GAME_VERSION, SKINS } from '../../core/constants.js';
import { roundRectPath } from '../domino-cache.js';
import { fontSpec } from '../ui-atlas.js';
import { UI_COLORS } from '../ui-tokens.js';
import { drawCircularAvatar, drawModalBackdrop, drawWoodBtn, fitSingleLine } from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * 10 Settings & Compliance Info Modal:
 * - WeChat Profile & CloudBase sync row (avatar + nickname + transparent native UserInfoButton anchor)
 * - BGM / SFX / Haptics toggles
 * - Gift Redeem Code row (server-verified via CloudBase `redeem_codes`)
 * - CADPA 8+ & Health Advice card
 * - Bottom actions (Feedback / Privacy / Confirm)
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} _skin
 */
export function drawInfoOverlay(r, ctx, _skin) {
  r.hitBoxes = [];
  const mx = 14;
  const mh = Math.min(r.logicalH - 58, 548);
  const my = Math.max(28, Math.round((r.logicalH - mh) * 0.48));
  const mw = r.logicalW - 28;
  const cloudSynced = Boolean(r.cloudSync && r.cloudSync.ready);
  drawModalBackdrop(
    r,
    ctx,
    '设置与关于',
    `${GAME_TITLE} v${GAME_VERSION} · ${cloudSynced ? '云端跨设备同步' : '原创休闲益智'}`,
    my,
    mh
  );

  const ix = mx + 16;
  const iw = mw - 32;
  const muted = r.engine.save.data.settings.muted;
  const bgmEnabled = r.engine.save.data.settings.bgmEnabled;
  const haptics = r.engine.save.data.settings.haptics;
  const profile = r.engine.save.data.profile;
  const hasProfile = Boolean(profile.nickname || profile.avatarUrl);

  // 1) WeChat Profile & Cloud Sync Row
  const profY = my + 74;
  const profH = 48;
  if (!r.atlas.drawNineSlice(ctx, 'card_rank_row_me', ix - 1, profY - 1, iw + 2, profH + 2, 0.35)) {
    ctx.fillStyle = UI_COLORS.surface.parchmentRowMe;
    roundRectPath(ctx, ix, profY, iw, profH, 10);
    ctx.fill();
  }
  const displayNick = profile.nickname || '未授权微信画师';
  drawCircularAvatar(
    r,
    ctx,
    ix + 24,
    profY + profH / 2,
    16,
    profile.avatarUrl,
    UI_COLORS.info.avatarFallback,
    displayNick.slice(0, 1) || '画'
  );

  const authBtnW = 72;
  const authBtnH = 28;
  const authBtnX = ix + iw - authBtnW - 8;
  const authBtnY = profY + (profH - authBtnH) / 2;

  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.primaryDark;
  ctx.font = fontSpec(12, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const maxNickW = Math.max(80, authBtnX - (ix + 48) - 6);
  ctx.fillText(fitSingleLine(ctx, displayNick, maxNickW), ix + 48, profY + 16);

  const statusDotCol = cloudSynced ? UI_COLORS.status.success : UI_COLORS.status.warning;
  ctx.fillStyle = statusDotCol;
  ctx.beginPath();
  ctx.arc(ix + 52, profY + 33, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = UI_COLORS.ink.caption;
  ctx.font = fontSpec(9.5, 'bold');
  const statusTxt = r.cloudSync ? r.cloudSync.getStatusLabel() : '本地存档模式';
  ctx.fillText(fitSingleLine(ctx, statusTxt, maxNickW - 10), ix + 59, profY + 33.5);
  ctx.restore();

  drawWoodBtn(r, ctx, authBtnX, authBtnY, authBtnW, authBtnH, hasProfile ? '更新头像' : '授权头像', 'auth_profile', {
    variant: hasProfile ? 'wood' : 'orange',
    fontSize: 10.5
  });
  r.userInfoRect = { x: authBtnX, y: authBtnY, w: authBtnW, h: authBtnH };

  // 2) Audio & Haptics Toggle Rows
  /**
   * @param {number} ry
   * @param {string} title
   * @param {string} sub
   * @param {boolean} isOn
   * @param {string} btnId
   */
  const drawToggleRow = (ry, title, sub, isOn, btnId) => {
    const rh = 38;
    if (!r.atlas.drawNineSlice(ctx, 'card_rank_row_normal', ix - 1, ry - 1, iw + 2, rh + 2, 0.35)) {
      ctx.fillStyle = UI_COLORS.surface.parchmentRowInfo;
      roundRectPath(ctx, ix, ry, iw, rh, 10);
      ctx.fill();
    }
    ctx.save();
    ctx.fillStyle = UI_COLORS.ink.primaryDark;
    ctx.font = fontSpec(11.5, '900');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, ix + 11, ry + 13);
    ctx.fillStyle = UI_COLORS.ink.body;
    ctx.font = fontSpec(9, 'bold');
    ctx.fillText(sub, ix + 11, ry + 27.5);
    ctx.restore();

    const tw = 44;
    const th = 23;
    const tx = ix + iw - tw - 10;
    const ty = ry + (rh - th) / 2;
    const sp = isOn ? 'toggle_on' : 'toggle_off';
    if (!r.atlas.drawSprite(ctx, sp, tx - 2, ty - 2, tw + 4, th + 4)) {
      ctx.fillStyle = isOn ? UI_COLORS.status.successToggle : UI_COLORS.status.toggleOff;
      roundRectPath(ctx, tx, ty, tw, th, 12);
      ctx.fill();
    }
    r.hitBoxes.push({ id: btnId, x: ix, y: ry, w: iw, h: rh });
  };

  drawToggleRow(
    my + 128,
    '微风画室背景音乐',
    muted ? '总音效已静音 · 点击可恢复音乐' : '木吉他、竖琴与风笛轻柔治愈长曲',
    bgmEnabled && !muted,
    'toggle_bgm'
  );
  drawToggleRow(my + 171, '治愈风铃与卡林巴音效', '开启后奏响 G 调木琴、风铃与水滴音效', !muted, 'toggle_mute');
  drawToggleRow(my + 214, '连锁推倒震动反馈', '开启后每次倒牌伴随细腻轻震动', haptics, 'toggle_haptics');

  // 3) Gift Redeem Code Row
  const rdY = my + 258;
  const rdH = 42;
  if (!r.atlas.drawNineSlice(ctx, 'card_rank_row_normal', ix - 1, rdY - 1, iw + 2, rdH + 2, 0.35)) {
    ctx.fillStyle = UI_COLORS.surface.parchmentRowInfo;
    roundRectPath(ctx, ix, rdY, iw, rdH, 10);
    ctx.fill();
  }
  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.primaryDark;
  ctx.font = fontSpec(11.5, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('礼包兑换码', ix + 11, rdY + 14.5);
  ctx.fillStyle = UI_COLORS.ink.body;
  ctx.font = fontSpec(9.2, 'bold');
  const redeemedAll = r.engine.save.data.unlockedSkins.length >= SKINS.length;
  ctx.fillText(redeemedAll ? '已解锁全部皮肤 · 仍可输入新兑换码' : '输入兑换码解锁限定皮肤与福利', ix + 11, rdY + 29.5);
  ctx.restore();

  const rdBtnW = 68;
  const rdBtnH = 28;
  drawWoodBtn(r, ctx, ix + iw - rdBtnW - 8, rdY + (rdH - rdBtnH) / 2, rdBtnW, rdBtnH, '去兑换', 'open_redeem', {
    variant: 'orange',
    fontSize: 11
  });

  // 4) CADPA 8+ & Health Advice Card
  const cy = my + 307;
  const fbY = my + mh - 56;
  const ch = Math.max(146, Math.min(164, fbY - 12 - cy));
  if (!r.atlas.drawNineSlice(ctx, 'card_parchment_panel', ix - 1, cy - 1, iw + 2, ch + 2, 0.35)) {
    ctx.fillStyle = UI_COLORS.surface.parchmentCard;
    roundRectPath(ctx, ix, cy, iw, ch, 12);
    ctx.fill();
  }

  if (!r.atlas.drawSprite(ctx, 'badge_cadpa_8plus', ix + 12, cy + 10, 34, 20)) {
    ctx.fillStyle = UI_COLORS.status.successBadge;
    roundRectPath(ctx, ix + 12, cy + 10, 32, 18, 4);
    ctx.fill();
  }

  ctx.save();
  ctx.fillStyle = UI_COLORS.ink.primaryDark;
  ctx.font = fontSpec(12, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('适龄提示：CADPA 8+', ix + 52, cy + 20);

  ctx.fillStyle = UI_COLORS.ink.complianceSub;
  ctx.font = fontSpec(9.5, 'bold');
  ctx.fillText('轻量像素益智解谜，无内购付费、无暴力内容。', ix + 12, cy + 39);

  ctx.strokeStyle = UI_COLORS.info.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ix + 12, cy + 50);
  ctx.lineTo(ix + iw - 12, cy + 50);
  ctx.stroke();

  ctx.fillStyle = UI_COLORS.ink.primaryDark;
  ctx.font = fontSpec(11.5, '900');
  ctx.textAlign = 'center';
  ctx.fillText('【健康游戏忠告】', ix + iw / 2, cy + 64);
  ctx.fillStyle = UI_COLORS.ink.complianceBody;
  ctx.font = fontSpec(10.5, 'bold');
  const lineStep = ch >= 158 ? 17.5 : 16;
  ['抵制不良游戏，拒绝盗版游戏。', '注意自我保护，谨防受骗上当。', '适度游戏益脑，沉迷游戏伤身。', '合理安排时间，享受健康生活。'].forEach((l, i) => {
    ctx.fillText(l, ix + iw / 2, cy + 83 + i * lineStep);
  });
  ctx.restore();

  // 5) Bottom action row (Feedback / Privacy / Close)
  const fbGap = 6;
  const fbW = Math.floor((iw - fbGap * 2) * 0.32);
  const okW = iw - fbW * 2 - fbGap * 2;
  drawWoodBtn(r, ctx, ix, fbY, fbW, 34, '意见反馈', 'open_feedback', { variant: 'wood', fontSize: 11.5 });
  r.feedbackRect = { x: ix, y: fbY, w: fbW, h: 34 };
  drawWoodBtn(r, ctx, ix + fbW + fbGap, fbY, fbW, 34, '隐私指引', 'open_privacy', { variant: 'wood', fontSize: 11.5 });
  drawWoodBtn(r, ctx, ix + fbW * 2 + fbGap * 2, fbY, okW, 34, '我知道了', 'close_overlay', { variant: 'orange', fontSize: 12.5 });
}
