// @ts-check
import { buildLeaderboard } from '../../core/leaderboard.js';
import { roundRectPath } from '../domino-cache.js';
import { fontSpec } from '../ui-atlas.js';
import { UI_COLORS, UI_RGB, rgba } from '../ui-tokens.js';
import {
  drawCircularAvatar,
  drawModalBackdrop,
  drawRichText,
  drawWoodBtn,
  fitSingleLine
} from '../ui-widgets.js';

/** @typedef {import('../../../../types/domain.d.ts').LeaderboardTab} LeaderboardTab */
/** @typedef {import('../../../../types/domain.d.ts').SkinDef} SkinDef */
/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */

/**
 * @param {CanvasRenderer} r
 * @returns {boolean}
 */
export function hasWeChatFriendsRank(r) {
  return Boolean(r.platform.getOpenDataCanvas && r.platform.getOpenDataCanvas());
}

/**
 * Compute canonical leaderboard modal & list viewport coordinates (single source of truth
 * shared by openLeaderboard, resize, and drawLeaderboardOverlay).
 * @param {CanvasRenderer} r
 */
export function computeLeaderboardLayout(r) {
  const mx = 14;
  const my = 56;
  const mw = r.logicalW - 28;
  const mh = r.logicalH - 94;
  const tabY = my + 78;
  const tabH = 29;
  const shareH = 38;
  const shareY = my + mh - 16 - shareH;
  const myCardH = 46;
  const myCardY = shareY - 8 - myCardH;
  const listX = mx + 16;
  const listY = tabY + tabH + 10;
  const listW = mw - 32;
  const listH = Math.max(120, myCardY - 10 - listY);
  return { mx, my, mw, mh, tabY, tabH, shareH, shareY, myCardH, myCardY, listX, listY, listW, listH };
}

/**
 * Resize WeChat's OpenDataContext `sharedCanvas` from the MAIN domain (the only domain
 * permitted by WeChat Mini-Game runtime to change sharedCanvas.width / .height).
 * @param {CanvasRenderer} r
 * @param {{ w: number; h: number }} rect
 * @returns {{ resized: boolean; dpr: number }}
 */
export function syncOpenDataCanvasSize(r, rect) {
  const dpr = Math.min(2, Math.max(1, r.vp.dpr * r.scale));
  const shared = r.platform.getOpenDataCanvas ? r.platform.getOpenDataCanvas() : null;
  if (!shared) return { resized: false, dpr };
  const targetW = Math.max(1, Math.round(rect.w * dpr));
  const targetH = Math.max(1, Math.round(rect.h * dpr));
  if (shared.width !== targetW || shared.height !== targetH) {
    shared.width = targetW;
    shared.height = targetH;
    return { resized: true, dpr };
  }
  return { resized: false, dpr };
}

/**
 * Post current viewport & level count to WeChat openDataContext after syncing sharedCanvas size.
 * @param {CanvasRenderer} r
 */
export function postOpenDataShowRank(r) {
  if (!r.platform.postOpenDataMessage) return;
  const layout = computeLeaderboardLayout(r);
  r.rankListRect = { x: layout.listX, y: layout.listY, w: layout.listW, h: layout.listH };
  const { dpr } = syncOpenDataCanvasSize(r, r.rankListRect);
  r.platform.postOpenDataMessage({
    type: 'SHOW_RANK',
    tab: 'progress',
    width: r.rankListRect.w,
    height: r.rankListRect.h,
    dpr,
    totalLevels: r.engine.levels.length
  });
}

/**
 * @param {CanvasRenderer} r
 * @param {LeaderboardTab} [tab]
 */
export function openLeaderboard(r, tab) {
  if (tab) r.rankTab = tab;
  if (r.rankTab === 'friends' && !hasWeChatFriendsRank(r)) {
    r.rankTab = 'progress';
  }
  const layout = computeLeaderboardLayout(r);
  r.rankListRect = { x: layout.listX, y: layout.listY, w: layout.listW, h: layout.listH };
  r.rankScroll.jumpTo(0);
  r.rankScrollY = 0;
  r.friendsScroll.setBounds(1e6);
  r.friendsScroll.jumpTo(5e5);
  r.overlay = 'leaderboard';
  if (r.rankTab === 'friends') {
    postOpenDataShowRank(r);
  }
}

/**
 * @param {CanvasRenderer} r
 * @param {number} deltaY
 */
export function scrollLeaderboard(r, deltaY) {
  if (r.overlay !== 'leaderboard') return;
  if (r.rankTab === 'friends' && r.platform.postOpenDataMessage) {
    r.platform.postOpenDataMessage({ type: 'SCROLL', deltaY });
    return;
  }
  r.rankScroll.setBounds(r.rankMaxScrollY);
  r.rankScroll.scrollByImmediate(deltaY);
  r.rankScrollY = r.rankScroll.offset;
}

/**
 * 07 Leaderboard Modal (Global CloudBase Progress/Chain + WeChat Friends OpenDataContext).
 * @param {CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {SkinDef} _skin
 */
