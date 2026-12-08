// @ts-check
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */

/** Numeric direction codes matching `DIRS` order (`^`, `>`, `v`, `<`). */
/** @type {Readonly<Record<Dir, number>>} */
export const DIR_CODE = { '^': 0, '>': 1, 'v': 2, '<': 3 };

const DY_BY_CODE = [-1, 0, 1, 0];
const DX_BY_CODE = [0, 1, 0, -1];

/**
 * Shared zero-GC fast cascade simulation context used by both `isSolvableWithin` (tight-bound BFS)
 * and `solveResidualHint` (live residual hint solver).
 *
 * `typeCode` encoding:
 * - `0`: normal `'.'` (or null)
 * - `1..4`: turn `'^'`, `'>'`, `'v'`, `'<'`
 * - `5`: split `'+'`
 * - `6`: heavy `'2'` (2-hit: `0 -> 2` crack absorbs wave; `2 -> 1` topples and propagates)
 * - `7`: bridge `'='` (never falls, excluded from `presentIdx`, passes wave straight across)
 *
 * @typedef {{
 *   presentIdx: number[];
 *   heavyIdx: number[];
 *   typeCode: Uint8Array;
 *   scratchFallen: Uint8Array;
 *   encodeState: (f: Uint8Array) => string;
 *   hasStandingTarget: (f: Uint8Array, y: number, x: number, dir: Dir) => boolean;
 *   simFast: (base: Uint8Array, idx0: number, dirCode: number) => number;
 * }} FastSimContext
 */

/**
 * Create pre-allocated typed-array buffers and zero-GC simulation helpers for a compiled level.
 * @param {CompiledLevel} level
 * @returns {FastSimContext}
 */
export function createFastSimContext(level) {
  const { H, W, present, types, hasHeavy } = level;
  const n = H * W;

  /** @type {number[]} */
  const presentIdx = [];
  /** @type {number[]} */
  const heavyIdx = [];
  const typeCode = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const t = types[i];
    if (t === '^') typeCode[i] = 1;
    else if (t === '>') typeCode[i] = 2;
    else if (t === 'v') typeCode[i] = 3;
    else if (t === '<') typeCode[i] = 4;
    else if (t === '+') typeCode[i] = 5;
    else if (t === '2') typeCode[i] = 6;
    else if (t === '=') typeCode[i] = 7;

    if (!present[i] || t === '=') continue;
    presentIdx.push(i);
    if (t === '2') heavyIdx.push(i);
  }

  const pLen = presentIdx.length;
  const hLen = heavyIdx.length;
  const qCap = Math.max(n * 8, 1024);
  const qCell = new Int32Array(qCap);
  const qDir = new Uint8Array(qCap);
  const scratchFallen = new Uint8Array(n);

  /**
   * Compact state encoding (1 bit per required cell for fallen `1`, plus 1 bit per heavy cell for cracked `2`).
   * @param {Uint8Array} f
   * @returns {string}
   */
  const encodeState = f => {
    let s = '';
    for (let i = 0; i < pLen; i += 15) {
      let bits = 0;
      const end = i + 15 < pLen ? i + 15 : pLen;
      for (let j = i; j < end; j++) {
        if (f[presentIdx[j]] === 1) bits |= 1 << (j - i);
      }
      s += String.fromCharCode(33 + bits);
    }
    if (hasHeavy) {
      for (let i = 0; i < hLen; i += 15) {
        let bits = 0;
        const end = i + 15 < hLen ? i + 15 : hLen;
        for (let j = i; j < end; j++) {
          if (f[heavyIdx[j]] === 2) bits |= 1 << (j - i);
        }
        s += String.fromCharCode(33 + bits);
      }
    }
    return s;
  };

  /**
   * Check whether pushing `(y, x)` in `dir` reaches at least one standing domino (crossing bridges if any).
   * @param {Uint8Array} f
   * @param {number} y
   * @param {number} x
   * @param {Dir} dir
   * @returns {boolean}
   */
  const hasStandingTarget = (f, y, x, dir) => {
    const cellIdx = y * W + x;
    const tc = typeCode[cellIdx];
    if (tc === 6 && f[cellIdx] === 0) return false;

    /** @param {number} rc */
    const checkRay = rc => {
      const dy = DY_BY_CODE[rc];
      const dx = DX_BY_CODE[rc];
      let ny = y + dy;
      let nx = x + dx;
      while (ny >= 0 && nx >= 0 && ny < H && nx < W) {
        const ni = ny * W + nx;
        if (!present[ni]) return false;
        if (typeCode[ni] === 7) {
          ny += dy;
          nx += dx;
          continue;
        }
        return f[ni] !== 1;
      }
      return false;
    };

    const dCode = DIR_CODE[dir];
    if (tc === 5) {
      return checkRay(dCode) || checkRay((dCode + 3) & 3) || checkRay((dCode + 1) & 3);
    }
    const emitCode = tc >= 1 && tc <= 4 ? tc - 1 : dCode;
    return checkRay(emitCode);
  };

  /**
   * Simulate push `(idx0, dirCode)` into `scratchFallen`, returning total newly fallen required dominoes.
   * @param {Uint8Array} base
   * @param {number} idx0
   * @param {number} d0
   * @returns {number}
   */
  const simFast = (base, idx0, d0) => {
    scratchFallen.set(base);
    let head = 0;
    let tail = 0;
    qCell[tail] = idx0;
    qDir[tail] = d0;
    tail++;
    let newlyFallen = 0;

    while (head < tail) {
      const idx = qCell[head];
      const d = qDir[head];
      head++;
      const tc = typeCode[idx];
      const y = (idx / W) | 0;
      const x = idx - y * W;

      if (tc === 7) {
        const ny = y + DY_BY_CODE[d];
        const nx = x + DX_BY_CODE[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) {
            qCell[tail] = ni; qDir[tail] = d; tail++;
          }
        }
        continue;
      }

      if (scratchFallen[idx] === 1) continue;

      if (tc === 6) {
        if (scratchFallen[idx] === 0) {
          scratchFallen[idx] = 2;
          continue;
        }
        scratchFallen[idx] = 1;
        newlyFallen++;
        const ny = y + DY_BY_CODE[d];
        const nx = x + DX_BY_CODE[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) {
            qCell[tail] = ni; qDir[tail] = d; tail++;
          }
        }
        continue;
      }

      scratchFallen[idx] = 1;
      newlyFallen++;

      if (tc === 5) {
        const dL = (d + 3) & 3;
        const dR = (d + 1) & 3;
        let ny = y + DY_BY_CODE[d];
        let nx = x + DX_BY_CODE[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = d; tail++; }
        }
        ny = y + DY_BY_CODE[dL];
        nx = x + DX_BY_CODE[dL];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = dL; tail++; }
        }
        ny = y + DY_BY_CODE[dR];
        nx = x + DX_BY_CODE[dR];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = dR; tail++; }
        }
      } else {
        const emit = tc === 0 ? d : tc - 1;
        const ny = y + DY_BY_CODE[emit];
        const nx = x + DX_BY_CODE[emit];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && (scratchFallen[ni] !== 1 || typeCode[ni] === 7) && tail < qCap) { qCell[tail] = ni; qDir[tail] = emit; tail++; }
        }
      }
    }
    return newlyFallen;
  };

  return { presentIdx, heavyIdx, typeCode, scratchFallen, encodeState, hasStandingTarget, simFast };
}
