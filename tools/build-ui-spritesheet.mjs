import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS_DIR = path.join(ROOT, 'design', 'ui-assets');
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const SHEET_W = 1600;
const SHEET_H = 2904;

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>Master UI Spritesheet Builder</title></head>
<body style="margin:0;background:transparent;">
<script>
const FONT = '"ChillRoundSheet", "Noto Sans CJK SC", "PingFang SC", sans-serif';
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
  wg.addColorStop(0.0, '#c48352'); wg.addColorStop(0.28, '#a46439'); wg.addColorStop(0.75, '#834a25'); wg.addColorStop(1.0, '#96582f');
  ctx.fillStyle = wg;
  rr(ctx, bx, by, w, h, 18); ctx.fill();
  drawWoodTexture(ctx, bx, by, w, h, 18);
  ctx.save();
  rr(ctx, bx + 3, by + 3, w - 6, h - 6, 15); ctx.clip();
  const sh = ctx.createLinearGradient(0, by + 3, 0, by + h * 0.42);
  sh.addColorStop(0, 'rgba(255, 238, 206, 0.36)'); sh.addColorStop(1, 'rgba(255, 238, 206, 0)');
  ctx.fillStyle = sh; ctx.fillRect(bx + 8, by + 4, w - 16, h * 0.38);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255, 228, 186, 0.34)'; ctx.lineWidth = 2.2;
  rr(ctx, bx + 3, by + 3, w - 6, h - 6, 15); ctx.stroke();
  ctx.strokeStyle = '#381a09'; ctx.lineWidth = 3.5;
  rr(ctx, bx, by, w, h, 18); ctx.stroke();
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
  ctx.fillStyle = 'rgba(14, 16, 38, 0.36)';
  rr(ctx, x + 2, y + 9, w, h, 34); ctx.fill();
  ctx.fillStyle = '#5c2c1e';
  rr(ctx, x, y + 6, w, h, 32); ctx.fill();
  ctx.strokeStyle = '#3e1d13'; ctx.lineWidth = 4; ctx.stroke();
  const fg = ctx.createLinearGradient(x, y, x, y + h);
  fg.addColorStop(0, '#a86949'); fg.addColorStop(0.5, '#91553b'); fg.addColorStop(1, '#75412b');
  ctx.fillStyle = fg;
  rr(ctx, x, y, w, h, 32); ctx.fill();
  drawWoodTexture(ctx, x, y, w, h, 32);
  // Warm sculpted upper-inner bevel rim + subtle recessed molding groove matching skin_00_warm_wood.jpg
  ctx.strokeStyle = 'rgba(218, 164, 126, 0.48)'; ctx.lineWidth = 3.2;
  rr(ctx, x + 4.5, y + 4.5, w - 9, h - 9, 28); ctx.stroke();
  ctx.strokeStyle = 'rgba(64, 30, 18, 0.28)'; ctx.lineWidth = 1.6;
  rr(ctx, x + 11, y + 11, w - 22, h - 22, 23); ctx.stroke();
  const pad = 22;
  ctx.fillStyle = '#5e2f1d';
  rr(ctx, x + pad - 5, y + pad - 5, w - (pad - 5) * 2, h - (pad - 5) * 2, 20); ctx.fill();
  ctx.fillStyle = innerBg;
  rr(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(42, 26, 12, 0.28)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = '#3e1d13'; ctx.lineWidth = 4;
  rr(ctx, x, y, w, h, 32); ctx.stroke();
  ctx.restore();
}

