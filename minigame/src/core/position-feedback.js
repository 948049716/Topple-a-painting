// @ts-check
import { solveResidualHint } from './hint.js';
import { countStandingComponents } from './simulator.js';

/**
 * Advice must never spend a hint or mistake a search timeout for failure.
 * @param {import('../../../types/domain.d.ts').CompiledLevel} level
 * @param {Uint8Array} fallen
 * @param {number} left
 * @param {number} [budgetMs]
 * @returns {{status:'BLOCKED',groups:number}|{status:'FOUND',cellIndex:number}|{status:'UNKNOWN'}}
 */
export function assessPosition(level, fallen, left, budgetMs = 5) {
  const { H, W, present, types } = level;
  const groups = countStandingComponents(H, W, present, fallen, Infinity, types);
  if (!groups || left <= 0) return { status: 'UNKNOWN' };
  if (groups > left) return { status: 'BLOCKED', groups };
  if (left > 2) return { status: 'UNKNOWN' };
  const result = solveResidualHint(level, fallen, left, 1200, budgetMs);
  if (result.status === 'UNSOLVABLE') return { status: 'BLOCKED', groups };
  if (result.status === 'FOUND') return { status: 'FOUND', cellIndex: result.y * W + result.x };
  return { status: 'UNKNOWN' };
}
