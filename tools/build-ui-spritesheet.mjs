import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS_DIR = path.join(ROOT, 'design', 'ui-assets');
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const SHEET_W = 1600;
const SHEET_H = 1560;

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>Master UI Spritesheet Builder</title></head>
<body style="margin:0;background:transparent;">
<script>
const FONT = '"Noto Sans CJK SC", "PingFang SC", "WenQuanYi Zen Hei", sans-serif';
const PAL = {
  R: { top: '#f26158', bot: '#d43f37', lip: '#b32d26', out: '#6b201b' },
  O: { top: '#ffa03b', bot: '#f27f1d', lip: '#cf600c', out: '#7a3509' },
  Y: { top: '#ffd859', bot: '#f0b82e', lip: '#cc9214', out: '#78520b' },
  G: { top: '#6bc470', bot: '#4da353', lip: '#37823d', out: '#204d24' },
  S: { top: '#68b7fa', bot: '#4496e3', lip: '#2e76bf', out: '#1e4b7a' },
  P: { top: '#ff8fb5', bot: '#ee6a96', lip: '#cc4b78', out: '#782643' },
  C: { top: '#fae5c3', bot: '#e8c99b', lip: '#cca774', out: '#7a5832' },
  T: { top: '#e8a864', bot: '#cf8942', lip: '#ad6b2a', out: '#693d15' },
  B: { top: '#9c623b', bot: '#7d4927', lip: '#5e3419', out: '#3b1f0e' },
  K: { top: '#633e2b', bot: '#4d2e1e', lip: '#3a2014', out: '#24120a' },
  W: { top: '#fffbf2', bot: '#efe4d1', lip: '#d6c6ab', out: '#7d684f' }
};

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

