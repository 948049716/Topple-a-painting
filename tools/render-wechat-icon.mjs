#!/usr/bin/env node
/**
 * Generate production WeChat Mini-Game app icons for 《推倒一幅画》
 * strictly matching the live game design:
 * - Starlit fairytale night village full-bleed background (ai_bg_night_village.jpg)
 * - Carved walnut-wood frame + red-and-cream scalloped awning (SKINS[0] warm_wood)
 * - Recessed sage-green felt playfield with calm 7x7 tile slots
 * - Exact Level 2 "爱心" (Heart) 2x2 HD sub-pixel painting (from levels_001_020.json + ART_PALETTE)
 *   rendered with unified #3b2216 storybook contour, grounded shadow & gallery gloss
 * - Current Plan B matte standing dominoes + AI-generated emblems
 *   (sky-blue royal-arrow turn, warm-cream single-dot normal, honey-amber 4-way starburst split)
 * - AI-generated gold star accents (icon_star_gold.png)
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
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { ART_PALETTE, SKINS } from '../minigame/src/core/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'design', 'ui-assets');
const SPRITES_DIR = path.join(OUT_DIR, 'ai-sprites');
const LEVELS_PATH = path.join(ROOT, 'minigame', 'levels', 'levels_001_020.json');

// Load high-res AI starlit night village background (fallback to minigame compressed bg)
const HI_RES_BG = path.join(OUT_DIR, 'ai-raw', 'ai_bg_night_village.jpg');
const FALLBACK_BG = path.join(ROOT, 'minigame', 'assets', 'bg_night_village.jpg');
const chosenBg = fs.existsSync(HI_RES_BG) ? HI_RES_BG : FALLBACK_BG;

function fileToDataUrl(filePath, mime) {
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

const bgDataUrl = fileToDataUrl(chosenBg, 'image/jpeg');
const arrowRightDataUrl = fileToDataUrl(path.join(SPRITES_DIR, 'domino_emblem_right.png'), 'image/png');
const splitEmblemDataUrl = fileToDataUrl(path.join(SPRITES_DIR, 'domino_emblem_split.png'), 'image/png');
const starGoldDataUrl = fileToDataUrl(path.join(SPRITES_DIR, 'icon_star_gold.png'), 'image/png');

// Load exact Level 2 ("爱心" / Heart) 2x2 HD pixel artwork directly from live level data
const levelsRaw = JSON.parse(fs.readFileSync(LEVELS_PATH, 'utf8'));
const levelsList = Array.isArray(levelsRaw) ? levelsRaw : levelsRaw.levels;
const heartLevel = levelsList.find(lv => lv.levelId === 2) || levelsList[1];
if (!heartLevel || !Array.isArray(heartLevel.hdArt)) {
  throw new Error('Failed to load Level 2 (爱心) hdArt from minigame/levels/levels_001_020.json');
}
// Trim trailing completely-empty rows (row 13 is empty in 14x14 Heart) for tight vertical centering
const heartHdRows = heartLevel.hdArt.filter(row => /[^.]/.test(row));
const warmWoodSkin = SKINS[0];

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
const ASSETS_SRC = {
  bg: ${JSON.stringify(bgDataUrl)},
  arrowRight: ${JSON.stringify(arrowRightDataUrl)},
  split: ${JSON.stringify(splitEmblemDataUrl)},
  starGold: ${JSON.stringify(starGoldDataUrl)}
};
const HEART_HD = ${JSON.stringify(heartHdRows)};
const ART_PALETTE = ${JSON.stringify(ART_PALETTE)};
const SKIN = ${JSON.stringify(warmWoodSkin)};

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

/**
 * Draw exact Level 2 "爱心" 2x2 HD sub-pixel painting using the live game's
 * ensureFusedCache 4-pass renderer (drop shadow + unified #3b2216 storybook contour +
 * zero-seam integer-snapped sub-pixels + crisp top highlight / bottom bevel + gentle gallery gloss).
 */