function drawThemedBoardFrame9(ctx, x, y, w, h, style) {
  ctx.save();
  // Grounded ambient drop shadow
  ctx.fillStyle = 'rgba(12, 14, 34, 0.36)';
  rr(ctx, x + 2, y + 9, w, h, 34); ctx.fill();

  const pad = 24;
  if (style === 'sakura_cat') {
    // Honey-maple light warm wood molding matching skin_01_sakura_cat.jpg
    ctx.fillStyle = '#995e25';
    rr(ctx, x, y + 6, w, h, 32); ctx.fill();
    ctx.strokeStyle = '#472410'; ctx.lineWidth = 4; ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, '#f4ca84');
    fg.addColorStop(0.45, '#dea358');
    fg.addColorStop(1.0, '#be7e39');
    ctx.fillStyle = fg;
    rr(ctx, x, y, w, h, 32); ctx.fill();
    drawWoodTexture(ctx, x, y, w, h, 32);

    ctx.strokeStyle = 'rgba(255, 244, 212, 0.56)'; ctx.lineWidth = 3;
    rr(ctx, x + 4.5, y + 4.5, w - 9, h - 9, 28); ctx.stroke();

    // Inner rabbet & muted dusty-mauve felt
    ctx.fillStyle = '#965b28';
    rr(ctx, x + pad - 5, y + pad - 5, w - (pad - 5) * 2, h - (pad - 5) * 2, 20); ctx.fill();
    const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
    bg.addColorStop(0, '#ba8f96');
    bg.addColorStop(1, '#a37881');
    ctx.fillStyle = bg;
    rr(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(72, 34, 46, 0.32)'; ctx.lineWidth = 2.6; ctx.stroke();

    ctx.strokeStyle = '#472410'; ctx.lineWidth = 4;
    rr(ctx, x, y, w, h, 32); ctx.stroke();
  } else if (style === 'starlight_whale') {
    // Deep sapphire lacquered wood inlaid with brushed antique champagne gold matching skin_02_starlight_whale.jpg
    ctx.fillStyle = '#152245';
    rr(ctx, x, y + 6, w, h, 30); ctx.fill();
    ctx.strokeStyle = '#0e1730'; ctx.lineWidth = 4; ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, '#3e5a96');
    fg.addColorStop(0.5, '#273f73');
    fg.addColorStop(1.0, '#1b2d57');
    ctx.fillStyle = fg;
    rr(ctx, x, y, w, h, 30); ctx.fill();

    // Soft top satin gleam
    ctx.strokeStyle = 'rgba(176, 204, 255, 0.32)'; ctx.lineWidth = 2.6;
    rr(ctx, x + 4, y + 4, w - 8, h - 8, 26); ctx.stroke();

    // Brushed antique gold inner frame inlay border
    const goldG = ctx.createLinearGradient(x, y, x + w, y + h);
    goldG.addColorStop(0.0, '#f5d98e');
    goldG.addColorStop(0.5, '#d4a652');
    goldG.addColorStop(1.0, '#b58435');
    ctx.fillStyle = goldG;
    rr(ctx, x + pad - 7, y + pad - 7, w - (pad - 7) * 2, h - (pad - 7) * 2, 21); ctx.fill();
    ctx.strokeStyle = '#1b274a'; ctx.lineWidth = 2; ctx.stroke();

    // Inner twilight-periwinkle velvet mat
    const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
    bg.addColorStop(0, '#7080b0');
    bg.addColorStop(1, '#5b6a99');
    ctx.fillStyle = bg;
    rr(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 15); ctx.fill();
    ctx.strokeStyle = 'rgba(18, 26, 62, 0.36)'; ctx.lineWidth = 2.6; ctx.stroke();

    ctx.strokeStyle = '#0e1730'; ctx.lineWidth = 4;
    rr(ctx, x, y, w, h, 30); ctx.stroke();
  } else if (style === 'bamboo_panda') {
    // Segmented jade-green bamboo pole molding matching skin_03_bamboo_panda.jpg
    ctx.fillStyle = '#3f6b24';
    rr(ctx, x, y + 6, w, h, 28); ctx.fill();
    ctx.strokeStyle = '#2d4217'; ctx.lineWidth = 4; ctx.stroke();

    const fg = ctx.createLinearGradient(x, y, x, y + h);
    fg.addColorStop(0.0, '#a6db74');
    fg.addColorStop(0.45, '#78b84c');
    fg.addColorStop(1.0, '#558c34');
    ctx.fillStyle = fg;
    rr(ctx, x, y, w, h, 28); ctx.fill();

    // Cylindrical bamboo glossy highlight rim
    ctx.strokeStyle = 'rgba(232, 255, 194, 0.50)'; ctx.lineWidth = 3.2;
    rr(ctx, x + 5, y + 5, w - 10, h - 10, 24); ctx.stroke();

    // Inner forest shadow lip & calm celadon-teal stone courtyard felt
    ctx.fillStyle = '#47732b';
    rr(ctx, x + pad - 5, y + pad - 5, w - (pad - 5) * 2, h - (pad - 5) * 2, 18); ctx.fill();
    const bg = ctx.createLinearGradient(x, y + pad, x, y + h - pad);
    bg.addColorStop(0, '#89b3a7');
    bg.addColorStop(1, '#749e92');
    ctx.fillStyle = bg;
    rr(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(26, 58, 50, 0.30)'; ctx.lineWidth = 2.6; ctx.stroke();

    ctx.strokeStyle = '#2d4217'; ctx.lineWidth = 4;
    rr(ctx, x, y, w, h, 28); ctx.stroke();
  }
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
  const r = h / 2;
  const lip = Math.round(h * 0.11);
  const faceH = h - lip;
  const faceR = faceH / 2;

  const pal = variant === 'orange' && !disabled
    ? {
        out: '#4a1e08',
        lipTop: '#b04e10', lipBot: '#863506', crease: '#752c04',
        top: '#f7a542', upper: '#ee8b28', mid: '#e2761a', bot: '#d16310',
        rimTop: '#ffd58c', rimBot: 'rgba(130, 48, 6, 0.34)',
        spec: 'rgba(255, 246, 214, 0.44)'
      }
    : variant === 'green'
    ? {
        out: '#1b3d20',
        lipTop: '#2e6b37', lipBot: '#204e26', crease: '#1b4220',
        top: '#6cbd71', upper: '#55a95c', mid: '#47964e', bot: '#3a8241',
        rimTop: '#a9e8ad', rimBot: 'rgba(24, 68, 30, 0.34)',
        spec: 'rgba(234, 255, 236, 0.38)'
      }
    : disabled
    ? {
        out: '#352922',
        lipTop: '#52443b', lipBot: '#3f342d', crease: '#382d27',
        top: '#8a786b', upper: '#7d6b5f', mid: '#716054', bot: '#645449',
        rimTop: '#afa094', rimBot: 'rgba(48, 36, 30, 0.32)',
        spec: 'rgba(242, 234, 224, 0.20)'
      }
    : {
        out: '#3e1d13',
        lipTop: '#713a2a', lipBot: '#5c2c1e', crease: '#5e291a',
        top: '#a56748', upper: '#a06243', mid: '#975b40', bot: '#8a503a',
        rimTop: '#c28a68', rimBot: 'rgba(72, 30, 18, 0.34)',
        spec: 'rgba(255, 224, 196, 0.36)'
      };

  // Soft ambient drop shadow
  ctx.fillStyle = 'rgba(18, 16, 40, 0.34)';
  rr(ctx, x + 1, y + 6.5, w - 2, h, r); ctx.fill();

  // Full 3D wooden underside bevel body
  const lipG = ctx.createLinearGradient(0, y + faceH - 4, 0, y + h);
  lipG.addColorStop(0, pal.lipTop); lipG.addColorStop(1, pal.lipBot);
  ctx.fillStyle = lipG;
  rr(ctx, x, y, w, h, r); ctx.fill();

  // Crease separating face and underside bevel
  ctx.fillStyle = pal.crease;
  rr(ctx, x + 1.5, y + 2.4, w - 3, faceH + 1.5, faceR); ctx.fill();

  // Raised silky-matte cushion face
  const faceG = ctx.createLinearGradient(0, y, 0, y + faceH);
  faceG.addColorStop(0.00, pal.top);
  faceG.addColorStop(0.24, pal.upper);
  faceG.addColorStop(0.64, pal.mid);
  faceG.addColorStop(1.00, pal.bot);
  ctx.fillStyle = faceG;
  rr(ctx, x + 1.2, y + 1, w - 2.4, faceH - 1, faceR); ctx.fill();

  // Clipped interior rim + delicate top-left corner specular
  ctx.save();
  rr(ctx, x + 2.4, y + 2.2, w - 4.8, faceH - 3.4, faceR - 1.6);
  ctx.clip();

  ctx.strokeStyle = pal.rimTop;
  ctx.lineWidth = 3.8;
  rr(ctx, x + 4, y + 4, w - 8, faceH - 2.4, faceR - 3.2); ctx.stroke();

  ctx.strokeStyle = pal.rimBot;
  ctx.lineWidth = 2.8;
  rr(ctx, x + 3.2, y + 0.8, w - 6.4, faceH - 3.6, faceR - 2.4); ctx.stroke();

  const capR = faceR - 8.8;
  const capCx = x + faceR;
  const capCy = y + faceR + 0.8;
  ctx.strokeStyle = pal.spec;
  ctx.lineWidth = 5.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(capCx, capCy, capR, Math.PI * 1.16, Math.PI * 1.29);
  ctx.stroke();

  const dotAng = Math.PI * 1.07;
  ctx.fillStyle = pal.spec;
  ctx.beginPath();
  ctx.arc(capCx + Math.cos(dotAng) * capR, capCy + Math.sin(dotAng) * capR, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer storybook espresso outline
  ctx.strokeStyle = pal.out; ctx.lineWidth = 3.6;
  rr(ctx, x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
  ctx.restore();
}

function drawMiteredFrameBase(ctx, lx, ly, cw, ch, m, palette) {
  const outerR = 16;
  const innerR = 9;

  ctx.save();
  // Soft warm ambient card shadow
  ctx.fillStyle = palette.shadow;
  rr(ctx, lx + 1.5, ly + 4.5, cw, ch, outerR); ctx.fill();

  // Sculpted 3D bottom lip of the picture frame
  ctx.fillStyle = palette.lip;
  rr(ctx, lx, ly + 2.5, cw, ch, outerR); ctx.fill();

  // Clipped 4-sided 45-degree mitered picture frame molding!
  ctx.save();
  rr(ctx, lx, ly, cw, ch, outerR);
  ctx.clip();

  // Base fill
  ctx.fillStyle = palette.left;
  ctx.fillRect(lx, ly, cw, ch);

  const ix0 = lx + m, iy0 = ly + m, ix1 = lx + cw - m, iy1 = ly + ch - m;

  // Top bevel trapezoid (brightest satin light)
  const topG = ctx.createLinearGradient(0, ly, 0, iy0);
  topG.addColorStop(0, palette.topHi);
  topG.addColorStop(0.5, palette.top);
  topG.addColorStop(1, palette.topEdge);
  ctx.fillStyle = topG;
  ctx.beginPath();
  ctx.moveTo(lx, ly); ctx.lineTo(lx + cw, ly); ctx.lineTo(ix1, iy0); ctx.lineTo(ix0, iy0);
  ctx.closePath(); ctx.fill();

  // Left bevel trapezoid
  const leftG = ctx.createLinearGradient(lx, 0, ix0, 0);
  leftG.addColorStop(0, palette.leftHi);
  leftG.addColorStop(0.55, palette.left);
  leftG.addColorStop(1, palette.leftEdge);
  ctx.fillStyle = leftG;
  ctx.beginPath();
  ctx.moveTo(lx, ly); ctx.lineTo(ix0, iy0); ctx.lineTo(ix0, iy1); ctx.lineTo(lx, ly + ch);
  ctx.closePath(); ctx.fill();

  // Right bevel trapezoid
  const rightG = ctx.createLinearGradient(ix1, 0, lx + cw, 0);
  rightG.addColorStop(0, palette.rightEdge);
  rightG.addColorStop(0.45, palette.right);
  rightG.addColorStop(1, palette.rightLo);
  ctx.fillStyle = rightG;
  ctx.beginPath();
  ctx.moveTo(lx + cw, ly); ctx.lineTo(lx + cw, ly + ch); ctx.lineTo(ix1, iy1); ctx.lineTo(ix1, iy0);
  ctx.closePath(); ctx.fill();

  // Bottom bevel trapezoid (deepest warm shadow)
  const botG = ctx.createLinearGradient(0, iy1, 0, ly + ch);
  botG.addColorStop(0, palette.botEdge);
  botG.addColorStop(0.5, palette.bot);
  botG.addColorStop(1, palette.botLo);
  ctx.fillStyle = botG;
  ctx.beginPath();
  ctx.moveTo(lx, ly + ch); ctx.lineTo(ix0, iy1); ctx.lineTo(ix1, iy1); ctx.lineTo(lx + cw, ly + ch);
  ctx.closePath(); ctx.fill();

  // Delicate miter joint seams at the 4 corners
  ctx.strokeStyle = palette.miterSeam;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(lx + 4, ly + 4); ctx.lineTo(ix0, iy0);
  ctx.moveTo(lx + cw - 4, ly + 4); ctx.lineTo(ix1, iy0);
  ctx.moveTo(lx + 4, ly + ch - 4); ctx.lineTo(ix0, iy1);
  ctx.moveTo(lx + cw - 4, ly + ch - 4); ctx.lineTo(ix1, iy1);
  ctx.stroke();

  // Optional diagonal satin sheen for gold frame
  if (palette.sheen) {
    ctx.fillStyle = palette.sheen;
    ctx.beginPath();
    ctx.moveTo(lx + 14, ly - 8);
    ctx.lineTo(lx + 44, ly - 8);
    ctx.lineTo(lx - 8, ly + 56);
    ctx.lineTo(lx - 8, ly + 28);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(lx + cw - 12, ly + ch - 52);
    ctx.lineTo(lx + cw + 8, ly + ch - 32);
    ctx.lineTo(lx + cw - 34, ly + ch + 8);
    ctx.lineTo(lx + cw - 54, ly + ch + 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Soft highlight ridge along top/left molding & clean outer silhouette
  ctx.strokeStyle = palette.outerHi;
  ctx.lineWidth = 1.8;
  rr(ctx, lx + 2.2, ly + 2.2, cw - 4.4, ch - 4.4, outerR - 2); ctx.stroke();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2.6;
  rr(ctx, lx, ly, cw, ch, outerR); ctx.stroke();

  // Inner rabbet shadow + warm museum ivory mat
  ctx.fillStyle = palette.rabbet;
  rr(ctx, ix0 - 1.2, iy0 - 1.2, cw - (m - 1.2) * 2, ch - (m - 1.2) * 2, innerR + 1); ctx.fill();

  const matG = ctx.createLinearGradient(0, iy0, 0, iy1);
  matG.addColorStop(0, palette.matTop);
  matG.addColorStop(0.76, palette.matMid);
  matG.addColorStop(1, palette.matBot);
  ctx.fillStyle = matG;
  rr(ctx, ix0, iy0, cw - m * 2, ch - m * 2, innerR); ctx.fill();

  // Optional fine inner beading hairline inside mat
  if (palette.innerBead) {
    ctx.strokeStyle = palette.innerBead;
    ctx.lineWidth = 1.4;
    rr(ctx, ix0 + 1.5, iy0 + 1.5, cw - m * 2 - 3, ch - m * 2 - 3, innerR - 1); ctx.stroke();
  }

  // Recessed sage-green canvas painting window
  const wx = lx + 13;
  const wy = ly + 13;
  const ww = cw - 26;
  const wh = ch - 47;
  if (palette.wellTrim) {
    ctx.fillStyle = palette.wellTrim;
    rr(ctx, wx - 1.4, wy - 1.4, ww + 2.8, wh + 2.8, 8.5); ctx.fill();
  }
  const feltG = ctx.createLinearGradient(0, wy, 0, wy + wh);
  feltG.addColorStop(0, '#89a06e');
  feltG.addColorStop(1, '#9ab07f');
  ctx.fillStyle = feltG;
  rr(ctx, wx, wy, ww, wh, 7.5); ctx.fill();
  // Soft interior recessed rim shadow
  ctx.strokeStyle = 'rgba(54, 72, 34, 0.28)';
  ctx.lineWidth = 1.8;
  rr(ctx, wx + 0.9, wy + 0.9, ww - 1.8, wh - 1.8, 7); ctx.stroke();
  ctx.restore();
}

function drawGalleryGoldCard(ctx, lx, ly, cw, ch) {
  // Refined boutique antique champagne-gold mitered picture frame
  drawMiteredFrameBase(ctx, lx, ly, cw, ch, 8.5, {
    shadow: 'rgba(42, 30, 10, 0.34)',
    lip: '#945c10',
    outline: '#693d0b',
    outerHi: 'rgba(255, 250, 218, 0.78)',
    topHi: '#fff5c4', top: '#f5cc58', topEdge: '#d99e26',
    leftHi: '#fbe28c', left: '#e8b53e', leftEdge: '#c48619',
    rightEdge: '#d89b24', right: '#be7f15', rightLo: '#9e620c',
    botEdge: '#b87812', bot: '#9f640d', botLo: '#7f4c08',
    miterSeam: 'rgba(116, 66, 8, 0.36)',
    sheen: 'rgba(255, 253, 232, 0.34)',
    rabbet: '#a66b14',
    matTop: '#fffcf3', matMid: '#fff6de', matBot: '#fae5ad',
    innerBead: 'rgba(218, 160, 44, 0.55)',
    wellTrim: '#deb042'
  });

  // Delicate subtle gilded corner pearl dots (tasteful, crisp at small scale)
  ctx.save();
  const pts = [[lx + 5, ly + 5], [lx + cw - 5, ly + 5], [lx + 5, ly + ch - 5], [lx + cw - 5, ly + ch - 5]];
  for (const [px, py] of pts) {
    ctx.fillStyle = '#fff3b8';
    ctx.strokeStyle = 'rgba(120, 68, 10, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawGalleryClearedWoodCard(ctx, lx, ly, cw, ch) {
  // Calm warm light-maple mitered gallery card (cleanly contrasts with champagne gold!)
  drawMiteredFrameBase(ctx, lx, ly, cw, ch, 6.5, {
    shadow: 'rgba(38, 46, 22, 0.26)',
    lip: '#855c37',
    outline: '#634022',
    outerHi: 'rgba(255, 240, 216, 0.45)',
    topHi: '#e3c59e', top: '#cfa87c', topEdge: '#b48a5e',
    leftHi: '#d8b78f', left: '#c29a6e', leftEdge: '#a77e54',
    rightEdge: '#b38a5f', right: '#9f754c', rightLo: '#875f39',
    botEdge: '#9c7249', bot: '#896039', botLo: '#704b2a',
    miterSeam: 'rgba(90, 56, 26, 0.24)',
    sheen: null,
    rabbet: '#99724c',
    matTop: '#fdf8ee', matMid: '#fbf2e0', matBot: '#f3e4c9',
    innerBead: null,
    wellTrim: null
  });
}

function drawGalleryLockedCard(ctx, lx, ly, cw, ch) {
  // Cohesive muted aged-oak mitered picture frame matching cleared/gold cards,
  // with a twine-wrapped veiled sage canvas well ready for the storybook padlock emblem.
  drawMiteredFrameBase(ctx, lx, ly, cw, ch, 6.5, {
    shadow: 'rgba(38, 46, 22, 0.20)',
    lip: '#78624b',
    outline: '#574331',
    outerHi: 'rgba(255, 246, 228, 0.36)',
    topHi: '#ccb99e', top: '#b8a184', topEdge: '#9e876b',
    leftHi: '#c1ad91', left: '#ad967a', leftEdge: '#947d62',
    rightEdge: '#9d866a', right: '#8c755a', rightLo: '#776148',
    botEdge: '#8b7459', bot: '#7a644b', botLo: '#65513b',
    miterSeam: 'rgba(72, 50, 30, 0.22)',
    sheen: null,
    rabbet: '#877158',
    matTop: '#f1e7d5', matMid: '#e9dec9', matBot: '#ddd0b7',
    innerBead: null,
    wellTrim: null
  });

  // Veiled unrevealed canvas inside the exact painting window
  const wx = lx + 13;
  const wy = ly + 13;
  const ww = cw - 26;
  const wh = ch - 47;
  const cx = wx + ww / 2;
  const cy = wy + wh / 2;

  ctx.save();
  rr(ctx, wx, wy, ww, wh, 7.5);
  ctx.clip();

  // Soft muted sage-moss veiled canvas base (quieter than cleared painting felt)
  const veilG = ctx.createLinearGradient(0, wy, 0, wy + wh);
  veilG.addColorStop(0, '#829172');
  veilG.addColorStop(1, '#738264');
  ctx.fillStyle = veilG;
  ctx.fillRect(wx, wy, ww, wh);

  // Subtle hand-woven linen diagonal texture
  ctx.strokeStyle = 'rgba(255, 248, 232, 0.075)';
  ctx.lineWidth = 1.4;
  for (let d = -wh; d < ww + wh; d += 9) {
    ctx.beginPath();
    ctx.moveTo(wx + d, wy);
    ctx.lineTo(wx + d - wh, wy + wh);
    ctx.stroke();
  }

  // Delicate crossed cream-hemp gallery twine ribbons sealing the veiled painting
  const drawRibbon = (x0, y0, x1, y1) => {
    // Soft grounded shadow beneath twine
    ctx.strokeStyle = 'rgba(42, 52, 28, 0.16)';
    ctx.lineWidth = 7.0;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 2);
    ctx.lineTo(x1, y1 + 2);
    ctx.stroke();
    // Warm storybook cocoa outline
    ctx.strokeStyle = 'rgba(76, 54, 34, 0.30)';
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Warm cream-hemp twine fill
    ctx.strokeStyle = 'rgba(239, 226, 198, 0.56)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Delicate center highlight thread
    ctx.strokeStyle = 'rgba(255, 251, 240, 0.34)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 0.4);
    ctx.lineTo(x1, y1 - 0.4);
    ctx.stroke();
  };
  drawRibbon(wx - 4, wy - 4, wx + ww + 4, wy + wh + 4);
  drawRibbon(wx + ww + 4, wy - 4, wx - 4, wy + wh + 4);

  // Soft warm circular shadow nest behind the centered padlock
  ctx.fillStyle = 'rgba(44, 54, 28, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, cy + 3, 22, 0, Math.PI * 2);
  ctx.fill();

  // Recessed interior shadow rim around canvas window
  ctx.strokeStyle = 'rgba(44, 56, 28, 0.34)';
  ctx.lineWidth = 2.4;
  rr(ctx, wx + 0.9, wy + 0.9, ww - 1.8, wh - 1.8, 7);
  ctx.stroke();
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

  // Blank wooden progress banner (synced to 00_style_reference.jpeg warm chestnut wood, clean 9-slice)
  ctx.save();
  const bx = 1094, by = 38, bw = 470, bh = 104, br = 24;
  ctx.fillStyle = 'rgba(18, 16, 40, 0.34)'; rr(ctx, bx + 1, by + 7, bw - 2, bh, br); ctx.fill();
  const lipBg = ctx.createLinearGradient(0, by + bh - 16, 0, by + bh);
  lipBg.addColorStop(0, '#713a2a'); lipBg.addColorStop(1, '#5c2c1e');
  ctx.fillStyle = lipBg; rr(ctx, bx, by, bw, bh, br); ctx.fill();
  const bFaceH = bh - 10;
  ctx.fillStyle = '#5e291a'; rr(ctx, bx + 1.5, by + 2, bw - 3, bFaceH + 1.5, br - 2); ctx.fill();
  const bg = ctx.createLinearGradient(0, by, 0, by + bFaceH);
  bg.addColorStop(0, '#a56748'); bg.addColorStop(0.55, '#975b40'); bg.addColorStop(1, '#8a503a');
  ctx.fillStyle = bg; rr(ctx, bx + 1.2, by + 1, bw - 2.4, bFaceH - 1, br - 2); ctx.fill();
  ctx.save();
  rr(ctx, bx + 2.5, by + 2.5, bw - 5, bFaceH - 3.5, br - 3); ctx.clip();
  ctx.strokeStyle = '#c28a68'; ctx.lineWidth = 3.2;
  rr(ctx, bx + 4, by + 4, bw - 8, bFaceH - 2, br - 4); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#3e1d13'; ctx.lineWidth = 3.5; rr(ctx, bx + 1, by + 1, bw - 2, bh - 2, br); ctx.stroke();
  ctx.restore();
  reg('banner_wood_bar', bx - 6, by - 6, bw + 12, bh + 18, 'chrome', [32, 32, 32, 32]);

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

  try {
    const f = new FontFace('ChillRoundSheet', 'url(/game_font.ttf)');
    await f.load();
    document.fonts.add(f);
  } catch (e) {}

  const loadAi = (name) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/ai-sprites/' + name + '.png';
  });

  // === ROW 3 (y=510..635): 8 Active Circular Carved Wooden Buttons (AI-generated storybook wood style) ===
  const circleKinds = [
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
    const aiImg = await loadAi(name);
    if (aiImg) {
      ctx.drawImage(aiImg, cx - 50, cy - 48, 100, 106);
    } else {
      drawWoodCircleBtn(ctx, cx, cy, 42, icon);
    }
    reg(name, cx - 50, cy - 48, 100, 106, 'button');
  }

  // === ROW 4: 5 Standalone Action Icons (legacy 9-slice pill buttons were replaced by seamless procedural drawStorybookPill) ===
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

  // Pending tag ("待完成" orange)
  ctx.save();
  ctx.fillStyle = '#ff8e24'; ctx.strokeStyle = '#8f3f0c'; ctx.lineWidth = 2.8;
  rr(ctx, 796, 846, 118, 42, 21); ctx.fill(); ctx.stroke();
  ctx.font = '900 22px ' + FONT; strokeTextChunky(ctx, '待完成', 855, 868, '#fffaf0', '#8f3f0c', 3);
  ctx.restore();
  reg('tag_pending_orange', 790, 840, 130, 54, 'badge');

  // 3 Level-Select Card Bases (Cleared natural wood / Next playable orange / Locked pending)
  drawGalleryClearedWoodCard(ctx, 1094, 812, 140, 152);
  reg('card_level_cleared', 1089, 807, 152, 166, 'card');

  {
    const lx = 1094 + 166, ly = 812, cw = 140, ch = 152;
    ctx.save();
    ctx.fillStyle = 'rgba(42, 54, 24, 0.26)'; rr(ctx, lx + 1.5, ly + 4.5, cw, ch, 16); ctx.fill();
    ctx.fillStyle = '#c46312'; rr(ctx, lx, ly + 2.5, cw, ch, 16); ctx.fill();
    const ng = ctx.createLinearGradient(0, ly, 0, ly + ch);
    ng.addColorStop(0, '#ffba5c'); ng.addColorStop(1, '#e87f20');
    ctx.fillStyle = ng; rr(ctx, lx, ly, cw, ch, 16); ctx.fill();
    ctx.strokeStyle = '#7d3a08'; ctx.lineWidth = 2.4; rr(ctx, lx, ly, cw, ch, 16); ctx.stroke();
    const mg = ctx.createLinearGradient(0, ly + 6, 0, ly + ch - 6);
    mg.addColorStop(0, '#fffaf0'); mg.addColorStop(1, '#ffefd4');
    ctx.fillStyle = mg; rr(ctx, lx + 5.5, ly + 5.5, cw - 11, ch - 11, 11.5); ctx.fill();
    ctx.restore();
    reg('card_level_next', lx - 5, ly - 5, cw + 12, ch + 14, 'card');
  }
  {
    const lx = 1094 + 332, ly = 812, cw = 140, ch = 152;
    drawGalleryLockedCard(ctx, lx, ly, cw, ch);
    reg('card_level_locked', lx - 5, ly - 5, cw + 12, ch + 14, 'card');
  }

  // === ROW 6: Push Tokens (legacy standing domino sprites & recessed cell replaced by Plan B DominoCache) ===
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

  drawGalleryGoldCard(ctx, 724, 1368, 140, 152);
  reg('card_level_gold', 719, 1363, 152, 166, 'card');

  const skinEmblems = [
    'domino_sakura_normal',
    'domino_sakura_split',
    'domino_whale_normal',
    'domino_whale_split',
    'domino_panda_normal',
    'domino_panda_split'
  ];
  for (let i = 0; i < skinEmblems.length; i++) {
    const name = skinEmblems[i];
    const ex = 906 + i * 112;
    const ey = 1394;
    const aiEm = await loadAi(name);
    if (aiEm) {
      ctx.drawImage(aiEm, ex, ey, 96, 96);
    }
    reg(name, ex, ey, 96, 96, 'skin_domino');
  }

  // === ROW 9 (y=1568..1840): 3 Custom 9-Slice Skin Board Frames + 4 AI Corner Ornaments + Gallery Lock Icon ===
  const skinFrames = [
    ['frame_board_sakura_cat', 'sakura_cat', 28],
    ['frame_board_starlight_whale', 'starlight_whale', 304],
    ['frame_board_bamboo_panda', 'bamboo_panda', 580]
  ];
  for (const [name, style, fx] of skinFrames) {
    drawThemedBoardFrame9(ctx, fx, 1578, 236, 236, style);
    reg(name, fx - 8, 1570, 252, 254, 'skin_frame', [46, 46, 46, 46]);
  }

  const ornaments = [
    ['ornament_sakura_flower', 880, 1646, 64, 64, 'skin_ornament'],
    ['ornament_sakura_petal', 980, 1646, 64, 64, 'skin_ornament'],
    ['ornament_whale_corner', 1084, 1636, 84, 84, 'skin_ornament'],
    ['ornament_panda_knot', 1208, 1642, 72, 72, 'skin_ornament'],
    ['icon_lock_wood', 1316, 1642, 72, 72, 'icon']
  ];
  for (const [name, ox, oy, ow, oh, cat] of ornaments) {
    const aiOrn = await loadAi(name);
    if (aiOrn) {
      ctx.drawImage(aiOrn, ox, oy, ow, oh);
    }
    reg(name, ox, oy, ow, oh, cat);
  }

  // === ROW 10–11 (y=1872..2328): 4 Clean Themed Scalloped Awning Roofs ===
  const awnings = [
    ['skin_awning_sakura_cat', 'skin_roof_sakura_cat', 24, 1872, 680, 208],
    ['skin_awning_starlight_whale', 'skin_roof_starlight_whale', 744, 1872, 680, 208],
    ['skin_awning_bamboo_panda', 'skin_roof_bamboo_panda', 24, 2104, 680, 224],
    ['skin_awning_warm_wood', 'skin_roof_warm_wood', 744, 2136, 680, 161]
  ];
  for (const [keyName, fileName, ax, ay, aw, ah] of awnings) {
    const aiAwn = await loadAi(fileName);
    if (aiAwn) {
      ctx.drawImage(aiAwn, ax, ay, aw, ah);
    }
    reg(keyName, ax, ay, aw, ah, 'skin_awning');
  }

  // === ROW 12–14 (y=2352..2880): 24 Dynamic Mascot Keyframes (3 skins x 4 poses x 2 cel frames, exact 1:1 160x160) ===
  const mascotRows = [
    ['sakura_cat', 2352],
    ['starlight_whale', 2536],
    ['bamboo_panda', 2720]
  ];
  const mascotPoses = ['idle', 'watch', 'combo', 'pet'];
  for (const [skinId, rowY] of mascotRows) {
    let colIdx = 0;
    for (const pose of mascotPoses) {
      for (const fIdx of [0, 1]) {
        const mx = 24 + colIdx * 194;
        const mName = 'mascot_' + skinId + '_' + pose + '_' + fIdx;
        const aiMascot = await loadAi(mName);
        if (aiMascot) {
          ctx.drawImage(aiMascot, mx, rowY, 160, 160);
        }
        reg(mName, mx, rowY, 160, 160, 'skin_mascot');
        colIdx++;
      }
    }
  }

  // === COMPACT 2D SHELF BIN PACKER (eliminates ~44% empty canvas padding with 4px bleed gutter) ===
  const PAD = 4;
  const entries = Object.entries(frames);
  const sorted = [...entries].sort((a, b) => (b[1].h - a[1].h) || (b[1].w - a[1].w) || a[0].localeCompare(b[0]));

  function packForWidth(maxW) {
    let curX = PAD;
    let curY = PAD;
    let shelfH = 0;
    let usedW = 0;
    const placed = [];
    for (const [name, src] of sorted) {
      if (curX + src.w + PAD > maxW && curX > PAD) {
        curX = PAD;
        curY += shelfH + PAD;
        shelfH = 0;
      }
      placed.push({ name, src, dx: curX, dy: curY });
      curX += src.w + PAD;
      if (curX > usedW) usedW = curX;
      if (src.h > shelfH) shelfH = src.h;
    }
    const outW = Math.ceil(usedW / 8) * 8;
    const outH = Math.ceil((curY + shelfH + PAD) / 8) * 8;
    return { outW, outH, area: outW * outH, placed };
  }

  let bestPack = null;
  for (const candW of [1152, 1280, 1384, 1408, 1536, 1600]) {
    const p = packForWidth(candW);
    if (!bestPack || p.area < bestPack.area) bestPack = p;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = bestPack.outW;
  outCanvas.height = bestPack.outH;
  const outCtx = outCanvas.getContext('2d');
  const packedFrames = {};
  for (const item of bestPack.placed) {
    const { name, src, dx, dy } = item;
    outCtx.drawImage(c, src.x, src.y, src.w, src.h, dx, dy, src.w, src.h);
    packedFrames[name] = src.nineSlice
      ? { x: dx, y: dy, w: src.w, h: src.h, category: src.category, nineSlice: src.nineSlice }
      : { x: dx, y: dy, w: src.w, h: src.h, category: src.category };
  }

  // === DEDICATED TINY OPEN-DATA-CONTEXT ICON STRIP (4 icons: 3 medals + star, <15 KB) ===
  // Keeps openDataContext decoupled from master spritesheet coordinates & avoids decoding 1.5MB+ RAM in sandbox!
  const odIcons = [
    ['medal_rank_1', 2, 2, 76, 76],
    ['medal_rank_2', 82, 2, 76, 76],
    ['medal_rank_3', 162, 2, 76, 76],
    ['icon_star_gold', 242, 8, 64, 64]
  ];
  const odCanvas = document.createElement('canvas');
  odCanvas.width = 308;
  odCanvas.height = 80;
  const odCtx = odCanvas.getContext('2d');
  for (const [name, dx, dy, dw, dh] of odIcons) {
    const src = frames[name];
    if (src) odCtx.drawImage(c, src.x, src.y, src.w, src.h, dx, dy, dw, dh);
  }

  const payload = {
    meta: {
      image: 'ui_master_spritesheet.png',
      width: bestPack.outW,
      height: bestPack.outH,
      spriteCount: Object.keys(packedFrames).length,
      styleReference: 'design/ui-screens/00_style_reference.jpeg'
    },
    frames: packedFrames
  };

  await fetch('/save-sheet', { method: 'POST', body: outCanvas.toDataURL('image/png') });
  await fetch('/save-od-icons', { method: 'POST', body: odCanvas.toDataURL('image/png') });
  await fetch('/save-atlas', { method: 'POST', body: JSON.stringify(payload, null, 2) });
  await fetch('/done', { method: 'POST' });
}

build().catch(e => fetch('/error', { method: 'POST', body: String(e.stack || e) }));
</script>
</body>
</html>`;

let doneResolve, doneReject;
const done = new Promise((res, rej) => { doneResolve = res; doneReject = rej; });

const MINIGAME_ASSETS_DIR = path.join(ROOT, 'minigame', 'assets');
fs.mkdirSync(MINIGAME_ASSETS_DIR, { recursive: true });

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (req.method === 'GET' && req.url === '/game_font.ttf') {
    const fp = path.join(ROOT, 'minigame', 'assets', 'game_font.ttf');
    if (fs.existsSync(fp)) {
      res.writeHead(200, { 'Content-Type': 'font/ttf' });
      res.end(fs.readFileSync(fp));
    } else {
      res.writeHead(404); res.end('Not Found');
    }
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
      const buf = Buffer.from(b64, 'base64');
      fs.writeFileSync(path.join(MINIGAME_ASSETS_DIR, 'ui_master_spritesheet.png'), buf);
      res.writeHead(200); res.end('ok');
    } else if (req.url === '/save-od-icons') {
      const b64 = body.replace(/^data:image\/png;base64,/, '');
      const buf = Buffer.from(b64, 'base64');
      fs.writeFileSync(path.join(MINIGAME_ASSETS_DIR, 'open_data_icons.png'), buf);
      res.writeHead(200); res.end('ok');
    } else if (req.url === '/save-atlas') {
      fs.writeFileSync(path.join(MINIGAME_ASSETS_DIR, 'ui_master_atlas.json'), body, 'utf8');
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

const chromeCandidates = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);
const chromeBin = chromeCandidates.find(p => fs.existsSync(p));
if (!chromeBin) {
  server.close();
  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_PATH env variable.');
}

const chrome = execFile(chromeBin, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--window-size=800,600', '--virtual-time-budget=8000',
  `http://127.0.0.1:${port}/`
], { maxBuffer: 10 * 1024 * 1024 }, () => {});

try {
  await Promise.race([done, new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout')), 20000))]);
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'compress-assets.mjs')], { stdio: 'inherit' });
  const atlas = JSON.parse(fs.readFileSync(path.join(MINIGAME_ASSETS_DIR, 'ui_master_atlas.json'), 'utf8'));
  const kb = (fs.statSync(path.join(MINIGAME_ASSETS_DIR, 'ui_master_spritesheet.png')).size / 1024).toFixed(1);
  const odKb = (fs.statSync(path.join(MINIGAME_ASSETS_DIR, 'open_data_icons.png')).size / 1024).toFixed(1);
  console.log(
    `Built & compressed ui_master_spritesheet.png (${atlas.meta.width}x${atlas.meta.height}, ${kb} KB, ${atlas.meta.spriteCount} active sprites) + open_data_icons.png (${odKb} KB).`
  );
} finally {
  chrome.kill();
  server.close();
}
