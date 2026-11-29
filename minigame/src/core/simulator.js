// @ts-check
import { DIRS, DV } from './constants.js';

/** @typedef {import('../../../types/domain.d.ts').Dir} Dir */
/** @typedef {import('../../../types/domain.d.ts').DominoCellType} DominoCellType */
/** @typedef {import('../../../types/domain.d.ts').LevelDef} LevelDef */
/** @typedef {import('../../../types/domain.d.ts').CompiledLevel} CompiledLevel */
/** @typedef {import('../../../types/domain.d.ts').CascadeEvent} CascadeEvent */
/** @typedef {import('../../../types/domain.d.ts').SimulateResult} SimulateResult */

/**
 * Rotate direction 90 degrees counter-clockwise.
 * @param {Dir} d
 * @returns {Dir}
 */
export function turnLeft(d) {
  return DIRS[(DIRS.indexOf(d) + 3) % 4];
}

/**
 * Rotate direction 90 degrees clockwise.
 * @param {Dir} d
 * @returns {Dir}
 */
export function turnRight(d) {
  return DIRS[(DIRS.indexOf(d) + 1) % 4];
}

/**
 * Compile a declarative LevelDef JSON into flat typed arrays for fast simulation.
 * @param {LevelDef} def
 * @returns {CompiledLevel}
 */
export function compileLevel(def) {
  const H = def.art.length;
  const W = def.art[0].length;
  const present = new Uint8Array(W * H);
  /** @type {DominoCellType[]} */
  const types = new Array(W * H).fill(null);
  /** @type {(string | null)[]} */
  const colors = new Array(W * H).fill(null);
  let total = 0;

  for (let y = 0; y < H; y++) {
    const aRow = def.art[y];
    const tRow = def.types[y];
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const ch = aRow[x];
      if (ch !== '.') {
        present[i] = 1;
        colors[i] = ch;
        const tc = tRow[x];
        types[i] = /** @type {DominoCellType} */ (tc === ' ' ? '.' : tc);
        total++;
      }
    }
  }
  /** @type {1 | 2} */
  let hdScale = 1;
  let hdW = W;
  let hdH = H;
  /** @type {(string | null)[]} */
  let hdColors = colors;

  if (
    Array.isArray(def.hdArt) &&
    def.hdArt.length === H * 2 &&
    def.hdArt[0] &&
    def.hdArt[0].length === W * 2
  ) {
    hdScale = 2;
    hdW = W * 2;
    hdH = H * 2;
    hdColors = new Array(hdW * hdH).fill(null);
    for (let hy = 0; hy < hdH; hy++) {
      const hRow = def.hdArt[hy];
      for (let hx = 0; hx < hdW; hx++) {
        const ch = hRow[hx];
        if (ch && ch !== '.') {
          hdColors[hy * hdW + hx] = ch;
        }
      }
    }
  }

  return { def, H, W, present, types, colors, hdScale, hdW, hdH, hdColors, total };
}

/**
 * Shared deterministic BFS domino cascade simulator (used by runtime, generator & verifier).
 * Pure function: does not mutate `fallen`.
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @param {number} y0
 * @param {number} x0
 * @param {Dir} d0
 * @returns {SimulateResult}
 */
export function simulatePush(H, W, present, types, fallen, y0, x0, d0) {
  const nextFallen = new Uint8Array(fallen);
  /** @type {CascadeEvent[]} */
  const events = [];
  /** @type {[number, number, Dir, number][]} */
  const queue = [[y0, x0, d0, 0]];
  let maxLayer = 0;

  for (let qi = 0; qi < queue.length; qi++) {
    const [y, x, d, layer] = queue[qi];
    if (y < 0 || x < 0 || y >= H || x >= W) continue;
    const i = y * W + x;
    if (!present[i] || nextFallen[i]) continue;

    nextFallen[i] = 1;
    const tp = types[i];
    /** @type {Dir} */
    const fallDir = (tp === '.' || tp === '+' || tp === null) ? d : tp;
    events.push({ cellIndex: i, y, x, fallDir, layer });
    if (layer > maxLayer) maxLayer = layer;

    /** @type {Dir[]} */
    const emits = tp === '+' ? [d, turnLeft(d), turnRight(d)] : [fallDir];
    for (const e of emits) {
      const [dy, dx] = DV[e];
      queue.push([y + dy, x + dx, e, layer + 1]);
    }
  }
  return { nextFallen, events, maxLayer };
}

/**
 * Count standing dominoes remaining on the board.
 * @param {Uint8Array} present
 * @param {Uint8Array} fallen
 * @returns {number}
 */
export function countStanding(present, fallen) {
  let left = 0;
  for (let i = 0; i < present.length; i++) {
    if (present[i] && !fallen[i]) left++;
  }
  return left;
}