function drawFusedHeartArt(ctx, cx, topY, subSize) {
  const hdH = HEART_HD.length;
  const hdW = HEART_HD[0].length;
  const totalW = hdW * subSize;
  const totalH = hdH * subSize;
  const ox = Math.round(cx - totalW / 2);
  const oy = Math.round(topY);

  // Integer-snapped sub-pixel boundaries -> 0.0px seams
  const px = [];
  const py = [];
  for (let i = 0; i <= hdW; i++) px[i] = Math.round(ox + i * subSize);
  for (let j = 0; j <= hdH; j++) py[j] = Math.round(oy + j * subSize);

  const isFilled = (hx, hy) =>
    hy >= 0 && hy < hdH && hx >= 0 && hx < hdW && HEART_HD[hy][hx] !== '.';

  const outPx = Math.round(subSize * 0.28); // bold storybook contour matching live game

  ctx.save();

  // Soft warm rosy-gold glow cushion on sage felt behind the Heart
  const heartCy = oy + totalH * 0.46;
  const glow = ctx.createRadialGradient(cx, heartCy, 30, cx, heartCy, totalW * 0.64);
  glow.addColorStop(0, 'rgba(255, 244, 212, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 224, 186, 0.12)');
  glow.addColorStop(1, 'rgba(255, 224, 186, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, heartCy, totalW * 0.64, 0, Math.PI * 2);
  ctx.fill();

  // Pass 1: Soft grounded drop-shadow beneath finished sticker
  ctx.save();
  ctx.fillStyle = 'rgba(34, 20, 10, 0.30)';
  ctx.filter = 'blur(5px)';
  for (let hy = 0; hy < hdH; hy++) {
    for (let hx = 0; hx < hdW; hx++) {
      if (!isFilled(hx, hy)) continue;
      rr(
        ctx,
        px[hx] - outPx + 3,
        py[hy] - outPx + 10,
        (px[hx + 1] - px[hx]) + outPx * 2,
        (py[hy + 1] - py[hy]) + outPx * 2,
        outPx + 2
      );
      ctx.fill();
    }
  }
  ctx.restore();

  // Pass 2: Unified storybook dark-brown ink contour (#3b2216 matching canvas-renderer.js)
  ctx.fillStyle = '#3b2216';
  for (let hy = 0; hy < hdH; hy++) {
    for (let hx = 0; hx < hdW; hx++) {
      if (!isFilled(hx, hy)) continue;
      rr(
        ctx,
        px[hx] - outPx,
        py[hy] - outPx,
        (px[hx + 1] - px[hx]) + outPx * 2,
        (py[hy + 1] - py[hy]) + outPx * 2,
        Math.max(4, outPx)
      );
      ctx.fill();
    }
  }

  // Pass 3: Crisp zero-seam 2x2 sub-pixel artwork (exact Level 2 hdArt & ART_PALETTE)
  for (let hy = 0; hy < hdH; hy++) {
    for (let hx = 0; hx < hdW; hx++) {
      const ch = HEART_HD[hy][hx];
      if (ch === '.') continue;
      const rightFilled = isFilled(hx + 1, hy);
      const botFilled = isFilled(hx, hy + 1);
      ctx.fillStyle = ART_PALETTE[ch] || '#ef5a5f';
      ctx.fillRect(
        px[hx],
        py[hy],
        (px[hx + 1] - px[hx]) + (rightFilled ? 0.8 : 0),
        (py[hy + 1] - py[hy]) + (botFilled ? 0.8 : 0)
      );
    }
  }

  // Pass 4: Whisper-thin outer silhouette top highlight & bottom grounding bevel
  for (let hy = 0; hy < hdH; hy++) {
    for (let hx = 0; hx < hdW; hx++) {
      if (!isFilled(hx, hy)) continue;
      const w = px[hx + 1] - px[hx];
      const h = py[hy + 1] - py[hy];
      const topEmpty = !isFilled(hx, hy - 1);
      const botEmpty = !isFilled(hx, hy + 1);
      const leftEmpty = !isFilled(hx - 1, hy);
      const rightEmpty = !isFilled(hx + 1, hy);
      if (topEmpty) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fillRect(px[hx], py[hy], w, Math.max(3, h * 0.16));
      }
      if (leftEmpty) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(px[hx], py[hy], Math.max(2.5, w * 0.13), h);
      }
      if (botEmpty) {
        ctx.fillStyle = 'rgba(38, 12, 16, 0.22)';
        const bh = Math.max(3, h * 0.17);
        ctx.fillRect(px[hx], py[hy + 1] - bh, w, bh);
      }
      if (rightEmpty) {
        ctx.fillStyle = 'rgba(38, 12, 16, 0.12)';
        const rw = Math.max(2.5, w * 0.13);
        ctx.fillRect(px[hx + 1] - rw, py[hy], rw, h);
      }
    }
  }

  // Pass 5: Subtle diagonal gallery sheen clipped strictly to the Heart silhouette
  ctx.save();
  ctx.beginPath();
  for (let hy = 0; hy < hdH; hy++) {
    for (let hx = 0; hx < hdW; hx++) {
      if (!isFilled(hx, hy)) continue;
      ctx.rect(px[hx], py[hy], (px[hx + 1] - px[hx]) + 0.5, (py[hy + 1] - py[hy]) + 0.5);
    }
  }
  ctx.clip();
  const sheen = ctx.createLinearGradient(ox, oy, ox + totalW, oy + totalH);
  sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(0.52, 'rgba(255, 255, 255, 0.0)');
  sheen.addColorStop(1.0, 'rgba(54, 12, 20, 0.08)');
  ctx.fillStyle = sheen;
  ctx.fillRect(ox, oy, totalW, totalH);
  ctx.restore();

  ctx.restore();

  return {
    left: ox - outPx,
    top: oy - outPx,
    right: ox + totalW + outPx,
    bottom: oy + totalH + outPx
  };
}