function strokeTextChunky(ctx, text, x, y, fill, stroke, lw, align = 'center') {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawWoodTexture(ctx, x, y, w, h, r) {
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.strokeStyle = 'rgba(58, 28, 12, 0.14)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const gy = y + h * (0.22 + i * 0.21);
    ctx.beginPath();
    ctx.moveTo(x - 10, gy);
    ctx.bezierCurveTo(x + w * 0.3, gy - 6, x + w * 0.65, gy + 7, x + w + 10, gy - 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHangingSign(ctx, x, y, w, h, angleDeg = -2.8) {
  ctx.save();
  const lx = x + w * 0.15;
  const rx = x + w * 0.85;
  const ropeTop = y - 64;
  const drawRope = (px, ringY) => {
    ctx.fillStyle = '#8b5431';
    ctx.strokeStyle = '#3c2010';
    ctx.lineWidth = 3;
    ctx.fillRect(px - 4.5, ropeTop, 9, ringY - ropeTop + 4);
    ctx.strokeRect(px - 4.5, ropeTop, 9, ringY - ropeTop + 4);
    ctx.strokeStyle = '#3c2010'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(px, ringY + 3, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#f5c767'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, ringY + 3, 9, 0, Math.PI * 2); ctx.stroke();
  };
  drawRope(lx, y + 7);
  drawRope(rx, y - 3);

  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((angleDeg * Math.PI) / 180);
  const bx = -w / 2, by = -h / 2;
  ctx.fillStyle = 'rgba(15, 16, 38, 0.32)';
  rr(ctx, bx + 4, by + 10, w, h, 16); ctx.fill();
  ctx.fillStyle = '#5a3118';
  rr(ctx, bx, by + 5, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#3b1f0e'; ctx.lineWidth = 3.5; ctx.stroke();

  const wg = ctx.createLinearGradient(0, by, 0, by + h);
  wg.addColorStop(0, '#ab693e'); wg.addColorStop(0.55, '#8d532d'); wg.addColorStop(1, '#754121');
  ctx.fillStyle = wg;
  rr(ctx, bx, by, w, h, 16); ctx.fill();
  drawWoodTexture(ctx, bx, by, w, h, 16);
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.36)'; ctx.lineWidth = 2.5;
  rr(ctx, bx + 3, by + 3, w - 6, h - 6, 13); ctx.stroke();
  ctx.strokeStyle = '#3b1f0e'; ctx.lineWidth = 3.5;
  rr(ctx, bx, by, w, h, 16); ctx.stroke();
  ctx.restore();
}

function drawScallopedAwning(ctx, x, y, w, h, count = 11) {
  ctx.save();
  const sw = w / count;
  ctx.fillStyle = 'rgba(42, 22, 10, 0.22)';
  for (let i = 0; i < count; i++) {
    const sx = x + i * sw;
    ctx.beginPath();
    ctx.arc(sx + sw / 2, y + h - sw * 0.28 + 7, sw * 0.5, 0, Math.PI);
    ctx.fill();
  }
  for (let i = 0; i < count; i++) {
    const sx = x + i * sw;
    const isRed = i % 2 === 0;
    const g = ctx.createLinearGradient(sx, y, sx, y + h);
    if (isRed) { g.addColorStop(0, '#d15043'); g.addColorStop(0.7, '#ba3d32'); g.addColorStop(1, '#962b22'); }
    else { g.addColorStop(0, '#faead0'); g.addColorStop(0.7, '#eed5b0'); g.addColorStop(1, '#cfa97a'); }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, y + 4); ctx.lineTo(sx + sw, y + 4);
    ctx.lineTo(sx + sw, y + h - sw * 0.42);
    ctx.arc(sx + sw / 2, y + h - sw * 0.42, sw / 2, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isRed ? 'rgba(255, 200, 185, 0.2)' : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(sx + 4, y + 6, sw - 8, 8);
    ctx.strokeStyle = '#472414'; ctx.lineWidth = 2.6; ctx.stroke();
  }
  ctx.restore();
}

function drawWoodFrame9(ctx, x, y, w, h, innerBg) {
  ctx.save();
  ctx.fillStyle = 'rgba(12, 14, 34, 0.36)';
  rr(ctx, x + 2, y + 9, w, h, 34); ctx.fill();
  ctx.fillStyle = '#5a3118';
  rr(ctx, x, y + 6, w, h, 32); ctx.fill();
  ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = 4; ctx.stroke();
  const fg = ctx.createLinearGradient(x, y, x, y + h);
  fg.addColorStop(0, '#a8673d'); fg.addColorStop(0.5, '#8b512c'); fg.addColorStop(1, '#714020');
  ctx.fillStyle = fg;
  rr(ctx, x, y, w, h, 32); ctx.fill();
  drawWoodTexture(ctx, x, y, w, h, 32);
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.34)'; ctx.lineWidth = 3;
  rr(ctx, x + 4, y + 4, w - 8, h - 8, 28); ctx.stroke();
  const pad = 22;
  ctx.fillStyle = '#60351a';
  rr(ctx, x + pad - 5, y + pad - 5, w - (pad - 5) * 2, h - (pad - 5) * 2, 20); ctx.fill();
  ctx.fillStyle = innerBg;
  rr(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(42, 26, 12, 0.28)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = 4;
  rr(ctx, x, y, w, h, 32); ctx.stroke();
  ctx.restore();
}

function drawWoodCircleBtn(ctx, cx, cy, r, iconType) {
  ctx.save();
  ctx.fillStyle = 'rgba(14, 16, 38, 0.35)';
  ctx.beginPath(); ctx.arc(cx, cy + 6, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3118';
  ctx.beginPath(); ctx.arc(cx, cy + 4, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = 3.5; ctx.stroke();
  const g = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  g.addColorStop(0, '#b37043'); g.addColorStop(0.55, '#8e532d'); g.addColorStop(1, '#6f3e1e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 226, 182, 0.4)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

  if (!iconType) { ctx.restore(); return; }
  ctx.fillStyle = '#ffeed3'; ctx.strokeStyle = '#472512'; ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const sc = r / 34;

  if (iconType === 'help') {
    ctx.font = '900 ' + Math.round(r * 1.15) + 'px ' + FONT;
    strokeTextChunky(ctx, '?', cx, cy + 2, '#ffeed3', '#472512', 5);
  } else if (iconType === 'close') {
    const s = r * 0.36;
    ctx.lineWidth = 6.5; ctx.strokeStyle = '#472512';
    ctx.beginPath(); ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx - s, cy + s); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffeed3'; ctx.stroke();
  } else if (iconType === 'sound' || iconType === 'mute') {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.moveTo(-14, -6); ctx.lineTo(-6, -6); ctx.lineTo(4, -14);
    ctx.lineTo(4, 14); ctx.lineTo(-6, 6); ctx.lineTo(-14, 6); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (iconType === 'sound') {
      ctx.strokeStyle = '#ffeed3'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(6, 0, 7, -0.75, 0.75); ctx.stroke();
      ctx.beginPath(); ctx.arc(6, 0, 12.5, -0.82, 0.82); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff7066'; ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.moveTo(8, -6); ctx.lineTo(18, 6); ctx.moveTo(18, -6); ctx.lineTo(8, 6); ctx.stroke();
    }
    ctx.restore();
  } else if (iconType === 'gear') {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8, rad = i % 2 === 0 ? 15.5 : 11.2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8b512c';
    ctx.beginPath(); ctx.arc(0, 0, 5.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (iconType === 'trophy') {
    ctx.save(); ctx.translate(cx, cy + 1); ctx.scale(sc, sc);
    ctx.fillStyle = '#ffd666';
    ctx.beginPath(); ctx.moveTo(-11, -13); ctx.lineTo(11, -13); ctx.lineTo(9, 1);
    ctx.quadraticCurveTo(0, 8, -9, 1); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(-11, -7, 4.5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(11, -7, 4.5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    ctx.fillStyle = '#ffd666'; ctx.strokeStyle = '#472512'; ctx.lineWidth = 2.4;
    ctx.fillRect(-3, 5, 6, 6); ctx.strokeRect(-3, 5, 6, 6);
    rr(ctx, -9, 10, 18, 4.5, 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (iconType === 'palette') {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.fillStyle = '#ffeed3';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 13, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (const [sx, sy, col] of [[-7, -4, '#f26158'], [0, -7, '#ffd859'], [7, -3, '#68b7fa'], [6, 5, '#6bc470']]) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#8b512c'; ctx.beginPath(); ctx.arc(-5, 5, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (iconType === 'back') {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-1, -11); ctx.lineTo(-1, -4.5);
    ctx.lineTo(13, -4.5); ctx.lineTo(13, 4.5); ctx.lineTo(-1, 4.5); ctx.lineTo(-1, 11); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (iconType === 'share') {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.strokeStyle = '#ffeed3'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, -8); ctx.moveTo(-7, 0); ctx.lineTo(7, 8); ctx.stroke();
    for (const [px, py] of [[-7, 0], [7, -8], [7, 8]]) {
      ctx.fillStyle = '#ffeed3'; ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawWoodPillBlank(ctx, x, y, w, h, variant = 'wood', disabled = false) {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.62;
  const r = h / 2;
  // Soft grounded shadow
  ctx.fillStyle = 'rgba(14, 15, 38, 0.34)';
  rr(ctx, x, y + 7, w, h, r); ctx.fill();

  const theme = variant === 'orange'
    ? {
        rimTop: '#ffd27a', rimBot: '#c75c0e',
        top: '#ffb64d', mid: '#f08322', bot: '#cc5b0e',
        groove: 'rgba(112, 42, 4, 0.42)',
        lip: '#943a05', out: '#421a04',
        hi: 'rgba(255, 248, 214, 0.56)',
        grain: 'rgba(155, 66, 10, 0.16)'
      }
    : variant === 'green'
    ? {
        rimTop: '#9ae29f', rimBot: '#2e7d3b',
        top: '#71cc7e', mid: '#4ca85a', bot: '#338040',
        groove: 'rgba(20, 68, 28, 0.38)',
        lip: '#235e2c', out: '#16381b',
        hi: 'rgba(232, 255, 234, 0.48)',
        grain: 'rgba(24, 78, 34, 0.15)'
      }
    : disabled
    ? {
        rimTop: '#9c8573', rimBot: '#5c493c',
        top: '#8a7362', mid: '#705b4c', bot: '#594639',
        groove: 'rgba(38, 28, 20, 0.36)',
        lip: '#44352b', out: '#2d2119',
        hi: 'rgba(240, 226, 210, 0.28)',
        grain: 'rgba(42, 30, 22, 0.16)'
      }
    : {
        // Matches AI-generated round walnut wood buttons & 00_style_reference.jpeg
        rimTop: '#c98856', rimBot: '#6e3d1e',
        top: '#b17042', mid: '#8e542e', bot: '#6e3e1f',
        groove: 'rgba(54, 26, 10, 0.48)',
        lip: '#4f2912', out: '#361909',
        hi: 'rgba(255, 226, 184, 0.44)',
        grain: 'rgba(66, 33, 14, 0.22)'
      };

  // Sculpted 3D bottom thickness lip
  ctx.fillStyle = theme.lip;
  rr(ctx, x, y + 5, w, h, r); ctx.fill();
  ctx.strokeStyle = theme.out; ctx.lineWidth = 3.6; ctx.stroke();

  // Outer carved bevel ring (mirrors AI circular button outer rim!)
  const rimG = ctx.createLinearGradient(0, y, 0, y + h);
  rimG.addColorStop(0, theme.rimTop);
  rimG.addColorStop(0.5, theme.mid);
  rimG.addColorStop(1, theme.rimBot);
  ctx.fillStyle = rimG;
  rr(ctx, x, y, w, h, r); ctx.fill();

  // Recessed carved inner panel face
  const inset = 6.5;
  const ir = r - inset;
  const faceG = ctx.createLinearGradient(0, y + inset, 0, y + h - inset);
  faceG.addColorStop(0, theme.top);
  faceG.addColorStop(0.55, theme.mid);
  faceG.addColorStop(1, theme.bot);
  ctx.fillStyle = faceG;
  rr(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, ir); ctx.fill();

  // Subtle organic woodgrain inside face (horizontal wave lines for seamless 9-slice)
  ctx.save();
  rr(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, ir);
  ctx.clip();
  ctx.strokeStyle = theme.grain;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const gy = y + inset + 12 + i * 15;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.bezierCurveTo(x + w * 0.33, gy - 2.2, x + w * 0.66, gy + 2.2, x + w, gy);
    ctx.stroke();
  }
  // Soft top glossy band inside face
  const sheen = ctx.createLinearGradient(0, y + inset, 0, y + inset + 22);
  sheen.addColorStop(0, 'rgba(255, 244, 220, 0.24)');
  sheen.addColorStop(1, 'rgba(255, 244, 220, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x + inset, y + inset, w - inset * 2, 22);
  ctx.restore();

  // Carved inner groove shadow + warm upper lip highlight
  ctx.strokeStyle = theme.groove; ctx.lineWidth = 2.2;
  rr(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, ir); ctx.stroke();

  ctx.strokeStyle = theme.hi; ctx.lineWidth = 2;
  rr(ctx, x + 3, y + 3, w - 6, h - 6, r - 3); ctx.stroke();

  // Crisp dark espresso outer outline
  ctx.strokeStyle = theme.out; ctx.lineWidth = 3.6;
  rr(ctx, x, y, w, h, r); ctx.stroke();
  ctx.restore();
}

function drawGalleryGoldCard(ctx, lx, ly, cw, ch) {
  ctx.save();
  // Grounded soft shadow
  ctx.fillStyle = 'rgba(42, 34, 14, 0.34)';
  rr(ctx, lx + 1.5, ly + 5, cw, ch, 19); ctx.fill();

  // 1) Outer antique bronze-gold 3D molding lip
  ctx.fillStyle = '#8f530a';
  rr(ctx, lx, ly + 2.5, cw, ch, 18); ctx.fill();

  // 2) Main sculpted brushed metallic gold frame body
  const frameG = ctx.createLinearGradient(lx, ly, lx + cw, ly + ch);
  frameG.addColorStop(0.00, '#fff3ab');
  frameG.addColorStop(0.18, '#f7c93d');
  frameG.addColorStop(0.42, '#d48a14');
  frameG.addColorStop(0.56, '#ffea8a');
  frameG.addColorStop(0.76, '#e09a1a');
  frameG.addColorStop(0.92, '#b86d0b');
  frameG.addColorStop(1.00, '#f5c43c');
  ctx.fillStyle = frameG;
  rr(ctx, lx, ly, cw, ch, 18); ctx.fill();

  // Subtle diagonal museum-gold specular ribbon across frame bevel
  ctx.save();
  rr(ctx, lx, ly, cw, ch, 18);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 252, 224, 0.36)';
  ctx.beginPath();
  ctx.moveTo(lx + 18, ly - 10);
  ctx.lineTo(lx + 52, ly - 10);
  ctx.lineTo(lx - 10, ly + 68);
  ctx.lineTo(lx - 10, ly + 36);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(lx + cw - 12, ly + ch - 60);
  ctx.lineTo(lx + cw + 10, ly + ch - 38);
  ctx.lineTo(lx + cw - 42, ly + ch + 10);
  ctx.lineTo(lx + cw - 66, ly + ch + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Raised champagne-gold top/left bevel highlight & deep bronze outer contour
  ctx.strokeStyle = 'rgba(255, 250, 212, 0.82)';
  ctx.lineWidth = 2.4;
  rr(ctx, lx + 3, ly + 3, cw - 6, ch - 6, 15.5); ctx.stroke();

  ctx.strokeStyle = '#5c3208';
  ctx.lineWidth = 3.2;
  rr(ctx, lx, ly, cw, ch, 18); ctx.stroke();

  // 3) Inner recessed gilded fillet & warm cream gallery mat
  const m = 8.5;
  ctx.fillStyle = '#995c0d';
  rr(ctx, lx + m - 1.2, ly + m - 1.2, cw - (m - 1.2) * 2, ch - (m - 1.2) * 2, 12); ctx.fill();

  const matG = ctx.createLinearGradient(0, ly + m, 0, ly + ch - m);
  matG.addColorStop(0, '#fffaf0');
  matG.addColorStop(0.76, '#fff4d6');
  matG.addColorStop(1, '#f7dfa0');
  ctx.fillStyle = matG;
  rr(ctx, lx + m, ly + m, cw - m * 2, ch - m * 2, 10.5); ctx.fill();

  // 4) Recessed sage-green painting canvas window with thin inner gold lip
  const wx = lx + 12;
  const wy = ly + 12;
  const ww = cw - 24;
  const wh = ch - 45;
  ctx.fillStyle = '#d99c26';
  rr(ctx, wx - 1.5, wy - 1.5, ww + 3, wh + 3, 9.5); ctx.fill();
  const feltG = ctx.createLinearGradient(0, wy, 0, wy + wh);
  feltG.addColorStop(0, '#8ba16e');
  feltG.addColorStop(1, '#9db280');
  ctx.fillStyle = feltG;
  rr(ctx, wx, wy, ww, wh, 8); ctx.fill();
  // Soft top inner shadow inside art window
  ctx.strokeStyle = 'rgba(54, 72, 34, 0.34)';
  ctx.lineWidth = 2;
  rr(ctx, wx + 1, wy + 1, ww - 2, wh - 2, 7.5); ctx.stroke();

  // 5) Ornate golden corner filigree clasps & pearl rivets on all 4 corners
  const corners = [
    [lx + 8, ly + 8, 1, 1],
    [lx + cw - 8, ly + 8, -1, 1],
    [lx + 8, ly + ch - 8, 1, -1],
    [lx + cw - 8, ly + ch - 8, -1, -1]
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    // Embossed gold corner L-flourish bracket
    ctx.fillStyle = '#ffe98c';
    ctx.strokeStyle = '#6e3c07';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4.5, 11);
    ctx.quadraticCurveTo(-5, -5, 11, -4.5);
    ctx.quadraticCurveTo(5, -1, 2, 2);
    ctx.quadraticCurveTo(-1, 5, -4.5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright gold corner pearl stud
    ctx.fillStyle = '#fff5bd';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 6) Tiny royal golden diamond crest centered on top frame molding
  const topCx = lx + cw / 2;
  const topCy = ly + 3.5;
  ctx.save();
  ctx.fillStyle = '#fff1a6';
  ctx.strokeStyle = '#6e3c07';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(topCx, topCy - 5.5);
  ctx.lineTo(topCx + 8.5, topCy);
  ctx.lineTo(topCx, topCy + 5.5);
  ctx.lineTo(topCx - 8.5, topCy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(topCx - 1.5, topCy - 1, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 7) Subtle decorative gilded accents on bottom nameplate strip
  const nameY = ly + ch - 19;
  ctx.fillStyle = '#d18e1d';
  for (const dx of [lx + 18, lx + cw - 18]) {
    ctx.beginPath();
    ctx.moveTo(dx, nameY - 2.6);
    ctx.lineTo(dx + 2.6, nameY);
    ctx.lineTo(dx, nameY + 2.6);
    ctx.lineTo(dx - 2.6, nameY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawGalleryClearedWoodCard(ctx, lx, ly, cw, ch) {
  ctx.save();
  // Grounded soft shadow
  ctx.fillStyle = 'rgba(42, 54, 24, 0.26)';
  rr(ctx, lx + 1, ly + 4, cw, ch, 17); ctx.fill();

  // Natural warm light-oak wooden frame (zero gold/yellow so gold frame stands out!)
  const woodG = ctx.createLinearGradient(0, ly, 0, ly + ch);
  woodG.addColorStop(0, '#c6996b');
  woodG.addColorStop(1, '#9d6f45');
  ctx.fillStyle = woodG;
  rr(ctx, lx, ly, cw, ch, 17); ctx.fill();
  ctx.strokeStyle = '#5c381c';
  ctx.lineWidth = 2.6;
  rr(ctx, lx, ly, cw, ch, 17); ctx.stroke();

  // Warm cream parchment inner card
  const m = 5.5;
  ctx.fillStyle = '#fcf4e5';
  rr(ctx, lx + m, ly + m, cw - m * 2, ch - m * 2, 12.5); ctx.fill();

  // Recessed sage-green canvas window
  ctx.fillStyle = '#92a676';
  rr(ctx, lx + 11, ly + 11, cw - 22, ch - 43, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(72, 92, 50, 0.25)';
  ctx.lineWidth = 1.6;
  rr(ctx, lx + 11.5, ly + 11.5, cw - 23, ch - 44, 8.5); ctx.stroke();
  ctx.restore();
}

function drawDomino3D(ctx, x, y, size, type) {
  const r = Math.max(9, size * 0.22);
  const lip = Math.max(5, size * 0.13);
  const isTurn = type === '^' || type === '>' || type === 'v' || type === '<';
  const isSplit = type === '+';
  const st = isTurn
    ? { top: '#bde2ff', bot: '#8ec4fb', lip: '#649ee3', out: '#3c629c' }
    : isSplit
    ? { top: '#ffad47', bot: '#f28222', lip: '#c75d0c', out: '#7d3607' }
    : { top: '#fff2df', bot: '#f7dec0', lip: '#dfb98e', out: '#7c4e2c' };

  ctx.save();
  ctx.fillStyle = 'rgba(42, 55, 26, 0.30)';
  rr(ctx, x + 1, y + 5, size, size, r); ctx.fill();
  ctx.fillStyle = st.lip;
  rr(ctx, x, y, size, size, r); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + size - lip);
  g.addColorStop(0, st.top); g.addColorStop(1, st.bot);
  ctx.fillStyle = g;
  rr(ctx, x, y, size, size - lip * 0.65, r); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
  rr(ctx, x + size * 0.12, y + size * 0.07, size * 0.76, size * 0.16, r * 0.5); ctx.fill();
  ctx.strokeStyle = st.out; ctx.lineWidth = Math.max(2.2, size * 0.038);
  rr(ctx, x + 1, y + 1, size - 2, size - 2, r); ctx.stroke();

  const cx = x + size / 2, cy = y + (size - lip * 0.55) / 2;
  if (type === '.') {
    const pr = size * 0.088, off = size * 0.175;
    for (const dy of [-off, off]) {
      ctx.fillStyle = '#744627'; ctx.beginPath(); ctx.arc(cx, cy + dy, pr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 232, 200, 0.35)';
      ctx.beginPath(); ctx.arc(cx - pr * 0.25, cy + dy - pr * 0.25, pr * 0.28, 0, Math.PI * 2); ctx.fill();
    }
  } else if (isTurn) {
    const ang = type === '>' ? 0 : type === 'v' ? Math.PI / 2 : type === '<' ? Math.PI : -Math.PI / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    const s = size * 0.26;
    ctx.fillStyle = '#4e7cc0'; ctx.strokeStyle = '#294878'; ctx.lineWidth = Math.max(2.2, size * 0.036); ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.42); ctx.lineTo(s * 0.05, -s * 0.42); ctx.lineTo(s * 0.05, -s * 0.92);
    ctx.lineTo(s * 1.02, 0); ctx.lineTo(s * 0.05, s * 0.92); ctx.lineTo(s * 0.05, s * 0.42);
    ctx.lineTo(-s, s * 0.42); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (isSplit) {
    const arm = size * 0.30, head = size * 0.105;
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = '#6e2d06'; ctx.lineWidth = Math.max(5.5, size * 0.095); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-arm + head * 0.5, 0); ctx.lineTo(arm - head * 0.5, 0);
    ctx.moveTo(0, -arm + head * 0.5); ctx.lineTo(0, arm - head * 0.5); ctx.stroke();
    ctx.strokeStyle = '#fff5e0'; ctx.lineWidth = Math.max(3, size * 0.052); ctx.stroke();
    ctx.fillStyle = '#fff5e0'; ctx.strokeStyle = '#6e2d06'; ctx.lineWidth = Math.max(1.8, size * 0.028); ctx.lineJoin = 'round';
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * (arm + 2), dy * (arm + 2));
      ctx.lineTo(dx * (arm - head * 1.35) - dy * head, dy * (arm - head * 1.35) + dx * head);
      ctx.lineTo(dx * (arm - head * 1.35) + dy * head, dy * (arm - head * 1.35) - dx * head);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawPixelTile3D(ctx, x, y, size, colorCode) {
  const p = PAL[colorCode] || PAL.O;
  const r = Math.max(8, size * 0.22), lip = Math.max(4, size * 0.11);
  ctx.save();
  ctx.fillStyle = 'rgba(45, 58, 28, 0.26)';
  rr(ctx, x + 1, y + 4, size, size, r); ctx.fill();
  ctx.fillStyle = p.lip;
  rr(ctx, x, y, size, size, r); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + size - lip);
  g.addColorStop(0, p.top); g.addColorStop(1, p.bot);
  ctx.fillStyle = g;
  rr(ctx, x, y, size, size - lip * 0.62, r); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  rr(ctx, x + size * 0.12, y + size * 0.08, size * 0.76, size * 0.18, r * 0.5); ctx.fill();
  ctx.strokeStyle = p.out; ctx.lineWidth = Math.max(2, size * 0.036);
  rr(ctx, x + 1, y + 1, size - 2, size - 2, r); ctx.stroke();
  ctx.restore();
}

function drawStandaloneIcon(ctx, cx, cy, kind) {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (kind === 'undo') {
    ctx.fillStyle = '#fff3dc'; ctx.strokeStyle = '#472512'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 4); ctx.lineTo(cx - 2, cy - 18); ctx.lineTo(cx - 2, cy - 9);
    ctx.quadraticCurveTo(cx + 18, cy - 9, cx + 17, cy + 14);
    ctx.quadraticCurveTo(cx + 10, cy + 2, cx - 2, cy + 2);
    ctx.lineTo(cx - 2, cy + 10); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (kind === 'bulb') {
    ctx.fillStyle = '#ffe56b'; ctx.strokeStyle = '#5c3312'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 6, 15, Math.PI * 0.72, Math.PI * 2.28);
    ctx.lineTo(cx + 8, cy + 11); ctx.lineTo(cx - 8, cy + 11); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d98a4a';
    rr(ctx, cx - 7, cy + 11, 14, 9, 2.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath(); ctx.arc(cx - 4.5, cy - 10, 4, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'reset') {
    ctx.strokeStyle = '#472512'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 15, -0.5, Math.PI * 1.48); ctx.stroke();
    ctx.strokeStyle = '#fff0d6'; ctx.lineWidth = 5.4;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 15, -0.5, Math.PI * 1.48); ctx.stroke();
    ctx.fillStyle = '#fff0d6'; ctx.strokeStyle = '#472512'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(cx + 2, cy - 20); ctx.lineTo(cx + 14, cy - 12); ctx.lineTo(cx + 2, cy - 5); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (kind === 'play') {
    ctx.fillStyle = '#fff8e8'; ctx.strokeStyle = '#4a1f06'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx - 10, cy - 15); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx - 10, cy + 15); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (kind === 'star_gold') {
    ctx.font = '900 44px ' + FONT;
    strokeTextChunky(ctx, '★', cx, cy + 2, '#ffd645', '#6b3e06', 5.5);
  }
  ctx.restore();
}

async function build() {
  await document.fonts.ready;
  const c = document.createElement('canvas');
  c.width = ${SHEET_W};
  c.height = ${SHEET_H};
  const ctx = c.getContext('2d');

  /** @type {Record<string, { x: number; y: number; w: number; h: number; category: string; nineSlice?: number[] }>} */
  const frames = {};
  const reg = (name, x, y, w, h, category, nineSlice) => {
    frames[name] = nineSlice ? { x, y, w, h, category, nineSlice } : { x, y, w, h, category };
  };

  // === ROW 1 (y=16..216): Top Wooden Chrome & Awning ===
  drawHangingSign(ctx, 42, 86, 290, 82, -2.8);
  reg('sign_hanging_wood', 24, 16, 330, 174, 'chrome');

  drawScallopedAwning(ctx, 392, 42, 660, 72, 11);
  reg('awning_strip_red_cream', 384, 38, 676, 86, 'chrome');

  // Blank wooden progress banner
  ctx.save();
  const bx = 1094, by = 38, bw = 470, bh = 104;
  ctx.fillStyle = 'rgba(14, 15, 36, 0.35)'; rr(ctx, bx, by + 7, bw, bh, 24); ctx.fill();
  ctx.fillStyle = '#5b3218'; rr(ctx, bx, by + 5, bw, bh, 24); ctx.fill();
  const bg = ctx.createLinearGradient(0, by, 0, by + bh);
  bg.addColorStop(0, '#a6663c'); bg.addColorStop(1, '#794524');
  ctx.fillStyle = bg; rr(ctx, bx, by, bw, bh, 24); ctx.fill();
  drawWoodTexture(ctx, bx, by, bw, bh, 24);
  ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = 3.5; rr(ctx, bx, by, bw, bh, 24); ctx.stroke();
  ctx.restore();
  reg('banner_wood_bar', bx - 6, by - 6, bw + 12, bh + 18, 'chrome', [28, 28, 28, 28]);

  // === ROW 2 (y=220..495): Reusable 9-Slice Frames, Cards & Progress Bar ===
  drawWoodFrame9(ctx, 28, 232, 236, 236, '#a7b687');
  reg('frame_board_wood', 20, 224, 252, 254, 'frame', [46, 46, 46, 46]);

  drawWoodFrame9(ctx, 304, 232, 236, 236, '#faf0dc');
  reg('frame_modal_wood', 296, 224, 252, 254, 'frame', [46, 46, 46, 46]);

  // Parchment inner card (9-slice)
  ctx.save();
  ctx.fillStyle = '#fcf2df'; rr(ctx, 586, 244, 220, 180, 20); ctx.fill();
  ctx.strokeStyle = '#cfa97a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  reg('card_parchment_panel', 580, 238, 232, 192, 'frame', [28, 28, 28, 28]);

  // Leaderboard normal row + me highlight row
  ctx.save();
  ctx.fillStyle = '#f4e6ce'; rr(ctx, 844, 240, 340, 76, 16); ctx.fill();
  ctx.strokeStyle = '#d6bc96'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
  reg('card_rank_row_normal', 838, 234, 352, 88, 'frame', [20, 20, 20, 20]);

  ctx.save();
  ctx.fillStyle = '#fff0cf'; rr(ctx, 844, 344, 340, 76, 16); ctx.fill();
  ctx.strokeStyle = '#f08b22'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.restore();
  reg('card_rank_row_me', 838, 338, 352, 88, 'frame', [20, 20, 20, 20]);

  // Loading progress track & fill
  ctx.save();
  ctx.fillStyle = '#4f2a13'; ctx.strokeStyle = '#361b0b'; ctx.lineWidth = 3.5;
  rr(ctx, 1222, 250, 340, 38, 19); ctx.fill(); ctx.stroke();
  ctx.restore();
  reg('progress_bar_track', 1216, 244, 352, 50, 'bar', [22, 22, 22, 22]);

  ctx.save();
  const pg = ctx.createLinearGradient(1222, 0, 1552, 0);
  pg.addColorStop(0, '#ffb84d'); pg.addColorStop(1, '#ff7b29');
  ctx.fillStyle = pg; rr(ctx, 1226, 326, 330, 28, 14); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.34)'; rr(ctx, 1234, 329, 314, 8, 4); ctx.fill();
  ctx.restore();
  reg('progress_bar_fill', 1220, 320, 342, 40, 'bar', [16, 16, 16, 16]);

  const loadAi = (name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/ai-sprites/' + name + '.png';
  });

  // === ROW 3 (y=510..635): 10 Circular Carved Wooden Buttons (AI-generated storybook wood style) ===
  const circleKinds = [
    ['btn_circle_base', null],
    ['btn_circle_help', 'help'],
    ['btn_circle_sound', 'sound'],
    ['btn_circle_mute', 'mute'],
    ['btn_circle_gear', 'gear'],
    ['btn_circle_trophy', 'trophy'],
    ['btn_circle_palette', 'palette'],
    ['btn_circle_back', 'back'],
    ['btn_circle_close', 'close'],
    ['btn_circle_share', 'share']
  ];
  for (let i = 0; i < circleKinds.length; i++) {
    const [name, icon] = circleKinds[i];
    const cx = 82 + i * 156;
    const cy = 568;
    const aiImg = icon ? await loadAi(name) : null;
    if (aiImg) {
      ctx.drawImage(aiImg, cx - 50, cy - 48, 100, 106);
    } else {
      drawWoodCircleBtn(ctx, cx, cy, 42, icon);
    }
    reg(name, cx - 50, cy - 48, 100, 106, 'button');
  }

  // === ROW 4 (y=655..780): 4 Blank Wooden Pill Bases + 5 Standalone Action Icons ===
  const pills = [
    ['btn_pill_wood', 'wood', false],
    ['btn_pill_orange', 'orange', false],
    ['btn_pill_green', 'green', false],
    ['btn_pill_disabled', 'wood', true]
  ];
  pills.forEach(([name, variant, dis], i) => {
    const px = 32 + i * 268, py = 674, pw = 236, ph = 82;
    drawWoodPillBlank(ctx, px, py, pw, ph, variant, dis);
    reg(name, px - 6, py - 6, pw + 12, ph + 18, 'button', [44, 44, 44, 44]);
  });

  const standIcons = ['undo', 'bulb', 'reset', 'play', 'star_gold'];
  for (let i = 0; i < standIcons.length; i++) {
    const ic = standIcons[i];
    const cx = 1148 + i * 94, cy = 716;
    const aiImg = await loadAi('icon_' + ic);
    if (aiImg) {
      ctx.drawImage(aiImg, cx - 32, cy - 32, 64, 64);
    } else {
      drawStandaloneIcon(ctx, cx, cy, ic);
    }
    reg('icon_' + ic, cx - 32, cy - 32, 64, 64, 'icon');
  }

  // === ROW 5 (y=800..990): Badges, Medals, Switches & 3 Level-Select Card Bases ===
  // Red notification dot (AI-generated glossy storybook bead)
  const aiRedDot = await loadAi('badge_red_dot');
  if (aiRedDot) {
    ctx.drawImage(aiRedDot, 34, 848, 40, 40);
  } else {
    ctx.save();
    ctx.fillStyle = '#fff7e8'; ctx.beginPath(); ctx.arc(54, 868, 15, 0, Math.PI * 2); ctx.fill();
    const rg = ctx.createRadialGradient(51, 864, 2, 54, 868, 12);
    rg.addColorStop(0, '#ff7b6b'); rg.addColorStop(1, '#d92820');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(54, 868, 12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  reg('badge_red_dot', 34, 848, 40, 40, 'badge');

  // Gold / Silver / Bronze rank medals (AI-generated sculpted storybook medals)
  const medals = [['medal_rank_1', '1', '#f2b705'], ['medal_rank_2', '2', '#9aa7b8'], ['medal_rank_3', '3', '#d9823b']];
  for (let i = 0; i < medals.length; i++) {
    const [name, num, col] = medals[i];
    const cx = 142 + i * 96, cy = 868;
    const aiMedal = await loadAi(name);
    if (aiMedal) {
      ctx.drawImage(aiMedal, cx - 38, cy - 38, 76, 76);
    } else {
      ctx.save();
      ctx.fillStyle = col; ctx.strokeStyle = '#5c3312'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '900 32px ' + FONT;
      strokeTextChunky(ctx, num, cx, cy + 2, '#ffffff', '#5c3312', 5);
      ctx.restore();
    }
    reg(name, cx - 38, cy - 38, 76, 76, 'badge');
  }

  // Toggle switches ON & OFF
  [['toggle_on', true], ['toggle_off', false]].forEach(([name, isOn], i) => {
    const tx = 416 + i * 132, ty = 844, tw = 96, th = 48;
    ctx.save();
    ctx.fillStyle = isOn ? '#5ab868' : '#a8927a'; ctx.strokeStyle = '#3e2110'; ctx.lineWidth = 3;
    rr(ctx, tx, ty, tw, th, 24); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff5e0';
    ctx.beginPath(); ctx.arc(isOn ? tx + tw - 24 : tx + 24, ty + 24, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    reg(name, tx - 6, ty - 6, tw + 12, th + 12, 'control');
  });

  // CADPA 8+ badge
  ctx.save();
  ctx.fillStyle = '#4fb866'; ctx.strokeStyle = '#1e572b'; ctx.lineWidth = 3.5;
  rr(ctx, 686, 842, 82, 48, 11); ctx.fill(); ctx.stroke();
  ctx.font = '900 28px ' + FONT; strokeTextChunky(ctx, '8+', 727, 867, '#ffffff', '#1e572b', 4);
  ctx.restore();
  reg('badge_cadpa_8plus', 680, 836, 94, 60, 'badge');

  // Pending tags ("待完成" orange & muted)
  ctx.save();
  ctx.fillStyle = '#ff8e24'; ctx.strokeStyle = '#8f3f0c'; ctx.lineWidth = 2.8;
  rr(ctx, 796, 846, 118, 42, 21); ctx.fill(); ctx.stroke();
  ctx.font = '900 22px ' + FONT; strokeTextChunky(ctx, '待完成', 855, 868, '#fffaf0', '#8f3f0c', 3);
  ctx.restore();
  reg('tag_pending_orange', 790, 840, 130, 54, 'badge');

  ctx.save();
  ctx.fillStyle = '#ded2be'; ctx.strokeStyle = '#85603e'; ctx.lineWidth = 2.5;
  rr(ctx, 942, 846, 118, 42, 21); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#6e5239'; ctx.font = '900 22px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('待完成', 1001, 868);
  ctx.restore();
  reg('tag_pending_muted', 936, 840, 130, 54, 'badge');

  // 3 Level-Select Card Bases (Cleared natural wood / Next playable orange / Locked pending)
  // Note: Ornate Perfect Gold Frame ('card_level_gold') is rendered in Row 8 below!
  drawGalleryClearedWoodCard(ctx, 1094, 812, 140, 152);
  reg('card_level_cleared', 1089, 807, 152, 166, 'card');

  const lvCards = [
    ['card_level_next', '#fff3dc', '#ff8e24', 4],
    ['card_level_locked', '#eae0cd', '#85603e', 2.5]
  ];
  lvCards.forEach(([name, bgCol, brCol, lw], idx) => {
    const i = idx + 1;
    const lx = 1094 + i * 166, ly = 812, cw = 140, ch = 152;
    ctx.save();
    ctx.fillStyle = 'rgba(42, 54, 24, 0.25)'; rr(ctx, lx + 1, ly + 4, cw, ch, 18); ctx.fill();
    ctx.fillStyle = bgCol; rr(ctx, lx, ly, cw, ch, 18); ctx.fill();
    ctx.strokeStyle = brCol; ctx.lineWidth = lw; rr(ctx, lx + 1, ly + 1, cw - 2, ch - 2, 17); ctx.stroke();
    ctx.restore();
    reg(name, lx - 5, ly - 5, cw + 12, ch + 14, 'card');
  });

  // === ROW 6 (y=1010..1160): Standing Dominoes, Push Tokens & Recessed Cell ===
  const doms = [
    ['domino_normal', '.'],
    ['domino_turn_up', '^'],
    ['domino_turn_right', '>'],
    ['domino_turn_down', 'v'],
    ['domino_turn_left', '<'],
    ['domino_split', '+']
  ];
  doms.forEach(([name, tp], i) => {
    const dx = 36 + i * 158, dy = 1022, s = 116;
    drawDomino3D(ctx, dx, dy, s, tp);
    reg(name, dx - 6, dy - 6, s + 12, s + 16, 'domino');
  });

  // Push tokens (Ready & Spent)
  [['token_push_ready', false], ['token_push_spent', true]].forEach(([name, spent], i) => {
    const tx = 1004 + i * 86, ty = 1054, s = 48;
    ctx.save();
    ctx.fillStyle = spent ? '#6a82a3' : '#d9b58a'; rr(ctx, tx, ty + 4, s, s, 11); ctx.fill();
    const g = ctx.createLinearGradient(tx, ty, tx, ty + s);
    if (spent) { g.addColorStop(0, '#96adc9'); g.addColorStop(1, '#7c96b8'); }
    else { g.addColorStop(0, '#fff2db'); g.addColorStop(1, '#f0d3ab'); }
    ctx.fillStyle = g; rr(ctx, tx, ty, s, s - 3, 11); ctx.fill();
    ctx.strokeStyle = spent ? '#445875' : '#734627'; ctx.lineWidth = 3;
    rr(ctx, tx, ty, s, s, 11); ctx.stroke();
    ctx.restore();
    reg(name, tx - 6, ty - 6, s + 12, s + 16, 'domino');
  });

  // Recessed sage board cell well
  ctx.save();
  ctx.fillStyle = '#93a374'; rr(ctx, 1200, 1022, 116, 116, 22); ctx.fill();
  ctx.strokeStyle = '#7b8c5c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
  reg('cell_recessed_slot', 1194, 1016, 128, 128, 'domino');

  // === ROW 7 (y=1185..1330): All 11 Master Palette Fallen Pixel Tiles ===
  Object.keys(PAL).forEach((code, i) => {
    const tx = 34 + i * 141, ty = 1202, s = 110;
    drawPixelTile3D(ctx, tx, ty, s, code);
    reg('tile_' + code, tx - 6, ty - 6, s + 12, s + 16, 'tile');
  });

  // === ROW 8 (y=1355..1545): AI Domino Directional/4-Way Emblems + Ornate Gallery Gold Frame ===
  const dominoEmblems = [
    'domino_emblem_up',
    'domino_emblem_right',
    'domino_emblem_down',
    'domino_emblem_left',
    'domino_emblem_split'
  ];
  for (let i = 0; i < dominoEmblems.length; i++) {
    const name = dominoEmblems[i];
    const ex = 36 + i * 124;
    const ey = 1394;
    const aiEm = await loadAi(name);
    if (aiEm) {
      ctx.drawImage(aiEm, ex, ey, 96, 96);
    }
    reg(name, ex, ey, 96, 96, 'domino');
  }

  // Ornate Perfect Gold Gallery Frame (baroque carved metallic gold molding + corner filigree + crown crest)
  drawGalleryGoldCard(ctx, 724, 1368, 140, 152);
  reg('card_level_gold', 719, 1363, 152, 166, 'card');

  const payload = {
    meta: {
      image: 'ui_master_spritesheet.png',
      width: ${SHEET_W},
      height: ${SHEET_H},
      spriteCount: Object.keys(frames).length,
      styleReference: 'design/ui-screens/00_style_reference.jpeg'
    },
    frames
  };

  await fetch('/save-sheet', { method: 'POST', body: c.toDataURL('image/png') });
  await fetch('/save-atlas', { method: 'POST', body: JSON.stringify(payload, null, 2) });
  await fetch('/done', { method: 'POST' });
}

build().catch(e => fetch('/error', { method: 'POST', body: String(e.stack || e) }));
</script>
</body>
</html>`;

let doneResolve, doneReject;
const done = new Promise((res, rej) => { doneResolve = res; doneReject = rej; });

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (req.method === 'GET' && req.url && req.url.startsWith('/ai-sprites/')) {
    const fname = path.basename(req.url);
    const fp = path.join(ASSETS_DIR, 'ai-sprites', fname);
    if (fs.existsSync(fp)) {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(fs.readFileSync(fp));
    } else {
      res.writeHead(404); res.end('Not Found');
    }
    return;
  }
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks).toString('utf8');
    if (req.url === '/save-sheet') {
      const b64 = body.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(path.join(ASSETS_DIR, 'ui_master_spritesheet.png'), Buffer.from(b64, 'base64'));
      res.writeHead(200); res.end('ok');
    } else if (req.url === '/save-atlas') {
      fs.writeFileSync(path.join(ASSETS_DIR, 'ui_master_atlas.json'), body, 'utf8');
      res.writeHead(200); res.end('ok');
    } else if (req.url === '/done') {
      res.writeHead(200); res.end('ok');
      doneResolve();
    } else if (req.url === '/error') {
      res.writeHead(200); res.end('ok');
      doneReject(new Error(body));
    } else {
      res.writeHead(404); res.end('Not Found');
    }
  });
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const chrome = execFile('/usr/bin/google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--window-size=800,600', '--virtual-time-budget=8000',
  `http://127.0.0.1:${port}/`
], { maxBuffer: 10 * 1024 * 1024 }, () => {});

try {
  await Promise.race([done, new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout')), 20000))]);
  const atlas = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, 'ui_master_atlas.json'), 'utf8'));
  console.log(`Built ui_master_spritesheet.png (${atlas.meta.width}x${atlas.meta.height}) with ${atlas.meta.spriteCount} packed UI sprites.`);
} finally {
  chrome.kill();
  server.close();
}
