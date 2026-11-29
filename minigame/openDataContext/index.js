// @ts-check
/**
 * WeChat Mini-Game Open Data Context (好友排行榜子域渲染脚本).
 * Runs inside WeChat's isolated openDataContext sandbox, renders friend cloud scores
 * onto `wx.getSharedCanvas()`, and responds to main-domain messages.
 */

const FALLBACK_STACK = '"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
let CUSTOM_FONT = '';
try {
  if (typeof wx !== 'undefined' && wx.loadFont) {
    CUSTOM_FONT = wx.loadFont('assets/game_font.ttf') || '';
  }
} catch {
  CUSTOM_FONT = '';
}
const FONT_STACK = CUSTOM_FONT ? `"${CUSTOM_FONT}", ${FALLBACK_STACK}` : FALLBACK_STACK;

/** @type {HTMLImageElement | null} */
let uiSheetImg = null;
let hasShownRank = false;
let hasLoadedOnce = false;
let fetchSeq = 0;

try {
  if (typeof wx !== 'undefined' && wx.createImage) {
    const img = wx.createImage();
    img.onload = () => {
      uiSheetImg = img;
      if (hasShownRank) drawFriends();
    };
    img.src = 'assets/ui_master_spritesheet.png';
  }
} catch {
  uiSheetImg = null;
}

/** @type {'progress' | 'chain'} */
let currentTab = 'progress';
let scrollOffset = 0;
let viewW = 300;
let viewH = 380;
let viewDpr = 2;
let totalLevels = 50;

/**
 * @typedef {{ nickname: string; avatarUrl: string; clearedCount: number; goldFrames: number; bestChain: number }} FriendRow
 */
/** @type {FriendRow[]} */
let cachedFriends = [];
/** @type {string} */
let statusMessage = '正在读取微信好友战绩...';

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Truncate single-line nickname cleanly with ellipsis so it never collides with right-hand metrics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxW
 * @returns {string}
 */
