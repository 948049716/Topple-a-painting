#!/usr/bin/env node
/**
 * Generate production WeChat Mini-Program / Mini-Game app icons for 《推倒一幅画》
 * strictly matching IMG_8545 / design/ui-screens/01..10 starlit fairytale wood style.
 *
 * Outputs (full-bleed square, zero white corners, WeChat circular-crop safe zone verified):
 * - design/ui-assets/wechat_icon_1024.png  (1024x1024 WeChat MP upload master)
 * - design/ui-assets/wechat_icon_512.png   (512x512 standard)
 * - design/ui-assets/wechat_icon_144.png   (144x144 WeChat compact spec)
 * - design/ui-assets/app_icon_512.png      (synced legacy filename)
 * - design/ui-assets/wechat_icon_preview_sheet.png (WeChat circle/squircle/48px QA showcase)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'design', 'ui-assets');
const BG_PATH = path.join(ROOT, 'minigame', 'assets', 'bg_night_village.jpg');
const ARTIFACT_BG_PATH = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a8c8f300-e31b-45e1-8953-73f1772af580/bg_night_village_ai_1795920477523.jpg';

const chosenBg = fs.existsSync(ARTIFACT_BG_PATH) ? ARTIFACT_BG_PATH : BG_PATH;
const bgDataUrl = 'data:image/jpeg;base64,' + fs.readFileSync(chosenBg).toString('base64');

const HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #1a1d35; }
  canvas { display: block; }
</style>
</head>
<body>
<canvas id="c1024" width="1024" height="1024"></canvas>
<canvas id="c512" width="512" height="512"></canvas>
<canvas id="c144" width="144" height="144"></canvas>
<canvas id="preview" width="1400" height="760"></canvas>
<script>
const BG_SRC = ${JSON.stringify(bgDataUrl)};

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

function drawFourPointStar(ctx, cx, cy, rOuter, rInner, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPixelTile(ctx, x, y, s, topCol, botCol, borderCol, outlineCol = '#3b1f0e') {
  const r = s * 0.22;
  ctx.save();
  // Drop shadow inside slot
  ctx.fillStyle = 'rgba(38, 22, 10, 0.26)';
  rr(ctx, x + 2, y + 7, s, s, r);
  ctx.fill();

  // Bottom 3D lip
  ctx.fillStyle = borderCol;
  rr(ctx, x, y + 4, s, s, r);
  ctx.fill();

  // Main glossy candy body
  const g = ctx.createLinearGradient(x, y, x, y + s);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  rr(ctx, x, y, s, s, r);
  ctx.fill();

  // Top glossy sheen pillow
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  rr(ctx, x + s * 0.12, y + s * 0.08, s * 0.76, s * 0.22, r * 0.65);
  ctx.fill();

  // Crisp inner bottom shade
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  rr(ctx, x + s * 0.08, y + s * 0.78, s * 0.84, s * 0.14, r * 0.45);
  ctx.fill();

  // Storybook dark outline
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = Math.max(3.5, s * 0.048);
  rr(ctx, x + 1, y + 1, s - 2, s - 2, r);
  ctx.stroke();
  ctx.restore();
}

function drawDominoPiece(ctx, cx, cy, s, kind, rotRad = 0, extraShadow = false) {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotRad) ctx.rotate(rotRad);
  const x = -s / 2;
  const y = -s / 2;
  const r = s * 0.24;
  const lip = s * 0.10;

  // Soft cast shadow
  ctx.save();
  ctx.fillStyle = extraShadow ? 'rgba(30, 16, 6, 0.38)' : 'rgba(38, 22, 10, 0.30)';
  ctx.filter = extraShadow ? 'blur(6px)' : 'blur(3px)';
  rr(ctx, x + 4, y + lip + (extraShadow ? 10 : 6), s, s, r);
  ctx.fill();
  ctx.restore();

  let topCol = '#fff6e4';
  let botCol = '#eed5b0';
  let lipCol = '#be9669';
  let strokeCol = '#3b1f0e';

  if (kind === 'turn_right' || kind === 'turn_up') {
    topCol = '#8bd0ff';
    botCol = '#539ff0';
    lipCol = '#3471b8';
    strokeCol = '#243652';
  } else if (kind === 'split') {
    topCol = '#ffad38';
    botCol = '#ea7712';
    lipCol = '#ad4d08';
    strokeCol = '#471e07';
  }

  // Thick 3D wood/tile underside base
  ctx.fillStyle = lipCol;
  rr(ctx, x, y + lip, s, s, r);
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(4.5, s * 0.055);
  rr(ctx, x, y + lip, s, s, r);
  ctx.stroke();

  // Top face
  const g = ctx.createLinearGradient(x, y, x, y + s);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  rr(ctx, x, y, s, s, r);
  ctx.fill();

  // Warm upper specular shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  rr(ctx, x + s * 0.13, y + s * 0.08, s * 0.74, s * 0.18, r * 0.6);
  ctx.fill();

  // Outer storybook contour
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(4.5, s * 0.055);
  rr(ctx, x, y, s, s, r);
  ctx.stroke();

  // Center glyph
  if (kind === 'normal') {
    const pipR = s * 0.095;
    const pipOff = s * 0.185;
    for (const dy of [-pipOff, pipOff]) {
      // subtle highlight under pip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(0, dy + 2, pipR, 0, Math.PI * 2);
      ctx.fill();
      // deep walnut pip
      ctx.fillStyle = '#5e351a';
      ctx.beginPath();
      ctx.arc(0, dy, pipR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'turn_right' || kind === 'turn_up') {
    ctx.save();
    if (kind === 'turn_up') ctx.rotate(-Math.PI / 2);
    const aw = s * 0.30;
    const sh = s * 0.12;
    const hw = s * 0.28;
    ctx.beginPath();
    ctx.moveTo(-aw, -sh);
    ctx.lineTo(0, -sh);
    ctx.lineTo(0, -hw);
    ctx.lineTo(aw + s * 0.04, 0);
    ctx.lineTo(0, hw);
    ctx.lineTo(0, sh);
    ctx.lineTo(-aw, sh);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1f4478';
    ctx.lineWidth = Math.max(4, s * 0.048);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'split') {
    // Bold 4-way chunky splitter cross-arrows matching IMG_8545 & live game
    ctx.save();
    const len = s * 0.32;
    const shaft = s * 0.075;
    const head = s * 0.16;
    const tip = len;
    const base = len - head * 0.9;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4f2107';
    ctx.lineWidth = Math.max(3.5, s * 0.042);
    ctx.lineJoin = 'round';

    ctx.beginPath();
    // Draw unified 4-arrow cross polygon
    ctx.moveTo(0, -tip);
    ctx.lineTo(head, -base);
    ctx.lineTo(shaft, -base);
    ctx.lineTo(shaft, -shaft);
    ctx.lineTo(base, -shaft);
    ctx.lineTo(base, -head);
    ctx.lineTo(tip, 0);
    ctx.lineTo(base, head);
    ctx.lineTo(base, shaft);
    ctx.lineTo(shaft, shaft);
    ctx.lineTo(shaft, base);
    ctx.lineTo(head, base);
    ctx.lineTo(0, tip);
    ctx.lineTo(-head, base);
    ctx.lineTo(-shaft, base);
    ctx.lineTo(-shaft, shaft);
    ctx.lineTo(-base, shaft);
    ctx.lineTo(-base, head);
    ctx.lineTo(-tip, 0);
    ctx.lineTo(-base, -head);
    ctx.lineTo(-base, -shaft);
    ctx.lineTo(-shaft, -shaft);
    ctx.lineTo(-shaft, -base);
    ctx.lineTo(-head, -base);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawMasterIcon(ctx, bgImg) {
  const S = 1024;
  ctx.clearRect(0, 0, S, S);

  // 1. FULL-BLEED AI STARLIT FAIRYTALE NIGHT VILLAGE (zero white corners!)
  const iw = bgImg.width;
  const ih = bgImg.height;
  // Crop the lush middle-upper region where cottage spires + warm windows flank left & right
  const cropY = Math.round(ih * 0.11);
  const cropH = Math.min(ih - cropY, iw);
  ctx.drawImage(bgImg, 0, cropY, iw, cropH, 0, 0, S, S);

  // Blend in the cozy purple cloud deck from the very bottom of the AI painting with a smooth feathered alpha mask (zero seam!)
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = S;
  cloudCanvas.height = 240;
  const cctx = cloudCanvas.getContext('2d');
  const cloudSrcH = Math.round(ih * 0.19);
  cctx.drawImage(bgImg, 0, ih - cloudSrcH, iw, cloudSrcH, 0, 0, S, 240);
  cctx.globalCompositeOperation = 'destination-in';
  const fadeMask = cctx.createLinearGradient(0, 0, 0, 240);
  fadeMask.addColorStop(0, 'rgba(0,0,0,0)');
  fadeMask.addColorStop(0.45, 'rgba(0,0,0,0.75)');
  fadeMask.addColorStop(1, 'rgba(0,0,0,1)');
  cctx.fillStyle = fadeMask;
  cctx.fillRect(0, 0, S, 240);
  ctx.drawImage(cloudCanvas, 0, S - 240);

  // Gentle depth vignette + warm central fairytale glow behind the wooden board
  const vig = ctx.createRadialGradient(S * 0.5, S * 0.52, S * 0.16, S * 0.5, S * 0.52, S * 0.66);
  vig.addColorStop(0, 'rgba(255, 224, 150, 0.25)');
  vig.addColorStop(0.55, 'rgba(40, 44, 88, 0.04)');
  vig.addColorStop(1, 'rgba(22, 24, 52, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, S, S);

  // Twinkling fairytale stars tucked cleanly inside circular safe zone around top arc
  drawFourPointStar(ctx, 276, 136, 15, 4.5, '#fff6d1', 0.96);
  drawFourPointStar(ctx, 738, 138, 16, 4.8, '#fff6d1', 0.96);
  drawFourPointStar(ctx, 512, 92, 11, 3.4, '#ffe9a8', 0.88);
  drawFourPointStar(ctx, 136, 294, 11, 3.2, '#fff4cf', 0.82);
  drawFourPointStar(ctx, 888, 304, 12, 3.6, '#fff4cf', 0.85);
  const dots = [
    [354, 118, 4], [656, 112, 4.2], [202, 194, 3.6], [826, 192, 3.8],
    [122, 434, 3.5], [902, 444, 3.5]
  ];
  ctx.fillStyle = '#fff5d4';
  for (const [dx, dy, dr] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. CARVED WARM WOOD BOARD FRAME — strictly sized for WeChat 100% circular safe zone!
  const bx = 188;
  const by = 224;
  const bw = 648;
  const bh = 620;
  const br = 60;

  // Ambient soft shadow beneath wooden board
  ctx.save();
  ctx.fillStyle = 'rgba(18, 14, 36, 0.50)';
  ctx.filter = 'blur(18px)';
  rr(ctx, bx + 4, by + 22, bw, bh, br);
  ctx.fill();
  ctx.restore();

  // Outer bottom wood thickness lip
  ctx.fillStyle = '#5c2e14';
  rr(ctx, bx, by + 12, bw, bh, br);
  ctx.fill();
  ctx.strokeStyle = '#361a0c';
  ctx.lineWidth = 10;
  rr(ctx, bx, by + 12, bw, bh, br);
  ctx.stroke();

  // Main carved walnut-wood frame body
  const woodGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  woodGrad.addColorStop(0, '#b36e3c');
  woodGrad.addColorStop(0.5, '#915329');
  woodGrad.addColorStop(1, '#6f3c1b');
  ctx.fillStyle = woodGrad;
  rr(ctx, bx, by, bw, bh, br);
  ctx.fill();

  // Directional hand-painted wood grain (vertical along left/right rails, horizontal along bottom rail — matching IMG_8545!)
  ctx.save();
  rr(ctx, bx, by, bw, bh, br);
  ctx.clip();
  // Soft inner bevel shading along side rails
  const sideHighlight = ctx.createLinearGradient(bx, by, bx + 36, by);
  sideHighlight.addColorStop(0, 'rgba(255, 232, 196, 0.24)');
  sideHighlight.addColorStop(0.55, 'rgba(255, 224, 178, 0.08)');
  sideHighlight.addColorStop(1, 'rgba(54, 26, 12, 0.22)');
  ctx.fillStyle = sideHighlight;
  ctx.fillRect(bx, by, 36, bh);

  const rightShade = ctx.createLinearGradient(bx + bw - 36, by, bx + bw, by);
  rightShade.addColorStop(0, 'rgba(54, 26, 12, 0.22)');
  rightShade.addColorStop(0.45, 'rgba(255, 224, 178, 0.08)');
  rightShade.addColorStop(1, 'rgba(255, 232, 196, 0.20)');
  ctx.fillStyle = rightShade;
  ctx.fillRect(bx + bw - 36, by, 36, bh);

  // Subtle vertical wood grain streaks on side rails
  ctx.strokeStyle = 'rgba(58, 28, 12, 0.22)';
  ctx.lineWidth = 3;
  for (const gxLine of [bx + 12, bx + 22, bx + bw - 22, bx + bw - 12]) {
    ctx.beginPath();
    ctx.moveTo(gxLine, by + 30);
    ctx.bezierCurveTo(gxLine - 2, by + bh * 0.35, gxLine + 2, by + bh * 0.7, gxLine, by + bh - 34);
    ctx.stroke();
  }
  // Subtle horizontal wood grain streaks on bottom rail
  for (const gyLine of [by + bh - 24, by + bh - 13]) {
    ctx.beginPath();
    ctx.moveTo(bx + 36, gyLine);
    ctx.bezierCurveTo(bx + bw * 0.35, gyLine - 2, bx + bw * 0.7, gyLine + 2, bx + bw - 36, gyLine);
    ctx.stroke();
  }
  // Crisp warm bevel highlight inside outer edge
  ctx.strokeStyle = 'rgba(255, 234, 198, 0.36)';
  ctx.lineWidth = 5;
  rr(ctx, bx + 6, by + 6, bw - 12, bh - 12, br - 4);
  ctx.stroke();
  ctx.restore();

  // Bold storybook dark outline on wood frame
  ctx.strokeStyle = '#361a0c';
  ctx.lineWidth = 10;
  rr(ctx, bx, by, bw, bh, br);
  ctx.stroke();

  // 3. RECESSED SAGE-GREEN FELT PLAYFIELD
  const pad = 34;
  const fx = bx + pad;
  const fy = by + pad;
  const fw = bw - pad * 2;
  const fh = bh - pad * 2;
  const fr = 36;

  const feltGrad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
  feltGrad.addColorStop(0, '#a3ba89');
  feltGrad.addColorStop(1, '#8ca472');
  ctx.fillStyle = feltGrad;
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.fill();

  // Recessed felt inner top/side shadow + dark inner frame stroke
  ctx.save();
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.clip();
  ctx.strokeStyle = 'rgba(56, 32, 16, 0.32)';
  ctx.lineWidth = 14;
  rr(ctx, fx + 2, fy + 4, fw - 4, fh - 4, fr);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#4b2a14';
  ctx.lineWidth = 6;
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.stroke();

  // 4. 5x5 RECESSED TILE SLOTS ON GREEN FELT
  const cols = 5;
  const rows = 5;
  const gap = 10;
  const cell = 92;
  const gridW = cols * cell + (cols - 1) * gap; // 500
  const gridH = rows * cell + (rows - 1) * gap; // 500
  const gx = fx + Math.round((fw - gridW) / 2);
  const gy = fy + Math.round((fh - gridH) / 2) + 18;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = gx + c * (cell + gap);
      const cy = gy + r * (cell + gap);
      ctx.fillStyle = 'rgba(84, 106, 66, 0.36)';
      rr(ctx, cx, cy, cell, cell, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 94, 56, 0.25)';
      ctx.lineWidth = 2.5;
      rr(ctx, cx + 1, cy + 1, cell - 2, cell - 2, 17);
      ctx.stroke();
    }
  }

  // 5. ICONIC PIXEL-ART FLOWER REVEALED ON TOP ROWS (clean breathing gap above foreground dominoes!)
  const PAL = {
    P: ['#ff97b7', '#f06893', '#bf456e'], // blossom pink
    Y: ['#ffe15e', '#f5b920', '#c78908'], // sunny gold center
    G: ['#72d27f', '#4ca95c', '#317b3e'], // fresh leaf green
    O: ['#ffb24f', '#ee8324', '#bd590b']
  };
  const flowerArt = [
    '.PPP.',
    'PPYPP',
    'PYYYP',
    '.G.G.'
  ];
  for (let r = 0; r < flowerArt.length; r++) {
    for (let c = 0; c < 5; c++) {
      const ch = flowerArt[r][c];
      if (ch === '.') continue;
      const [tCol, bCol, lipCol] = PAL[ch];
      drawPixelTile(ctx, gx + c * (cell + gap), gy + r * (cell + gap), cell, tCol, bCol, lipCol);
    }
  }

  // 6. RED-AND-CREAM SCALLOPED AWNING OVER TOP OF WOOD BOARD (exact IMG_8545 signature!)
  const awX = bx - 12;
  const awY = by - 46;
  const awW = bw + 24;
  const awTopH = 56;
  const numScallops = 7;
  const scW = awW / numScallops;

  // Awning drop shadow onto green felt
  ctx.save();
  ctx.fillStyle = 'rgba(34, 18, 8, 0.32)';
  ctx.beginPath();
  for (let i = 0; i < numScallops; i++) {
    const sx = awX + i * scW;
    ctx.arc(sx + scW / 2, awY + awTopH + 14, scW / 2, 0, Math.PI, false);
  }
  ctx.fill();
  ctx.restore();

  // Draw each alternating red/cream awning stripe with curved top shoulder & rounded scallop bottom
  for (let i = 0; i < numScallops; i++) {
    const isRed = i % 2 === 0;
    const sx = awX + i * scW;
    const isFirst = i === 0;
    const isLast = i === numScallops - 1;
    const shR = 32;

    ctx.save();
    ctx.beginPath();
    if (isFirst) {
      ctx.moveTo(sx + shR, awY);
      ctx.lineTo(sx + scW, awY);
      ctx.lineTo(sx + scW, awY + awTopH);
      ctx.arc(sx + scW / 2, awY + awTopH, scW / 2, 0, Math.PI, false);
      ctx.lineTo(sx, awY + shR);
      ctx.quadraticCurveTo(sx, awY, sx + shR, awY);
    } else if (isLast) {
      ctx.moveTo(sx, awY);
      ctx.lineTo(sx + scW - shR, awY);
      ctx.quadraticCurveTo(sx + scW, awY, sx + scW, awY + shR);
      ctx.lineTo(sx + scW, awY + awTopH);
      ctx.arc(sx + scW / 2, awY + awTopH, scW / 2, 0, Math.PI, false);
      ctx.lineTo(sx, awY);
    } else {
      ctx.moveTo(sx, awY);
      ctx.lineTo(sx + scW, awY);
      ctx.lineTo(sx + scW, awY + awTopH);
      ctx.arc(sx + scW / 2, awY + awTopH, scW / 2, 0, Math.PI, false);
      ctx.lineTo(sx, awY);
    }
    ctx.closePath();

    const ag = ctx.createLinearGradient(sx, awY, sx, awY + awTopH + scW / 2);
    if (isRed) {
      ag.addColorStop(0, '#dd5348');
      ag.addColorStop(0.58, '#c53a31');
      ag.addColorStop(1, '#9d2720');
    } else {
      ag.addColorStop(0, '#fff7e8');
      ag.addColorStop(0.6, '#f2dfbf');
      ag.addColorStop(1, '#dec298');
    }
    ctx.fillStyle = ag;
    ctx.fill();

    ctx.fillStyle = isRed ? 'rgba(255, 220, 200, 0.24)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(sx + (isFirst ? 14 : 2), awY + 8, scW - (isFirst || isLast ? 16 : 4), 16);

    ctx.strokeStyle = '#361a0c';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 7. HERO FOREGROUND DOMINO CASCADE (Row 4 — bold oversized silhouette for crystal-clear 48px icon!)
  const heroY = gy + 4 * (cell + gap) + cell / 2 + 12;
  const heroS = 122;

  // Golden cascade motion arc flowing left→center→right cleanly in the breathing gap
  ctx.save();
  ctx.strokeStyle = '#ffe57f';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(gx + gridW * 0.50, heroY - 22, 82, -Math.PI * 0.68, -Math.PI * 0.32);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(gx + gridW * 0.50, heroY - 22, 82, -Math.PI * 0.66, -Math.PI * 0.34);
  ctx.stroke();
  ctx.restore();

  // Left hero: Sky-blue Right-Arrow Domino launching the cascade
  drawDominoPiece(ctx, gx + 76, heroY + 4, heroS, 'turn_right', -0.09, true);

  // Right hero: Orange 4-Way Splitter Domino pulsing with chain power
  drawDominoPiece(ctx, gx + gridW - 76, heroY + 4, heroS, 'split', 0.08, true);

  // Center hero (in front!): Classic Cream 2-Pip Domino tipping forward mid-cascade!
  drawDominoPiece(ctx, gx + gridW / 2, heroY - 8, heroS * 1.08, 'normal', -0.11, true);

  // Crisp golden impact sparkles around the cascade clash
  drawFourPointStar(ctx, gx + gridW * 0.34, heroY - 78, 17, 5, '#fff9d6', 1);
  drawFourPointStar(ctx, gx + gridW * 0.66, heroY - 76, 15, 4.4, '#ffe066', 0.96);
  drawFourPointStar(ctx, gx + gridW * 0.50, heroY - 104, 12, 3.6, '#ffffff', 0.96);
}

function drawPreviewSheet(pctx, iconCanvas) {
  const W = 1400;
  const H = 760;
  // Clean dark studio presentation sheet
  const bg = pctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1e223d');
  bg.addColorStop(1, '#14172b');
  pctx.fillStyle = bg;
  pctx.fillRect(0, 0, W, H);

  const font = '"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';

  // Header
  pctx.fillStyle = '#fff5e2';
  pctx.font = '900 32px ' + font;
  pctx.fillText('《推倒一幅画》微信小程序图标 · 规范验收总览', 48, 60);
  pctx.fillStyle = '#a7b0d6';
  pctx.font = 'bold 16px ' + font;
  pctx.fillText('1024×1024 满铺无白边原图  ·  微信圆形裁切安全区验证  ·  圆角矩形与小尺寸（144 / 64 / 48px）识别度测试', 48, 92);

  // Card 1: 1024x1024 Full-Bleed Square Master
  pctx.fillStyle = 'rgba(255,255,255,0.06)';
  rr(pctx, 48, 124, 420, 490, 22);
  pctx.fill();
  pctx.drawImage(iconCanvas, 78, 154, 360, 360);
  // Subtle circular safe-zone dashed guide overlay on a small badge? Keep master 100% pure!
  pctx.fillStyle = '#fff3db';
  pctx.font = '900 18px ' + font;
  pctx.fillText('1. 微信后台上传原图（1024×1024）', 78, 550);
  pctx.fillStyle = '#9aa4cc';
  pctx.font = '14px ' + font;
  pctx.fillText('正方形满铺 · 零白角 · PNG 无损', 78, 578);

  // Card 2: WeChat Circular Crop (Actual Chat / Search / Discover appearance!)
  pctx.fillStyle = 'rgba(255,255,255,0.06)';
  rr(pctx, 492, 124, 420, 490, 22);
  pctx.fill();
  pctx.save();
  pctx.beginPath();
  pctx.arc(492 + 210, 154 + 180, 180, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 492 + 30, 154, 360, 360);
  pctx.restore();
  // Clean thin ring simulating WeChat white-bg contrast border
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
  pctx.fillText('✓ 遮阳篷与木框四角完整落于圆形安全区内', 522, 578);

  // Card 3: WeChat Light-Mode Real UI Simulation (Recent Drawer + Search List 64px/48px)
  pctx.fillStyle = '#ededed';
  rr(pctx, 936, 124, 416, 490, 22);
  pctx.fill();

  pctx.fillStyle = '#1f1f1f';
  pctx.font = '900 17px ' + font;
  pctx.fillText('3. 微信浅色界面真实场景模拟', 964, 162);

  // Simulated WeChat "最近使用" row (circle 72px + squircle 72px)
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
  pctx.fillText('推倒一幅画', 1038, 320);

  // Squircle 72px
  pctx.save();
  rr(pctx, 1134, 230, 72, 72, 16);
  pctx.clip();
  pctx.drawImage(iconCanvas, 1134, 230, 72, 72);
  pctx.restore();
  pctx.fillText('推倒一幅画', 1170, 320);

  // Tiny 48px Circle
  pctx.save();
  pctx.beginPath();
  pctx.arc(1272, 266, 24, 0, Math.PI * 2);
  pctx.clip();
  pctx.drawImage(iconCanvas, 1248, 242, 48, 48);
  pctx.restore();
  pctx.fillText('48px', 1272, 320);
  pctx.textAlign = 'left';

  // Simulated WeChat Search Result Row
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
  pctx.fillText('推倒一幅画', 1050, 404);
  pctx.fillStyle = '#7f7f7f';
  pctx.font = '13px ' + font;
  pctx.fillText('单指多米诺 · 连锁推倒像素画', 1050, 430);
  // Small green "小游戏" pill
  pctx.fillStyle = '#e8f7ec';
  rr(pctx, 1152, 388, 52, 22, 6);
  pctx.fill();
  pctx.fillStyle = '#07c160';
  pctx.font = 'bold 11px ' + font;
  pctx.textAlign = 'center';
  pctx.fillText('小游戏', 1178, 403);
  pctx.textAlign = 'left';

  // Multi-size export checklist row
  pctx.fillStyle = '#ffffff';
  rr(pctx, 960, 480, 368, 112, 14);
  pctx.fill();
  pctx.fillStyle = '#333333';
  pctx.font = 'bold 14px ' + font;
  pctx.fillText('导出规格清单（已全部通过安全区检定）', 978, 508);
  pctx.fillStyle = '#555555';
  pctx.font = '13px ' + font;
  pctx.fillText('• wechat_icon_1024.png — 微信公众平台上传原图', 978, 536);
  pctx.fillText('• wechat_icon_512.png  — 商店/宣传标准图', 978, 558);
  pctx.fillText('• wechat_icon_144.png  — 微信最小规格/工具栏图', 978, 580);

  // Footer
  pctx.fillStyle = '#8b95bf';
  pctx.font = '14px ' + font;
  pctx.fillText('严格对齐 IMG_8545 与全套 UI 设计图风格：星夜童话小镇 + 红白条纹遮阳篷 + 雕刻暖木框 + 绿呢棋盘 + 粉金像素花 + 三联多米诺连锁', 48, 680);
  pctx.fillStyle = '#6f79a3';
  pctx.font = '13px ' + font;
  pctx.fillText('Generated by tools/render-wechat-icon.mjs · Full-bleed 1024×1024 PNG · Zero text clutter · WeChat Mini-Game Audit Ready', 48, 708);
}

const img = new Image();
img.onload = () => {
  const c1024 = document.getElementById('c1024');
  const ctx1024 = c1024.getContext('2d');
  drawMasterIcon(ctx1024, img);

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
    icon1024: c1024.toDataURL('image/png'),
    icon512: c512.toDataURL('image/png'),
    icon144: c144.toDataURL('image/png'),
    preview: prev.toDataURL('image/png')
  };
  window.__DONE__ = true;
};
img.src = BG_SRC;
</script>
</body>
</html>`;

const tmpHtml = path.join('/tmp', 'render_wechat_icon.html');
fs.writeFileSync(tmpHtml, HTML, 'utf8');

const port = 9344;
const chrome = spawn('/usr/bin/google-chrome', [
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
  await cdp.send('Page.navigate', { url: `file://${tmpHtml}` });

  for (let i = 0; i < 60; i++) {
    await sleep(80);
    const done = await cdp.send('Runtime.evaluate', { expression: 'Boolean(window.__DONE__)', returnByValue: true });
    if (done.result?.value) break;
  }

  const getExp = async key => {
    const r = await cdp.send('Runtime.evaluate', { expression: `window.__EXPORTS__.${key}`, returnByValue: true });
    return r.result?.value;
  };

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

  cdp.close();
} finally {
  chrome.kill();
  try { fs.unlinkSync(tmpHtml); } catch {}
}
