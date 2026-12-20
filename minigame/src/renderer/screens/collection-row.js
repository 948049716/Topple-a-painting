// @ts-check
import { drawMiniArt, drawMiniSilhouette } from '../ui-widgets.js';
import { UI_COLORS } from '../ui-tokens.js';

/**
 * @param {import('../canvas-renderer.js').CanvasRenderer} r
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} id
 * @param {number} y
 */
export function drawCollectionRow(r, ctx, id, y) {
  const start = Math.floor((id - 1) / 4) * 4;
  const cleared = r.engine.save.data.clearedLevels;
  let missing = 0;
  const x = r.logicalW / 2 - 100;
  for (let j = 0; j < 4; j++) {
    const level = r.engine.levels[start + j];
    if (!level) continue;
    const left = x + j * 24;
    if (cleared[level.def.levelId] || level.def.levelId === id) {
      drawMiniArt(r, ctx, level, left, y - 10, 20, 20);
    } else {
      missing++;
      drawMiniSilhouette(ctx, level, left, y - 10, 20, 20,
        UI_COLORS.gallery.silhouetteFill, UI_COLORS.gallery.silhouetteContour);
    }
  }
  ctx.textAlign = 'left';
  ctx.fillText(missing ? `再点亮 ${missing} 幅集齐一排` : '这一排集齐啦！', x + 100, y);
  ctx.textAlign = 'center';
}
