// Review files live outside the game. Reuse the game's drawing operations for
// scale and palette parity. The enlarged proof omits the frame and animation.
import { compileLevel } from '../../minigame/src/core/simulator.js';
import { drawMiniArtDirect } from '../../minigame/src/renderer/mini-art-cache.js';
import { drawMiniSilhouette } from '../../minigame/src/renderer/ui-widgets.js';
import { drawArtSeams } from '../../minigame/src/renderer/art-contour.js';

const escapeText = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const round = x => Math.round(x * 100) / 100;
const box = (x, y, w, h, fill, r = 0) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${r}" fill="${fill}"/>`;
const text = (x, y, label, size = 14, color = '#48301f') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${escapeText(label)}</text>`;
const svg = (width, height, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui,sans-serif">${content}</svg>`;

function picture(art, x, y, size, silhouette = false) {
  const lv = compileLevel({ art, types: art.map(row => '.'.repeat(row.length)) });
  let content = '';
  const ctx = {
    save() {}, restore() {},
    fillRect(left, top, w, h) { content += box(left, top, w, h, this.fillStyle); }
  };
  if (silhouette) {
    drawMiniSilhouette(ctx, lv, x, y, size, size, '#584434', '#584434');
  } else {
    drawMiniArtDirect(ctx, lv, x, y, size, size);
    if (size > 64) {
      const step = (size - 2) / Math.max(lv.W, lv.H);
      const edges = (p, n) => Array.from({ length: n + 1 }, (_, i) => p + (size - n * step) / 2 + i * step);
      drawArtSeams(ctx, lv.colors, lv.W, lv.H, edges(x, lv.W), edges(y, lv.H), Math.max(1, step * 0.085));
    }
  }
  return content;
}

const pct = value => (value * 100).toFixed(1) + '%';
const openings = item => item.opening ? `${item.opening.wins} 种 · ${pct(item.opening.rate)}`
  : item.limit ? '三推以上另测' : '草稿未排牌';

export function reviewSheet(rows) {
  const width = 760, height = 64 + 176 * rows.length;
  let body = box(0, 0, width, height, '#f0e7d7');
  for (const [x, label] of [[28, '原稿'], [198, '本轮'], [352, '剪影'], [416, '缩略图'], [515, '画稿与起手复核']]) {
    body += text(x, 39, label, 16);
  }
  rows.forEach((item, i) => {
    const { art, before, metrics: m } = item;
    const y = 56 + i * 176;
    body += box(12, y, width - 24, 166, '#fbf3e1', 12);
    body += before ? picture(before.art, 27, y + 17, 132) : text(56, y + 88, '无对照稿');
    body += picture(art, 195, y + 17, 132);
    body += picture(art, 344, y + 54, 58, true);
    body += box(412, y + 51, 64, 64, '#a3bb84', 8) + picture(art, 421, y + 60, 46);
    body += text(502, y + 29, `${item.card}  ·  ${item.id}  ${[...item.name].slice(0, 9).join('')}`, 16);
    body += text(502, y + 53, `${m.width}×${m.height}   ${m.colors} 色   ${m.cells} 格`);
    body += text(502, y + 75, `浑浊接缝 ${pct(m.muddySeamRatio)}   黑边 ${pct(m.darkBorderRatio)}`);
    body += text(502, y + 97, `单格色点 ${pct(m.speckleRatio)}${m.warnings.length ? '   需复看' : ''}`, 14, m.warnings.length ? '#a03a18' : '#48301f');
    if (before) body += text(502, y + 122, '原稿起手  ' + openings(before));
    body += text(502, y + 144, '本轮起手  ' + openings(item), 14, item.alerts.length ? '#ae371a' : '#266547');
  });
  return svg(width, height, body);
}

// Only these two fields cross the blind-review boundary, never the answer key.
export function blindSheet(rows) {
  const cols = Math.min(4, rows.length);
  const w = 84 * cols, h = 98 * Math.ceil(rows.length / cols);
  let body = box(0, 0, w, h, '#fbf3e1');
  rows.forEach(({ card, art }, i) => {
    const x = (i % cols) * 84, y = Math.floor(i / cols) * 98;
    body += box(x + 10, y + 8, 64, 64, '#a3bb84', 8);
    body += picture(art, x + 19, y + 17, 46) + text(x + 27, y + 90, card);
  });
  return svg(w, h, body);
}
