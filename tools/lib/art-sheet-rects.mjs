// Send the documentation renderer the same drawing operations as the gallery.
import { readFileSync } from 'node:fs';
import { compileLevel } from '../../minigame/src/core/simulator.js';
import { drawMiniArtDirect } from '../../minigame/src/renderer/mini-art-cache.js';

const requests = JSON.parse(readFileSync(0, 'utf8'));
const result = {};
for (const [id, { art, step }] of Object.entries(requests)) {
  const level = compileLevel({ art, types: art.map(row => '.'.repeat(row.length)) });
  const w = level.W * step + 2;
  const h = level.H * step + 2;
  const rects = [];
  const ctx = {
    save() {}, restore() {},
    fillRect(x, y, width, height) {
      let color = this.fillStyle;
      if (color.startsWith('rgba(')) {
        const [r, g, b, a] = color.slice(5, -1).split(',').map(Number);
        color = [r, g, b, Math.round(255 * a)];
      }
      rects.push([x, y, width, height, color]);
    }
  };
  drawMiniArtDirect(ctx, level, -w / 2, -h / 2, w, h);
  result[id] = rects;
}
process.stdout.write(JSON.stringify(result));