/**
 * Draw one Plan B matte standing domino matching minigame/src/renderer/domino-cache.js
 * + AI-generated high-readability emblems (royal-blue arrow / amber 4-way starburst).
 */
function drawPlanBDomino(ctx, cx, cy, s, kind, assets, rotRad = 0, extraShadow = false) {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotRad) ctx.rotate(rotRad);
  const x = -s / 2;
  const y = -s / 2;
  const r = s * 0.23;
  const lip = s * 0.105;

  // 1) Soft grounded shadow
  ctx.save();
  ctx.fillStyle = extraShadow ? 'rgba(26, 14, 6, 0.42)' : 'rgba(34, 22, 10, 0.30)';
  ctx.filter = extraShadow ? 'blur(7px)' : 'blur(4px)';
  rr(ctx, x + 3, y + lip + (extraShadow ? 10 : 6), s, s, r);
  ctx.fill();
  ctx.restore();

  // Exact SKINS[0] warm_wood Plan B matte palette (with storybook outline for 48px icon contrast)
  let topCol = SKIN.normalTop;    // #faf4e8
  let botCol = SKIN.normalBot;    // #efe4ce
  let lipCol = SKIN.normalEdge;   // #cab694
  let strokeCol = '#3b1f0e';

  if (kind === 'turn_right') {
    topCol = SKIN.turnTop;        // #def0ff
    botCol = SKIN.turnBot;        // #c4e3fc
    lipCol = SKIN.turnEdge;       // #7eaed6
    strokeCol = '#223a5c';
  } else if (kind === 'split') {
    topCol = SKIN.splitTop;       // #ffe3ad
    botCol = SKIN.splitBot;       // #f8c878
    lipCol = SKIN.splitEdge;      // #d08838
    strokeCol = '#472107';
  }

  const outlineW = Math.max(4.8, s * 0.048);

  // 2) Tactile matte 3D bottom thickness
  ctx.fillStyle = lipCol;
  rr(ctx, x, y + lip, s, s, r);
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = outlineW;
  rr(ctx, x, y + lip, s, s, r);
  ctx.stroke();

  // 3) Calm matte standing face (soft vertical gradient, zero glossy glare)
  const g = ctx.createLinearGradient(x, y, x, y + s);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  rr(ctx, x, y, s, s, r);
  ctx.fill();

  // 4) Whisper-thin top inner sheen (exact domino-cache.js Plan B finish)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = Math.max(3, s * 0.026);
  rr(ctx, x + 4, y + 4, s - 8, s - 8, Math.max(6, r - 4));
  ctx.stroke();

  // 5) Storybook outer contour
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = outlineW;
  rr(ctx, x, y, s, s, r);
  ctx.stroke();

  // 6) Center emblem matching live game (Plan B single dot / AI royal-blue arrow / AI amber starburst)
  if (kind === 'normal') {
    const pipR = s * 0.115;
    // Subtle light catch below debossed dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 2.5, pipR, 0, Math.PI * 2);
    ctx.fill();
    // Warm matte walnut-tan centered micro-dot (tuned from #c4af8c for crisp 48px icon clarity)
    const dg = ctx.createRadialGradient(-pipR * 0.25, -pipR * 0.25, pipR * 0.1, 0, 0, pipR);
    dg.addColorStop(0, '#bfa37e');
    dg.addColorStop(0.62, '#997a54');
    dg.addColorStop(1, '#7c5d3b');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, pipR, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'turn_right') {
    const em = s * 0.74;
    ctx.drawImage(assets.arrowRight, -em / 2, -em / 2, em, em);
  } else if (kind === 'split') {
    const em = s * 0.82;
    ctx.drawImage(assets.split, -em / 2, -em / 2, em, em);
  }

  ctx.restore();
}