/**
 * Enumerate all legal pushes from a given fallen state.
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @returns {[number, number, Dir][]}
 */
export function listLegalPushes(H, W, present, types, fallen) {
  /** @type {[number, number, Dir][]} */
  const out = [];
  for (let i = 0; i < H * W; i++) {
    if (!present[i] || fallen[i]) continue;
    const t = types[i];
    const y = Math.floor(i / W);
    const x = i % W;
    if (t === '.' || t === '+' || t === null) {
      for (const d of DIRS) out.push([y, x, d]);
    } else {
      out.push([y, x, t]);
    }
  }
  return out;
}

/**
 * Count 4-connected components of still-standing dominoes, stopping early once `cap` is exceeded.
 * Every push topples one orthogonally connected set of standing dominoes, so this count is an
 * admissible lower bound on the pushes still required to clear the board.
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {Uint8Array} fallen
 * @param {number} [cap=Infinity]
 * @returns {number}
 */
export function countStandingComponents(H, W, present, fallen, cap = Infinity) {
  const n = H * W;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  let comps = 0;
  for (let s = 0; s < n; s++) {
    if (!present[s] || fallen[s] || seen[s]) continue;
    comps++;
    if (comps > cap) return comps;
    let sp = 0;
    stack[sp++] = s;
    seen[s] = 1;
    while (sp > 0) {
      const u = stack[--sp];
      const y = (u / W) | 0;
      const x = u - y * W;
      if (y > 0) { const v = u - W; if (present[v] && !fallen[v] && !seen[v]) { seen[v] = 1; stack[sp++] = v; } }
      if (y < H - 1) { const v = u + W; if (present[v] && !fallen[v] && !seen[v]) { seen[v] = 1; stack[sp++] = v; } }
      if (x > 0) { const v = u - 1; if (present[v] && !fallen[v] && !seen[v]) { seen[v] = 1; stack[sp++] = v; } }
      if (x < W - 1) { const v = u + 1; if (present[v] && !fallen[v] && !seen[v]) { seen[v] = 1; stack[sp++] = v; } }
    }
  }
  return comps;
}

/**
 * Check if pushing cell `idx` in direction `dir` emits into at least one standing neighbor.
 * @param {number} H
 * @param {number} W
 * @param {Uint8Array} present
 * @param {readonly DominoCellType[]} types
 * @param {Uint8Array} fallen
 * @param {number} y
 * @param {number} x
 * @param {Dir} dir
 * @returns {boolean}
 */
function hasStandingTarget(H, W, present, types, fallen, y, x, dir) {
  const tp = types[y * W + x];
  if (tp === '+') {
    const dirs = [dir, turnLeft(dir), turnRight(dir)];
    for (let k = 0; k < 3; k++) {
      const [dy, dx] = DV[dirs[k]];
      const ny = y + dy;
      const nx = x + dx;
      if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
        const ni = ny * W + nx;
        if (present[ni] && !fallen[ni]) return true;
      }
    }
    return false;
  }
  const emit = (tp === '.' || tp === null) ? dir : tp;
  const [dy, dx] = DV[emit];
  const ny = y + dy;
  const nx = x + dx;
  if (ny < 0 || nx < 0 || ny >= H || nx >= W) return false;
  const ni = ny * W + nx;
  return Boolean(present[ni] && !fallen[ni]);
}

/**
 * Exact BFS solvability check within at most `k` pushes from `startFallen`.
 * Returns true if solvable, false if proven unsolvable, or null if state budget exceeded.
 *
 * Uses three mathematically sound (zero false-negative) speedups:
 * 1. Global visited dedup across depths (revisiting a state at deeper depth has strictly fewer pushes left);
 * 2. Standing connected-component lower bound (one push topples at most one 4-connected component);
 * 3. Dead-end push collapsing (multiple single-cell pushes on the same domino produce the identical state,
 *    and on the final push cannot clear > 1 standing dominoes).
 * @param {CompiledLevel} level
 * @param {Uint8Array} startFallen
 * @param {number} k
 * @param {number} [maxStates=400000]
 * @returns {boolean | null}
 */