function fitSingleLine(ctx, text, maxW) {
  if (!text || ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * @param {WechatMinigame.UserGameData[]} list
 * @returns {FriendRow[]}
 */
function parseFriends(list) {
  return (list || []).map(item => {
    /** @type {Record<string, string>} */
    const map = {};
    for (const kv of item.KVDataList || []) {
      map[kv.key] = kv.value;
    }
    return {
      nickname: item.nickname || '微信好友',
      avatarUrl: item.avatarUrl || '',
      clearedCount: Number(map.cleared_count || 0) || 0,
      goldFrames: Number(map.gold_frames || 0) || 0,
      bestChain: Number(map.best_chain || 0) || 0
    };
  });
}

/** @type {Map<string, HTMLImageElement | null>} */
const avatarCache = new Map();

/**
 * @param {string} url
 * @returns {HTMLImageElement | null}
 */
function getAvatarImage(url) {
  if (!url || !wx.createImage) return null;
  if (avatarCache.has(url)) return avatarCache.get(url) || null;
  avatarCache.set(url, null);
  const img = wx.createImage();
  img.onload = () => {
    avatarCache.set(url, img);
    if (hasShownRank) drawFriends();
  };
  img.onerror = () => {
    avatarCache.set(url, null);
  };
  img.src = url;
  return null;
}

function drawFriends() {
  if (!wx.getSharedCanvas) return;
  const canvas = wx.getSharedCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // CRITICAL (WeChat Mini-Game iOS/Android):
  // sharedCanvas.width / .height can ONLY be resized from the main domain.
  // Never overwrite canvas.width/height here; instead map logical (viewW x viewH)
  // onto the actual backing pixel buffer so aspect ratio is ALWAYS 1:1 with zero clipping.
  const lw = Math.max(1, viewW);
  const lh = Math.max(1, viewH);
  const actualW = Math.max(1, canvas.width || Math.round(lw * viewDpr));
  const actualH = Math.max(1, canvas.height || Math.round(lh * viewDpr));
  const scaleX = actualW / lw;
  const scaleY = actualH / lh;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, actualW, actualH);
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  const sorted = [...cachedFriends].sort((a, b) => {
    if (currentTab === 'chain') {
      if (b.bestChain !== a.bestChain) return b.bestChain - a.bestChain;
      return b.clearedCount - a.clearedCount;
    }
    if (b.clearedCount !== a.clearedCount) return b.clearedCount - a.clearedCount;
    if (b.goldFrames !== a.goldFrames) return b.goldFrames - a.goldFrames;
    return b.bestChain - a.bestChain;
  });

  if (!sorted.length) {
    ctx.fillStyle = '#855a37';
    ctx.font = `13px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(statusMessage, lw / 2, lh / 2 - 12);
    if (hasLoadedOnce) {
      ctx.fillStyle = '#a07953';
      ctx.font = `10.5px ${FONT_STACK}`;
      ctx.fillText('点击下方「分享我的战绩」邀请好友一起来推画', lw / 2, lh / 2 + 12);
    }
    ctx.restore();
    return;
  }

  const rowH = 40;
  const gap = 5;
  const totalContentH = sorted.length * rowH + Math.max(0, sorted.length - 1) * gap;
  const maxScroll = Math.max(0, totalContentH - lh);
  scrollOffset = Math.max(0, Math.min(maxScroll, scrollOffset));
  const rowW = lw - (maxScroll > 0 ? 7 : 0);

  const medals = ['#f2b705', '#9aa7b8', '#d9823b'];
  const sheetReady = Boolean(uiSheetImg && uiSheetImg.width > 0 && uiSheetImg.height > 0);

  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i];
    const y = i * (rowH + gap) - scrollOffset;
    if (y + rowH < 0 || y > lh) continue;

    ctx.fillStyle = '#f4e6ce';
    roundRect(ctx, 0, y, rowW, rowH, 10);
    ctx.fill();
    ctx.strokeStyle = '#d6bc96';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const rcy = y + rowH / 2;

    // Rank badge (AI medals when loaded, matched to main-domain Global leaderboard sizing)
    if (i < 3 && sheetReady && uiSheetImg) {
      const mx = 104 + i * 96;
      ctx.drawImage(uiSheetImg, mx, 830, 76, 76, 8, rcy - 11, 22, 22);
    } else if (i < 3) {
      ctx.fillStyle = medals[i];
      ctx.beginPath();
      ctx.arc(19, rcy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `12px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), 19, rcy + 0.5);
    } else {
      ctx.fillStyle = '#805b3a';
      ctx.font = `12px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1), 19, rcy + 0.5);
    }

    // Real WeChat circular avatar with monogram fallback (iOS positive-dim guarded)
    const avImg = getAvatarImage(row.avatarUrl);
    if (avImg && avImg.width > 0 && avImg.height > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(46, rcy, 12, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avImg, 34, rcy - 12, 24, 24);
      ctx.restore();
      ctx.strokeStyle = '#5a351c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(46, rcy, 12, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#6db38b';
      ctx.beginPath();
      ctx.arc(46, rcy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `11px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.nickname.slice(0, 1) || '友', 46, rcy + 0.5);
      ctx.strokeStyle = '#5a351c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(46, rcy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Name (dynamically truncated to fit cleanly left of metrics)
    ctx.fillStyle = '#422714';
    ctx.font = `12px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const maxNameW = Math.max(64, rowW - 168);
    ctx.fillText(fitSingleLine(ctx, row.nickname, maxNameW), 64, rcy + 0.5);

    // Right metric (use AI star sprite instead of raw ★ text)
    const rightX = rowW - 10;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#3d2210';
    ctx.font = `12px ${FONT_STACK}`;
    if (currentTab === 'chain') {
      ctx.fillText(`最高 ×${row.bestChain} 连`, rightX, y + 14);
      ctx.fillStyle = '#855c39';
      ctx.font = `9.5px ${FONT_STACK}`;
      ctx.fillText(`${row.clearedCount}/${totalLevels} 画`, rightX, y + 29);
    } else {
      ctx.fillText(`${row.clearedCount}/${totalLevels} 画`, rightX, y + 14);
      ctx.fillStyle = '#b87e0c';
      ctx.font = `9.5px ${FONT_STACK}`;
      const metric = `${row.goldFrames} 金框 · ×${row.bestChain}连`;
      const mw = ctx.measureText(metric).width;
      ctx.fillText(metric, rightX, y + 29);
      if (sheetReady && uiSheetImg) {
        const starSz = 11;
        ctx.drawImage(uiSheetImg, 1492, 684, 64, 64, rightX - mw - starSz - 2, y + 29 - starSz / 2 - 0.5, starSz, starSz);
      }
    }
  }

  // Subtle vertical scrollbar matching main-domain global tabs
  if (maxScroll > 0) {
    const thumbH = Math.max(26, (lh / totalContentH) * lh);
    const thumbY = (scrollOffset / maxScroll) * (lh - thumbH);
    ctx.fillStyle = 'rgba(130, 92, 56, 0.34)';
    roundRect(ctx, lw - 4, thumbY, 3.5, thumbH, 2);
    ctx.fill();
  }

  ctx.restore();
}

function fetchAndDrawFriends() {
  const reqId = ++fetchSeq;
  if (!hasLoadedOnce) {
    statusMessage = '正在读取微信好友战绩...';
  }
  drawFriends();

  if (!wx.getFriendCloudStorage) {
    statusMessage = '当前环境不支持读取微信好友榜';
    hasLoadedOnce = true;
    drawFriends();
    return;
  }
  wx.getFriendCloudStorage({
    keyList: ['wxgame_score', 'cleared_count', 'gold_frames', 'best_chain'],
    success: res => {
      if (reqId !== fetchSeq) return;
      cachedFriends = parseFriends(res && res.data ? res.data : []);
      hasLoadedOnce = true;
      statusMessage = cachedFriends.length ? '' : '暂无已开玩的微信好友';
      drawFriends();
    },
    fail: () => {
      if (reqId !== fetchSeq) return;
      hasLoadedOnce = true;
      statusMessage = '暂未获取到好友排行数据';
      drawFriends();
    }
  });
}

if (typeof wx !== 'undefined' && wx.onMessage) {
  wx.onMessage(msg => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'SHOW_RANK') {
      currentTab = msg.tab === 'chain' ? 'chain' : 'progress';
      if (typeof msg.width === 'number' && msg.width > 0) viewW = msg.width;
      if (typeof msg.height === 'number' && msg.height > 0) viewH = msg.height;
      if (typeof msg.dpr === 'number' && msg.dpr > 0) viewDpr = msg.dpr;
      if (typeof msg.totalLevels === 'number' && msg.totalLevels > 0) totalLevels = msg.totalLevels;
      scrollOffset = 0;
      hasShownRank = true;
      fetchAndDrawFriends();
    } else if (msg.type === 'SCROLL' && typeof msg.deltaY === 'number') {
      scrollOffset += msg.deltaY;
      if (hasShownRank) drawFriends();
    } else if (msg.type === 'HIDE_RANK') {
      hasShownRank = false;
    }
  });
}