function drawMasterIcon(ctx, assets) {
  const S = 1024;
  ctx.clearRect(0, 0, S, S);

  const bgImg = assets.bg;
  const iw = bgImg.width;
  const ih = bgImg.height;

  // 1. FULL-BLEED AI STARLIT FAIRYTALE NIGHT VILLAGE (opaque square, zero white corners!)
  const cropY = Math.round(ih * 0.11);
  const cropH = Math.min(ih - cropY, iw);
  ctx.drawImage(bgImg, 0, cropY, iw, cropH, 0, 0, S, S);

  // Seamless feathered purple cloud deck from bottom of the AI painting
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

  // Gentle edge depth vignette + warm central fairytale glow behind wooden board
  const vig = ctx.createRadialGradient(S * 0.5, S * 0.52, S * 0.16, S * 0.5, S * 0.52, S * 0.66);
  vig.addColorStop(0, 'rgba(255, 224, 150, 0.26)');
  vig.addColorStop(0.55, 'rgba(40, 44, 88, 0.04)');
  vig.addColorStop(1, 'rgba(22, 24, 52, 0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, S, S);

  // Subtle sky starlight glints tucked cleanly inside circular safe zone around top arc
  drawFourPointStar(ctx, 274, 134, 15, 4.4, '#fff6d1', 0.96);
  drawFourPointStar(ctx, 742, 136, 16, 4.6, '#fff6d1', 0.96);
  drawFourPointStar(ctx, 512, 90, 11, 3.2, '#ffe9a8', 0.88);
  drawFourPointStar(ctx, 134, 294, 11, 3.2, '#fff4cf', 0.82);
  drawFourPointStar(ctx, 890, 304, 12, 3.5, '#fff4cf', 0.85);
  const skyDots = [
    [354, 116, 4], [658, 110, 4.2], [202, 192, 3.6], [826, 190, 3.8],
    [122, 434, 3.4], [902, 444, 3.4]
  ];
  ctx.fillStyle = '#fff5d4';
  for (const [dx, dy, dr] of skyDots) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. CARVED WARM WALNUT-WOOD BOARD FRAME (strictly inside WeChat 100% circular safe zone!)
  const bx = 186;
  const by = 222;
  const bw = 652;
  const bh = 622;
  const br = 58;

  // Ambient soft shadow beneath wooden board
  ctx.save();
  ctx.fillStyle = 'rgba(16, 12, 34, 0.52)';
  ctx.filter = 'blur(18px)';
  rr(ctx, bx + 4, by + 22, bw, bh, br);
  ctx.fill();
  ctx.restore();

  // Outer bottom wood thickness lip
  ctx.fillStyle = '#5a3118';
  rr(ctx, bx, by + 12, bw, bh, br);
  ctx.fill();
  ctx.strokeStyle = '#361a0c';
  ctx.lineWidth = 10;
  rr(ctx, bx, by + 12, bw, bh, br);
  ctx.stroke();

  // Main carved walnut-wood frame body (exact frame_board_wood palette)
  const woodGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  woodGrad.addColorStop(0, '#b36e3c');
  woodGrad.addColorStop(0.5, '#8b512c');
  woodGrad.addColorStop(1, '#6f3c1b');
  ctx.fillStyle = woodGrad;
  rr(ctx, bx, by, bw, bh, br);
  ctx.fill();

  // Directional hand-painted wood grain & bevel shading
  ctx.save();
  rr(ctx, bx, by, bw, bh, br);
  ctx.clip();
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

  ctx.strokeStyle = 'rgba(58, 28, 12, 0.22)';
  ctx.lineWidth = 3;
  for (const gxLine of [bx + 12, bx + 22, bx + bw - 22, bx + bw - 12]) {
    ctx.beginPath();
    ctx.moveTo(gxLine, by + 30);
    ctx.bezierCurveTo(gxLine - 2, by + bh * 0.35, gxLine + 2, by + bh * 0.7, gxLine, by + bh - 34);
    ctx.stroke();
  }
  for (const gyLine of [by + bh - 24, by + bh - 13]) {
    ctx.beginPath();
    ctx.moveTo(bx + 36, gyLine);
    ctx.bezierCurveTo(bx + bw * 0.35, gyLine - 2, bx + bw * 0.7, gyLine + 2, bx + bw - 36, gyLine);
    ctx.stroke();
  }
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

  // 3. RECESSED SAGE-GREEN FELT PLAYFIELD (exact SKINS[0] warm_wood felt)
  const pad = 34;
  const fx = bx + pad;
  const fy = by + pad;
  const fw = bw - pad * 2;
  const fh = bh - pad * 2;
  const fr = 34;

  // Inner wood rabbet rim matching frame_board_wood
  ctx.fillStyle = '#5f3419';
  rr(ctx, fx - 5, fy - 5, fw + 10, fh + 10, fr + 3);
  ctx.fill();

  const feltGrad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
  feltGrad.addColorStop(0, SKIN.feltBg);     // #a7b687
  feltGrad.addColorStop(1, SKIN.feltBgBot);  // #8fa470
  ctx.fillStyle = feltGrad;
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.fill();

  // Recessed felt inner shadow
  ctx.save();
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.clip();
  ctx.strokeStyle = 'rgba(52, 30, 14, 0.30)';
  ctx.lineWidth = 14;
  rr(ctx, fx + 2, fy + 4, fw - 4, fh - 4, fr);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = '#4b2a14';
  ctx.lineWidth = 6;
  rr(ctx, fx, fy, fw, fh, fr);
  ctx.stroke();

  // 4. CALM 7x7 RECESSED TILE SLOTS ON GREEN FELT (matching Level 2 "爱心" 7x7 grid!)
  const cols = 7;
  const rows = 7;
  const gap = 7;
  const cell = 67;
  const gridW = cols * cell + (cols - 1) * gap; // 511
  const gridH = rows * cell + (rows - 1) * gap; // 511
  const gx = fx + Math.round((fw - gridW) / 2);
  const gy = fy + Math.round((fh - gridH) / 2) + 16;

  ctx.save();
  rr(ctx, fx + 4, fy + 4, fw - 8, fh - 8, fr - 2);
  ctx.clip();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = gx + c * (cell + gap);
      const sy = gy + r * (cell + gap);
      ctx.fillStyle = 'rgba(54, 76, 40, 0.24)';
      rr(ctx, sx, sy, cell, cell, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(46, 66, 34, 0.14)';
      ctx.lineWidth = 2;
      rr(ctx, sx + 1, sy + 1, cell - 2, cell - 2, 12);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 5. HERO 2x2 HD PIXEL "爱心" (HEART) PAINTING — Exact Level 2 artwork!
  // Sized & positioned with generous breathing margins below the awning and above the domino cascade
  const heartBox = drawFusedHeartArt(ctx, S / 2, 294, 27.5);

  // 6. RED-AND-CREAM SCALLOPED AWNING OVER TOP OF WOOD BOARD (exact live game signature!)
  const awX = bx - 12;
  const awY = by - 48;
  const awW = bw + 24;
  const awTopH = 48;
  const numScallops = 7;
  const scW = awW / numScallops;

  // Awning drop shadow onto green felt
  ctx.save();
  ctx.fillStyle = 'rgba(34, 18, 8, 0.28)';
  ctx.beginPath();
  for (let i = 0; i < numScallops; i++) {
    const sx = awX + i * scW;
    ctx.arc(sx + scW / 2, awY + awTopH + 12, scW / 2, 0, Math.PI, false);
  }
  ctx.fill();
  ctx.restore();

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
    ctx.fillRect(sx + (isFirst ? 14 : 2), awY + 8, scW - (isFirst || isLast ? 16 : 4), 14);

    ctx.strokeStyle = '#361a0c';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 7. HERO FOREGROUND PLAN B DOMINO CASCADE (Hugging Heart's V-taper with crisp breathing margins!)
  const sideY = 740;
  const centerY = 766;
  const sideS = 122;
  const centerS = 128;

  // Delicate golden cascade arc floating cleanly in the open breathing gap between Heart tip and center domino
  const centerTopY = centerY - centerS / 2 - 4;
  const arcTopY = Math.round(heartBox.bottom + (centerTopY - heartBox.bottom) * 0.48);
  const arcR = 88;
  ctx.save();
  ctx.strokeStyle = '#ffe57f';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(S / 2, arcTopY + arcR, arcR, -Math.PI * 0.65, -Math.PI * 0.35);
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(S / 2, arcTopY + arcR, arcR, -Math.PI * 0.63, -Math.PI * 0.37);
  ctx.stroke();
  ctx.restore();

  // Left hero: Plan B Sky-Blue Turn Domino with AI Royal-Blue Right Arrow
  drawPlanBDomino(ctx, 312, sideY, sideS, 'turn_right', assets, -0.10, true);

  // Right hero: Plan B Honey-Amber Split Domino with AI 4-Way Amber Starburst
  drawPlanBDomino(ctx, 712, sideY, sideS, 'split', assets, 0.10, true);

  // Center hero (in front!): Plan B Warm-Cream Single-Dot Domino tipping mid-cascade
  drawPlanBDomino(ctx, S / 2, centerY, centerS, 'normal', assets, -0.09, true);

  // AI-generated gleaming gold star sparkles (strictly using icon_star_gold.png per design spec!)
  const drawGoldStar = (x, y, sz, rot = 0) => {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(assets.starGold, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  };
  // Hero upper-right gold star crest (echoing splash Heart gold frame) + balanced cascade pair
  drawGoldStar(740, 336, 52, 0.16);
  drawGoldStar(406, 686, 36, -0.14);
  drawGoldStar(618, 686, 36, 0.16);
  // Subtle crisp 4-point highlight glint beside upper-left specular corner of Heart
  drawFourPointStar(ctx, 286, 344, 16, 4.5, '#fff9db', 0.94);

  // Compute exact worst-case radial distance of core silhouette from WeChat circle center (512, 512)
  const distFromCenter = (px, py) => Math.hypot(px - S / 2, py - S / 2);
  const maxCoreRadius = Math.max(
    distFromCenter(awX + 32, awY + 32) + 32,               // awning top-left shoulder
    distFromCenter(awX + awW - 32, awY + 32) + 32,         // awning top-right shoulder
    distFromCenter(bx + br, by + bh + 12 - br) + br,       // wood frame bottom-left corner
    distFromCenter(bx + bw - br, by + bh + 12 - br) + br,  // wood frame bottom-right corner
    distFromCenter(S / 2, centerY + centerS / 2 + 16)      // center domino bottom lip
  );
  return { maxCoreRadius };
}

function drawPreviewSheet(pctx, iconCanvas) {
  const W = 1400;
  const H = 760;
  const bg = pctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1e223d');
  bg.addColorStop(1, '#14172b');
  pctx.fillStyle = bg;
  pctx.fillRect(0, 0, W, H);

  const font = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

  // Header
  pctx.fillStyle = '#fff5e2';
  pctx.font = '900 32px ' + font;
  pctx.fillText('《推倒一幅画》微信小游戏图标（爱心版）· 发布规范验收总览', 48, 60);
  pctx.fillStyle = '#a7b0d6';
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
  pctx.fillStyle = '#9aa4cc';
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
  pctx.fillText('✓ 遮阳篷、木框四角、高清爱心与三联骨牌全在安全区内', 522, 578);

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
  pctx.fillText('推倒一幅画', 1050, 404);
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
  pctx.fillStyle = '#8b95bf';
  pctx.font = '14px ' + font;
  pctx.fillText('严格对齐当前正式版视觉：星夜童话小镇 + 红白遮阳篷暖木框 + 7×7 绿呢棋盘 + 第2关 2×2 高清「爱心」画 + Plan B 磨砂骨牌与 AI 徽记', 48, 680);
  pctx.fillStyle = '#6f79a3';
  pctx.font = '13px ' + font;
  pctx.fillText('Generated by tools/render-wechat-icon.mjs · Full-bleed Opaque 1024×1024 PNG · Zero Text Clutter · WeChat Mini-Game Audit Ready', 48, 708);
}

(async () => {
  const [bg, arrowRight, split, starGold] = await Promise.all([
    loadImage(ASSETS_SRC.bg),
    loadImage(ASSETS_SRC.arrowRight),
    loadImage(ASSETS_SRC.split),
    loadImage(ASSETS_SRC.starGold)
  ]);
  const assets = { bg, arrowRight, split, starGold };

  const c1024 = document.getElementById('c1024');
  const ctx1024 = c1024.getContext('2d');
  const { maxCoreRadius } = drawMasterIcon(ctx1024, assets);

  // Verify 100% opaque (zero transparent pixels) on master 1024x1024
  const imgData = ctx1024.getImageData(0, 0, 1024, 1024).data;
  let minAlpha = 255;
  for (let i = 3; i < imgData.length; i += 4) {
    if (imgData[i] < minAlpha) minAlpha = imgData[i];
  }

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
    maxCoreRadius: Number(maxCoreRadius.toFixed(1)),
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
  const maxCoreRadius = await getExp('maxCoreRadius');
  if (minAlpha !== 255) {
    throw new Error(`Master icon is not 100% opaque (minAlpha=${minAlpha}); WeChat requires full-bleed opaque icons`);
  }
  if (maxCoreRadius > 475) {
    throw new Error(`Core icon silhouette extends too close to WeChat circular crop edge (maxCoreRadius=${maxCoreRadius}px > 475px)`);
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
    `QA check passed: opaque full-bleed (minAlpha=${minAlpha}), circular safe-zone maxRadius=${maxCoreRadius}px / 512px (${(512 - maxCoreRadius).toFixed(1)}px margin), Level 2 爱心 (${heartHdRows[0].length}x${heartHdRows.length} HD)`
  );

  cdp.close();
} finally {
  chrome.kill();
  try { fs.unlinkSync(tmpHtml); } catch {}
}