export function drawLeaderboardOverlay(r, ctx, _skin) {
  r.hitBoxes = [];
  const hasFriends = hasWeChatFriendsRank(r);
  const activeTab = (r.rankTab === 'friends' && !hasFriends) ? 'progress' : r.rankTab;
  const rankKey = activeTab === 'chain' ? 'chain' : 'progress';
  const cloudData = r.cloudSync ? r.cloudSync.getLeaderboardData(rankKey) : null;
  const isLoadingCloud = Boolean(r.cloudSync && !cloudData && r.cloudSync.isLeaderboardLoading(rankKey));
  const rankData = buildLeaderboard(r.engine.save, rankKey, cloudData);

  const layout = computeLeaderboardLayout(r);
  const { mx, my, mw, mh, tabY, tabH, shareH, shareY, myCardH, myCardY, listX, listY, listW, listH } = layout;
  r.rankListRect = { x: listX, y: listY, w: listW, h: listH };

  const totalLevels = r.engine.levels.length;
  const cleared = r.engine.save.countCleared();
  const bestChain = r.engine.save.data.globalBestChain;
  const subtitle = activeTab === 'friends'
    ? '微信好友实时成绩（过关自动同步云端）'
    : (isLoadingCloud
      ? `全服实时排行 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`
      : (rankData.isCloud
        ? `全服实时排行 · 第 ${rankData.myEntry.rank} 名 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`
        : `当前排第 ${rankData.myEntry.rank} 名 · ${cleared}/${totalLevels} 画 · 最高连 ×${bestChain}`));
  drawModalBackdrop(r, ctx, '画师排行榜', subtitle, my, mh);

  // Tab strip
  const tabPad = 16;
  const tabGap = 6;
  /** @type {{ id: LeaderboardTab; label: string }[]} */
  const tabs = hasFriends
    ? [
        { id: 'progress', label: '全服通关' },
        { id: 'chain', label: '全服连锁' },
        { id: 'friends', label: '微信好友' }
      ]
    : [
        { id: 'progress', label: '通关画师榜' },
        { id: 'chain', label: '最强连锁榜' }
      ];
  const tabW = (mw - tabPad * 2 - (tabs.length - 1) * tabGap) / tabs.length;
  tabs.forEach((t, i) => {
    const tx = mx + tabPad + i * (tabW + tabGap);
    drawWoodBtn(r, ctx, tx, tabY, tabW, tabH, t.label, 'switch_rank_tab', {
      variant: activeTab === t.id ? 'orange' : 'wood',
      fontSize: 11,
      payload: t.id
    });
  });

  if (activeTab === 'friends' && hasFriends) {
    // If viewport resized while open, re-sync main-domain sharedCanvas size & notify openDataContext
    const { resized } = syncOpenDataCanvasSize(r, r.rankListRect);
    if (resized) {
      postOpenDataShowRank(r);
    }
    const shared = r.platform.getOpenDataCanvas ? r.platform.getOpenDataCanvas() : null;
    ctx.save();
    // Match modal parchment backdrop so each friend card stands out cleanly like Global tabs
    ctx.fillStyle = UI_COLORS.surface.parchment;
    roundRectPath(ctx, listX, listY, listW, listH, 10);
    ctx.fill();
    if (shared && shared.width > 0 && shared.height > 0) {
      roundRectPath(ctx, listX, listY, listW, listH, 10);
      ctx.clip();
      ctx.drawImage(/** @type {CanvasImageSource} */ (/** @type {unknown} */ (shared)), listX, listY, listW, listH);
    }
    ctx.restore();
  } else if (isLoadingCloud) {
    // Calm cloud-loading state — NEVER flash fake MASTER_BENCHMARKS before CloudBase responds
    r.rankMaxScrollY = 0;
    r.rankScroll.setBounds(0);
    r.rankScroll.jumpTo(0);
    r.rankScrollY = 0;
    ctx.save();
    ctx.fillStyle = UI_COLORS.surface.parchment;
    roundRectPath(ctx, listX, listY, listW, listH, 10);
    ctx.fill();
    ctx.fillStyle = UI_COLORS.ink.bodyWarm;
    ctx.font = fontSpec(13, 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('正在读取全服排行榜...', listX + listW / 2, listY + listH / 2 - 10);
    ctx.fillStyle = UI_COLORS.ink.muted;
    ctx.font = fontSpec(10.5, 'bold');
    ctx.fillText('实时同步画师战绩中，请稍候', listX + listW / 2, listY + listH / 2 + 12);
    ctx.restore();
  } else {
    const rowH = 40;
    const rowGap = 5;
    const totalContentH = rankData.entries.length * rowH + Math.max(0, rankData.entries.length - 1) * rowGap;
    r.rankMaxScrollY = Math.max(0, totalContentH - listH);
    r.rankScroll.setBounds(r.rankMaxScrollY);
    r.rankScrollY = r.rankScroll.offset;

    ctx.save();
    roundRectPath(ctx, listX, listY, listW, listH, 10);
    ctx.clip();

    for (let i = 0; i < rankData.entries.length; i++) {
      const entry = rankData.entries[i];
      const ry = listY + i * (rowH + rowGap) - r.rankScrollY;
      if (ry + rowH < listY || ry > listY + listH) continue;

      const rowW = listW - (r.rankMaxScrollY > 0 ? 7 : 0);
      const rowSp = entry.isMe ? 'card_rank_row_me' : 'card_rank_row_normal';
      if (!r.atlas.drawNineSlice(ctx, rowSp, listX - 1, ry - 1, rowW + 2, rowH + 2, 0.35)) {
        ctx.fillStyle = entry.isMe ? UI_COLORS.surface.parchmentRowMe : UI_COLORS.surface.parchmentRow;
        roundRectPath(ctx, listX, ry, rowW, rowH, 10);
        ctx.fill();
        ctx.strokeStyle = entry.isMe ? UI_COLORS.leaderboard.rowMeBorder : UI_COLORS.leaderboard.rowNormalBorder;
        ctx.lineWidth = entry.isMe ? 1.8 : 1;
        ctx.stroke();
      }

      const rx = listX + 19;
      const rcy = ry + rowH / 2;
      if (entry.rank <= 3) {
        const mSp = `medal_rank_${entry.rank}`;
        if (!r.atlas.drawSprite(ctx, mSp, rx - 11, rcy - 11, 22, 22)) {
          ctx.fillStyle = UI_COLORS.leaderboard.medalGoldFallback;
          ctx.beginPath();
          ctx.arc(rx, rcy, 10, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = entry.isMe ? UI_COLORS.leaderboard.rankMeInk : UI_COLORS.leaderboard.rankNormalInk;
        ctx.font = fontSpec(12, '900');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(entry.rank), rx, rcy + 0.5);
      }

      // Painter circular avatar (real WeChat portrait or colored initial medallion)
      drawCircularAvatar(r, ctx, listX + 46, rcy, 12, entry.avatarUrl, entry.avatarColor, entry.avatarLabel);

      ctx.fillStyle = entry.isMe ? UI_COLORS.leaderboard.nameMeInk : UI_COLORS.ink.primarySoft;
      ctx.font = fontSpec(12, '900');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const maxNameW = Math.max(70, rowW - 168);
      ctx.fillText(fitSingleLine(ctx, entry.name, maxNameW), listX + 64, rcy + 0.5);

      const rightX = listX + rowW - 10;
      ctx.textAlign = 'right';
      if (activeTab === 'chain') {
        ctx.fillStyle = UI_COLORS.leaderboard.rankMeInk;
        ctx.font = fontSpec(12, '900');
        ctx.fillText(`最高 ×${entry.bestChain} 连`, rightX, ry + 14);
        drawRichText(r, ctx, `${entry.clearedCount}/${totalLevels} 画 · ★ ${entry.goldFrames}`, rightX, ry + 29, 9.5, UI_COLORS.ink.body, 'right');
      } else {
        ctx.fillStyle = UI_COLORS.ink.primaryDeep;
        ctx.font = fontSpec(12, '900');
        ctx.fillText(`${entry.clearedCount}/${totalLevels} 画`, rightX, ry + 14);
        drawRichText(r, ctx, `★ ${entry.goldFrames} 金框 · ×${entry.bestChain}连`, rightX, ry + 29, 9.5, UI_COLORS.leaderboard.goldStatInk, 'right');
      }
    }

    if (r.rankMaxScrollY > 0) {
      const thumb = r.rankScroll.getThumbMetrics(listH, totalContentH, listH);
      ctx.fillStyle = rgba(UI_RGB.scrollThumbModal, 0.28 + r.rankScroll.activeAlpha * 0.34);
      roundRectPath(ctx, listX + listW - 4, listY + thumb.thumbPos, 3.5, thumb.thumbLen, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Pinned My-Rank golden bar
  ctx.save();
  ctx.fillStyle = UI_COLORS.leaderboard.myBarBg;
  ctx.strokeStyle = UI_COLORS.leaderboard.myBarBorder;
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, listX, myCardY, listW, myCardH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = UI_COLORS.ink.myBarTitle;
  ctx.font = fontSpec(12, '900');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isLoadingCloud ? '我的排名：读取中...' : `我的排名：第 ${rankData.myEntry.rank} 名`,
    listX + 10,
    myCardY + 15
  );

  drawRichText(
    r,
    ctx,
    `${rankData.myEntry.clearedCount}/${totalLevels} 画 · ★ ${rankData.myEntry.goldFrames} · ×${rankData.myEntry.bestChain}连`,
    listX + listW - 10,
    myCardY + 15,
    11,
    UI_COLORS.leaderboard.myBarValue,
    'right',
    { weight: '900' }
  );

  ctx.fillStyle = UI_COLORS.leaderboard.myBarHint;
  ctx.font = fontSpec(10, 'bold');
  ctx.textAlign = 'left';
  const myHint = isLoadingCloud ? '正在同步全服最新排名...' : rankData.nextTargetHint;
  ctx.fillText(fitSingleLine(ctx, myHint, listW - 20), listX + 10, myCardY + 32);
  ctx.restore();

  drawWoodBtn(r, ctx, listX, shareY, listW, shareH, '分享我的战绩', 'share_rank', { variant: 'orange', fontSize: 13 });
}
