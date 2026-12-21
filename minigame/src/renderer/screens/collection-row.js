// @ts-check
import { drawMiniArt, drawMiniSilhouette } from '../ui-widgets.js';
import { drawMiniArtDirect } from '../mini-art-cache.js';
import { roundRectPath } from '../domino-cache.js';
import { UI_COLORS } from '../ui-tokens.js';

/** @typedef {import('../canvas-renderer.js').CanvasRenderer} CanvasRenderer */
/** @param {CanvasRenderer} r @param {number} id */
export function collectionGroup(r, id) {
  const { levels, save } = r.engine;
  const start = Math.floor((id - 1) / 4) * 4;
  const end = Math.min(start + 4, levels.length);
  let missing = 0, gold = 0;
  for (let i = start; i < end; i++) {
    const key = levels[i].def.levelId;
    const record = save.data.clearedLevels[key];
    if (!record && key !== id) missing++;
    if (record?.perfect || (key === id && !r.engine.usedHelpInRun)) gold++;
  }
  return { start, end, missing, gold, perfect: gold === end - start };
}

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y
 * @param {number} size @param {boolean} gold */
function frame(ctx, x, y, size, gold) {
  roundRectPath(ctx, x - size / 2, y - size / 2, size, size, 4);
  ctx.fillStyle = gold ? UI_COLORS.gallery.cardGoldBg : UI_COLORS.goldFrame.innerHighlight;
  ctx.fill();
  ctx.lineWidth = gold ? 1.6 : 1;
  ctx.strokeStyle = gold ? UI_COLORS.gallery.cardGoldBorder : UI_COLORS.gallery.silhouetteFill;
  ctx.stroke();
}

/** @param {CanvasRenderer} r @param {CanvasRenderingContext2D} ctx
 * @param {number} id @param {number} y @param {number} nowMs */
export function drawCollectionRow(r, ctx, id, y, nowMs) {
  const { start, end, missing, gold, perfect } = collectionGroup(r, id);
  const { levels, save, collectionChange } = r.engine;
  const elapsed = collectionChange && r.endPanelOpenMs >= 0 ? nowMs - r.endPanelOpenMs : Infinity;
  const flight = collectionChange === 'new' && elapsed < 540;
  const landed = elapsed - (collectionChange === 'new' ? 540 : 0);
  const celebrate = !missing && (perfect || collectionChange === 'new');
  const x = r.logicalW / 2 - 108;
  const target = x + (id - start - 1) * 26;
  ctx.save();
  if (perfect && !flight) {
    ctx.strokeStyle = UI_COLORS.goldFrame.stop2;
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, x - 14, y - 14, (end - start) * 26 + 2, 28, 6);
    ctx.stroke();
  }
  for (let i = start; i < end; i++) {
    const level = levels[i];
    const current = level.def.levelId === id;
    const record = save.data.clearedLevels[level.def.levelId];
    const cx = x + (i - start) * 26;
    const dt = landed - (celebrate ? (i - start) * 60 : 0);
    const pulse = (celebrate || current) && dt > 0 && dt < 180 ? Math.sin(Math.PI * dt / 180) : 0;
    const cy = y - pulse * 2;
    const filled = (current || record) && !(current && flight);
    frame(ctx, cx, cy, 22 + pulse * 2, !!(filled && (record?.perfect || (current && !r.engine.usedHelpInRun))));
    if (filled) drawMiniArt(r, ctx, level, cx - 10, cy - 10, 20, 20);
    else drawMiniSilhouette(ctx, level, cx - 10, cy - 10, 20, 20,
      UI_COLORS.gallery.silhouetteFill, UI_COLORS.gallery.silhouetteContour);
  }
  const group = start / 4 + 1;
  const complete = id === levels.length && save.countCleared() === levels.length;
  const title = complete ? '全部 ' + end + ' 关通关' : missing ? '第 ' + group + ' 组 · 还差 ' + missing + ' 幅'
    : perfect ? '第 ' + group + ' 组 · 全金框' : '第 ' + group + ' 组集齐啦';
  ctx.textAlign = 'left';
  ctx.fillStyle = perfect ? UI_COLORS.goldFrame.lip : UI_COLORS.ink.primary;
  ctx.fillText(title, x + 100, y - 6);
  const next = !missing && end < levels.length && id === end && !save.data.clearedLevels[levels[end].def.levelId];
  ctx.fillStyle = UI_COLORS.ink.captionLight;
  ctx.fillText('金框 ' + gold + '/' + (end - start) + (next ? ' · 再集 4 幅' : ''), x + 100, y + 7);

  // Animate a copy, keeping the completed board and all hit boxes stationary.
  if (flight && elapsed >= 100) {
    const t = (elapsed - 100) / 440;
    const ease = t * t * (3 - 2 * t);
    const cx = target + (r.logicalW / 2 - target) * (1 - ease);
    const cy = y - (y - r.board.frameY - r.board.frameH * 0.78) * (1 - ease) - 24 * Math.sin(t * Math.PI);
    const size = 22 + 32 * (1 - ease);
    ctx.globalAlpha *= Math.min(1, t * 6);
    frame(ctx, cx, cy, size, !!save.data.clearedLevels[id]?.perfect);
    drawMiniArtDirect(ctx, levels[id - 1], cx - size / 2 + 1, cy - size / 2 + 1, size - 2, size - 2);
  }
  ctx.restore();
}
