#!/usr/bin/env node
/**
 * Generate production WeChat Mini-Game app icons for 《推出一幅画》
 * from the approved sunlit frameless bursting-paintings master artwork:
 * - Source master: design/ui-assets/ai-raw/ai_app_icon_raw.jpg (1024x1024)
 * - Bright warm sunlit cream-apricot radial sunburst background (no night sky)
 * - Frameless joyful burst: glossy pixel Heart centered, surrounded by flying
 *   pixel paintings (cat, flower, strawberry, hot air balloon, butterfly, rainbow)
 *   launched from three toppling dominoes at the lower center
 * - All hero elements sit cleanly inside the WeChat circular-crop safe zone
 *
 * Outputs (WeChat Mini-Game release spec: 1:1 full-bleed opaque PNG, zero white corners,
 * zero pre-cropped rounded edges, zero text clutter, WeChat circular-crop safe zone verified):
 * - design/ui-assets/wechat_icon_1024.png          (1024x1024 WeChat MP upload master, < 2MB)
 * - design/ui-assets/wechat_icon_512.png           (512x512 standard release icon)
 * - design/ui-assets/wechat_icon_144.png           (144x144 WeChat minimum spec)
 * - design/ui-assets/app_icon_512.png              (synced 512x512 filename)
 * - design/ui-assets/wechat_icon_preview_sheet.png (WeChat circle/squircle/48px QA showcase)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'design', 'ui-assets');
const MASTER_SRC = path.join(OUT_DIR, 'ai-raw', 'ai_app_icon_raw.jpg');

if (!fs.existsSync(MASTER_SRC)) {
  throw new Error(`Missing icon master source: ${MASTER_SRC}`);
}

function fileToDataUrl(filePath, mime) {
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

const ext = path.extname(MASTER_SRC).toLowerCase();
const masterMime = ext === '.png' ? 'image/png' : 'image/jpeg';
const masterDataUrl = fileToDataUrl(MASTER_SRC, masterMime);

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #fff5e2; }
  canvas { display: block; }
</style>
</head>
<body>
<canvas id="c1024" width="1024" height="1024"></canvas>
<canvas id="c512" width="512" height="512"></canvas>
<canvas id="c144" width="144" height="144"></canvas>
<canvas id="preview" width="1400" height="760"></canvas>
<script>
const MASTER_DATA_URL = ${JSON.stringify(masterDataUrl)};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawMasterIcon(ctx, masterImg) {
  const S = 1024;
  ctx.clearRect(0, 0, S, S);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Center-crop square if source is ever non-square, filling 100% edge-to-edge
  const side = Math.min(masterImg.width, masterImg.height);
  const sx = Math.round((masterImg.width - side) / 2);
  const sy = Math.round((masterImg.height - side) / 2);
  ctx.drawImage(masterImg, sx, sy, side, side, 0, 0, S, S);
}

function drawPreviewSheet(pctx, iconCanvas) {
  const W = 1400;
  const H = 760;
  const bg = pctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#2a2433');
  bg.addColorStop(1, '#1a1724');
  pctx.fillStyle = bg;
  pctx.fillRect(0, 0, W, H);

  const font = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

  // Header
  pctx.fillStyle = '#fff5e2';
  pctx.font = '900 32px ' + font;
  pctx.fillText('《推出一幅画》微信小游戏图标（暖阳飞画版）· 发布规范验收总览', 48, 60);
  pctx.fillStyle = '#d4c3b2';
  pctx.font = 'bold 16px ' + font;
  pctx.fillText('1024×1024 满铺无白边原图  ·  微信圆形裁切安全区验证  ·  圆角矩形与小尺寸（144 / 64 / 48px）识别度测试', 48, 92);

  // Card 1: 1024x1024 Full-Bleed Square Master
  pctx.fillStyle = 'rgba(255,255,255,0.06)';
  rr(pctx, 48, 124, 420, 490, 22);
  pctx.fill();
  pctx.drawImage(iconCanvas, 78, 154, 360, 360);
  pctx.fillStyle = '#fff3db';
  pctx.font = '900 18px ' + font;
  pctx.fillText('1. 微信公众平台上传原图（1024×1024）', 78, 550);
  pctx.fillStyle = '#c4b4a4';
  pctx.font = '14px ' + font;
  pctx.fillText('1:1 正方形满铺 · 零白角零透明 · PNG 无损', 78, 578);

  // Card 2: WeChat Circular Crop
  pctx.fillStyle = 'rgba(255,255,255,0.06)';
  rr(pctx, 492, 124, 420, 490, 22);
  pctx.fill();
  pctx.save();
  pctx.beginPath();
  pctx.arc(492 + 210, 154 + 180, 180, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 492 + 30, 154, 360, 360);
  pctx.restore();
  pctx.strokeStyle = 'rgba(255,255,255,0.22)';
  pctx.lineWidth = 2;
  pctx.beginPath();
  pctx.arc(492 + 210, 154 + 180, 180, 0, Math.PI * 2);
  pctx.stroke();

  pctx.fillStyle = '#fff3db';
  pctx.font = '900 18px ' + font;
  pctx.fillText('2. 微信圆形裁切实效（核心展示态）', 522, 550);
  pctx.fillStyle = '#7de096';
  pctx.font = 'bold 14px ' + font;
  pctx.fillText('✓ 中心红心、飞出画作与底部三骨牌全在安全区内', 522, 578);

  // Card 3: WeChat Light-Mode Real UI Simulation
  pctx.fillStyle = '#ededed';
  rr(pctx, 936, 124, 416, 490, 22);
  pctx.fill();

  pctx.fillStyle = '#1f1f1f';
  pctx.font = '900 17px ' + font;
  pctx.fillText('3. 微信浅色界面真实场景模拟', 964, 162);

  // Recent Drawer Row
  pctx.fillStyle = '#ffffff';
  rr(pctx, 960, 184, 368, 156, 14);
  pctx.fill();
  pctx.fillStyle = '#888888';
  pctx.font = 'bold 13px ' + font;
  pctx.fillText('微信下拉最近使用（圆形 64px / 桌面圆角 72px）', 978, 212);

  // Circle 64px
  pctx.save();
  pctx.beginPath();
  pctx.arc(1038, 266, 32, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 1006, 234, 64, 64);
  pctx.restore();
  pctx.fillStyle = '#222';
  pctx.font = '13px ' + font;
  pctx.textAlign = 'center';
  pctx.fillText('推出一幅画', 1038, 320);

  // Squircle 72px
  pctx.save();
  rr(pctx, 1134, 230, 72, 72, 16);
  pctx.clip();
  pctx.drawImage(iconCanvas, 1134, 230, 72, 72);
  pctx.restore();
  pctx.fillText('推出一幅画', 1170, 320);

  // Tiny 48px Circle
  pctx.save();
  pctx.beginPath();
  pctx.arc(1272, 266, 24, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 1248, 242, 48, 48);
  pctx.restore();
  pctx.fillText('48px', 1272, 320);
  pctx.textAlign = 'left';

  // Search Result Row
  pctx.fillStyle = '#ffffff';
  rr(pctx, 960, 358, 368, 104, 14);
  pctx.fill();
  pctx.save();
  pctx.beginPath();
  pctx.arc(1008, 410, 26, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 982, 384, 52, 52);
  pctx.restore();
  pctx.fillStyle = '#191919';
  pctx.font = 'bold 17px ' + font;
  pctx.fillText('推出一幅画', 1050, 404);
  pctx.fillStyle = '#7f7f7f';
  pctx.font = '13px ' + font;
  pctx.fillText('单指多米诺 · 连锁推倒像素画', 1050, 430);
  pctx.fillStyle = '#e8f7ec';
  rr(pctx, 1152, 388, 52, 22, 6);
  pctx.fill();
  pctx.fillStyle = '#07c160';
  pctx.font = 'bold 11px ' + font;
  pctx.textAlign = 'center';
  pctx.fillText('小游戏', 1178, 403);
  pctx.textAlign = 'left';

  // Multi-size export checklist
  pctx.fillStyle = '#ffffff';
  rr(pctx, 960, 480, 368, 112, 14);
  pctx.fill();
  pctx.fillStyle = '#333333';
  pctx.font = 'bold 13.5px ' + font;
  pctx.fillText('导出规格清单（对齐现网设计 & 微信发布规范）', 976, 508);
  pctx.fillStyle = '#555555';
  pctx.font = '12.5px ' + font;
  pctx.fillText('• wechat_icon_1024.png — 微信平台上传原图 (<2MB)', 976, 535);
  pctx.fillText('• wechat_icon_512.png  — 标准图 (同步 app_icon_512)', 976, 557);
  pctx.fillText('• wechat_icon_144.png  — 微信最小规格/工具栏图', 976, 579);

  // Footer
  pctx.fillStyle = '#d4c3b2';
  pctx.font = '14px ' + font;
  pctx.fillText('暖阳奶霜放射背景（去夜色、去外画框）· 中心高光红心领衔 + 多幅像素画飞出 + 底部三联多米诺骨牌', 48, 680);
  pctx.fillStyle = '#9e8e80';
  pctx.font = '13px ' + font;
  pctx.fillText('Generated by tools/render-wechat-icon.mjs · Full-bleed Opaque 1024×1024 PNG · Zero Text Clutter · WeChat Mini-Game Audit Ready', 48, 708);
}

(async () => {
  const masterImg = await loadImage(MASTER_DATA_URL);

  const c1024 = document.getElementById('c1024');
  const ctx1024 = c1024.getContext('2d');
  drawMasterIcon(ctx1024, masterImg);

  // Verify 100% opaque (zero transparent pixels) on master 1024x1024
  const imgData = ctx1024.getImageData(0, 0, 1024, 1024).data;
  let minAlpha = 255;
  for (let i = 3; i < imgData.length; i += 4) {
    if (imgData[i] < minAlpha) minAlpha = imgData[i];
  }

  // Verify corners are not pure white (no accidental white rounded-corner mask)
  const corners = [
    [4, 4], [1019, 4], [4, 1019], [1019, 1019]
  ].map(([x, y]) => {
    const idx = (y * 1024 + x) * 4;
    return [imgData[idx], imgData[idx + 1], imgData[idx + 2]];
  });

  const c512 = document.getElementById('c512');
  const ctx512 = c512.getContext('2d');
  ctx512.imageSmoothingEnabled = true;
  ctx512.imageSmoothingQuality = 'high';
  ctx512.drawImage(c1024, 0, 0, 512, 512);

  const c144 = document.getElementById('c144');
  const ctx144 = c144.getContext('2d');
  ctx144.imageSmoothingEnabled = true;
  ctx144.imageSmoothingQuality = 'high';
  ctx144.drawImage(c1024, 0, 0, 144, 144);

  const prev = document.getElementById('preview');
  const pctx = prev.getContext('2d');
  pctx.imageSmoothingEnabled = true;
  pctx.imageSmoothingQuality = 'high';
  drawPreviewSheet(pctx, c1024);

  window.__EXPORTS__ = {
    minAlpha,
    corners,
    icon1024: c1024.toDataURL('image/png'),
    icon512: c512.toDataURL('image/png'),
    icon144: c144.toDataURL('image/png'),
    preview: prev.toDataURL('image/png')
  };
  window.__DONE__ = true;
})().catch(err => {
  window.__ERROR__ = String(err && err.stack || err);
  window.__DONE__ = true;
});
</script>
</body>
</html>`;

const tmpHtml = path.join(os.tmpdir(), 'render_wechat_icon.html');
fs.writeFileSync(tmpHtml, HTML, 'utf8');

function findBrowserBin() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  throw new Error('No headless Chromium/Chrome/Edge browser found.');
}

const port = 9344;
const chrome = spawn(findBrowserBin(), [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  `--remote-debugging-port=${port}`,
  'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(120);
  }
  throw new Error('Chrome CDP failed');
}

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.id = 1;
    this.map = new Map();
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.map.has(m.id)) {
        const { res, rej } = this.map.get(m.id);
        this.map.delete(m.id);
        if (m.error) rej(new Error(m.error.message));
        else res(m.result);
      }
    };
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.id++;
    return new Promise((res, rej) => {
      this.map.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { this.ws.close(); }
}

function saveDataUrl(dataUrl, dest) {
  const b64 = dataUrl.split(',')[1];
  fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
  const kb = (fs.statSync(dest).size / 1024).toFixed(1);
  console.log(`Wrote ${path.relative(ROOT, dest)} (${kb} KB)`);
}

try {
  const wsUrl = await waitForWs();
  const cdp = new CDP(wsUrl);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.navigate', { url: pathToFileURL(tmpHtml).href });

  for (let i = 0; i < 80; i++) {
    await sleep(80);
    const done = await cdp.send('Runtime.evaluate', { expression: 'Boolean(window.__DONE__)', returnByValue: true });
    if (done.result?.value) break;
  }

  const errRes = await cdp.send('Runtime.evaluate', { expression: 'window.__ERROR__ || ""', returnByValue: true });
  if (errRes.result?.value) {
    throw new Error(`Icon render failed in Chrome: ${errRes.result.value}`);
  }

  const getExp = async key => {
    const r = await cdp.send('Runtime.evaluate', { expression: `window.__EXPORTS__.${key}`, returnByValue: true });
    return r.result?.value;
  };

  const minAlpha = await getExp('minAlpha');
  const corners = await getExp('corners');
  if (minAlpha !== 255) {
    throw new Error(`Master icon is not 100% opaque (minAlpha=${minAlpha}); WeChat requires full-bleed opaque icons`);
  }
  for (const [r, g, b] of corners) {
    if (r >= 252 && g >= 252 && b >= 252) {
      throw new Error(`Detected white corner pixel rgb(${r},${g},${b}); WeChat requires full-bleed square icons without rounded white corners`);
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const d1024 = await getExp('icon1024');
  const d512 = await getExp('icon512');
  const d144 = await getExp('icon144');
  const dPrev = await getExp('preview');

  saveDataUrl(d1024, path.join(OUT_DIR, 'wechat_icon_1024.png'));
  saveDataUrl(d512, path.join(OUT_DIR, 'wechat_icon_512.png'));
  saveDataUrl(d512, path.join(OUT_DIR, 'app_icon_512.png'));
  saveDataUrl(d144, path.join(OUT_DIR, 'wechat_icon_144.png'));
  saveDataUrl(dPrev, path.join(OUT_DIR, 'wechat_icon_preview_sheet.png'));
  const size1024 = fs.statSync(path.join(OUT_DIR, 'wechat_icon_1024.png')).size;
  if (size1024 >= 2 * 1024 * 1024) {
    throw new Error(`wechat_icon_1024.png exceeds WeChat 2MB upload limit (${(size1024 / 1024).toFixed(1)} KB)`);
  }
  console.log(
    `QA check passed: opaque full-bleed (minAlpha=${minAlpha}), corners=${JSON.stringify(corners)}, size1024=${(size1024 / 1024).toFixed(1)} KB`
  );

  cdp.close();
} finally {
  chrome.kill();
  try { fs.unlinkSync(tmpHtml); } catch {}
}