export function isSolvableWithin(level, startFallen, k, maxStates = 400000) {
  const { H, W, present, types, total } = level;
  const n = H * W;
  const startStanding = countStanding(present, startFallen);
  if (startStanding === 0) return true;
  if (k <= 0) return false;
  if (countStandingComponents(H, W, present, startFallen, k) > k) return false;

  // Compact bit-encoding of fallen states (1 char per 15 cells) for fast Map/Set keys
  const presentIdx = [];
  for (let i = 0; i < n; i++) if (present[i]) presentIdx.push(i);
  const pLen = presentIdx.length;

  /** @param {Uint8Array} f */
  const encodeState = f => {
    let s = '';
    for (let i = 0; i < pLen; i += 15) {
      let bits = 0;
      const end = i + 15 < pLen ? i + 15 : pLen;
      for (let j = i; j < end; j++) {
        if (f[presentIdx[j]]) bits |= 1 << (j - i);
      }
      s += String.fromCharCode(33 + bits);
    }
    return s;
  };

  // Pre-allocated scratch buffers for zero-GC cascade simulation inside BFS
  const qCell = new Int32Array(n * 4);
  const qDir = new Uint8Array(n * 4);
  const scratchFallen = new Uint8Array(n);
  const dirCode = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  const dyByCode = [-1, 0, 1, 0];
  const dxByCode = [0, 1, 0, -1];
  const typeCode = new Uint8Array(n); // 0=., 1=^, 2=>, 3=v, 4=<, 5=+
  for (let i = 0; i < n; i++) {
    const t = types[i];
    if (t === '^') typeCode[i] = 1;
    else if (t === '>') typeCode[i] = 2;
    else if (t === 'v') typeCode[i] = 3;
    else if (t === '<') typeCode[i] = 4;
    else if (t === '+') typeCode[i] = 5;
  }

  /**
   * Simulate push into `scratchFallen`, returning total newly fallen dominoes.
   * @param {Uint8Array} base
   * @param {number} idx0
   * @param {number} d0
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
      if (scratchFallen[idx]) continue;
      scratchFallen[idx] = 1;
      newlyFallen++;

      const tc = typeCode[idx];
      const y = (idx / W) | 0;
      const x = idx - y * W;

      if (tc === 5) {
        const dL = (d + 3) & 3;
        const dR = (d + 1) & 3;
        // Forward
        let ny = y + dyByCode[d];
        let nx = x + dxByCode[d];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && !scratchFallen[ni]) { qCell[tail] = ni; qDir[tail] = d; tail++; }
        }
        // Left
        ny = y + dyByCode[dL];
        nx = x + dxByCode[dL];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && !scratchFallen[ni]) { qCell[tail] = ni; qDir[tail] = dL; tail++; }
        }
        // Right
        ny = y + dyByCode[dR];
        nx = x + dxByCode[dR];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && !scratchFallen[ni]) { qCell[tail] = ni; qDir[tail] = dR; tail++; }
        }
      } else {
        const emit = tc === 0 ? d : tc - 1;
        const ny = y + dyByCode[emit];
        const nx = x + dxByCode[emit];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W) {
          const ni = ny * W + nx;
          if (present[ni] && !scratchFallen[ni]) { qCell[tail] = ni; qDir[tail] = emit; tail++; }
        }
      }
    }
    return newlyFallen;
  };

  /** @type {Set<string>} */
  const visited = new Set([encodeState(startFallen)]);
  /** @type {{ state: Uint8Array; standing: number }[]} */
  let frontier = [{ state: startFallen, standing: startStanding }];

  for (let depth = 1; depth <= k; depth++) {
    const pushesLeft = k - depth;
    /** @type {{ state: Uint8Array; standing: number }[]} */
    const nextFrontier = [];

    for (let fi = 0; fi < frontier.length; fi++) {
      const { state: st, standing } = frontier[fi];

      for (let pi = 0; pi < pLen; pi++) {
        const cellIdx = presentIdx[pi];
        if (st[cellIdx]) continue;
        const tc = typeCode[cellIdx];
        const y = (cellIdx / W) | 0;
        const x = cellIdx - y * W;

        const dirsToTry = tc >= 1 && tc <= 4 ? [DIRS[tc - 1]] : DIRS;
        let testedDeadEnd = false;

        for (let di = 0; di < dirsToTry.length; di++) {
          const dir = dirsToTry[di];
          const hitsNeighbor = hasStandingTarget(H, W, present, types, st, y, x, dir);
          if (!hitsNeighbor) {
            if (pushesLeft === 0 && standing > 1) continue;
            if (testedDeadEnd) continue;
            testedDeadEnd = true;
          }

          const fallenNow = simFast(st, cellIdx, dirCode[dir]);
          const rem = standing - fallenNow;
          if (rem === 0) return true;
          if (pushesLeft === 0) continue;

          const key = encodeState(scratchFallen);
          if (visited.has(key)) continue;
          visited.add(key);

          if (countStandingComponents(H, W, present, scratchFallen, pushesLeft) > pushesLeft) {
            continue;
          }
          nextFrontier.push({ state: new Uint8Array(scratchFallen), standing: rem });
          if (nextFrontier.length > maxStates) return null;
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) return false;
  }
  return false;
}
