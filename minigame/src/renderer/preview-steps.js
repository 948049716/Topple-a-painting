// @ts-check
import { DV } from '../core/constants.js';
import { simulatePush, turnLeft, turnRight } from '../core/simulator.js';

/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').CascadeEvent} CascadeEvent */

/** @type {WeakMap<Uint8Array, {level:CompiledLevel, index:number, dir:Dir, route:{ steps:CascadeEvent[], stops:number[] }}>} */
const cache = new WeakMap();

/**
 * Engine pushes and undo replace the entire fallen snapshot, so a held gesture
 * can reuse its wave until the direction, start or snapshot changes.
 * @param {CompiledLevel} level
 * @param {Uint8Array} fallen
 * @param {number} index
 * @param {Dir} dir
 */
export function previewSteps(level, fallen, index, dir) {
  const { H, W, present, types } = level;
  if (!present[index] || fallen[index] === 1 || types[index] === '=' ||
      (types[index] === '2' && fallen[index] === 0)) return { steps: [], stops: [] };
  const hit = cache.get(fallen);
  if (hit && hit.level === level && hit.index === index && hit.dir === dir) return hit.route;
  const wave = simulatePush(H, W, present, types, fallen, Math.floor(index / W), index % W, dir, 4);
  const stops = new Set();
  for (const e of wave.events) {
    if (e.kind === 'crack' || e.layer >= 4) continue;
    const d = e.fallDir;
    const dirs = types[e.cellIndex] === '+' ? [d, turnLeft(d), turnRight(d)] : [d];
    for (const out of dirs) {
      const [dy, dx] = DV[out];
      const x = e.x + dx, y = e.y + dy;
      if (x >= 0 && x < W && y >= 0 && y < H && fallen[y * W + x] === 1) stops.add(y * W + x);
    }
  }
  const seen = new Set([index]);
  const steps = wave.events.filter(e => {
    if (seen.has(e.cellIndex)) return false;
    seen.add(e.cellIndex);
    return true;
  });
  const route = { steps, stops: [...stops] };
  cache.set(fallen, { level, index, dir, route });
  return route;
}
