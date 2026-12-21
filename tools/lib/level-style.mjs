// @ts-check
/**
 * Shared pixel-art & level-design consistency gate (Style Ratchet + Source/Pack Sync).
 *
 * Enforces docs/specs/art-and-level-style-guide.md across all future human & AI iterations:
 *   - New or modified levels MUST satisfy strict palette (<= 7 colors) & contrast (muddy seam <= 10%) limits.
 *   - Legacy levels listed in design/level_style_baseline.json are temporarily grandfathered ONLY while
 *     their `artHash` is unchanged; the moment an AI edits a legacy level's art, its exemption expires
 *     automatically and it must be cleaned up and removed from the baseline (ratchet only shrinks).
 *   - Lv.21-100 `design/levels/*.src.mjs` entries must match `minigame/levels/*.json` on metadata,
 *     art, and special-mechanic counts (heavies / bridges) so source and packs never drift again.
 */
import crypto from 'node:crypto';
import { ART_PALETTE, DIRS, DV, MAX_GRID_DIM } from '../../minigame/src/core/constants.js';

export const STYLE_LIMITS = {
  /** Max distinct ART_PALETTE colors per new/edited level (target: 4-7) */
  maxColors: 7,
  maxDarkBorderRatio: 0.40,
  maxCells: 244,
  /** Adjacent different-color pairs with BOTH |Δluma| < 0.06 AND |ΔR|+|ΔG|+|ΔB| < 110 */
  muddyLumaDelta: 0.06,
  muddyRgbDist: 110,
  /** Max share of muddy low-contrast seams per new/edited level */
  maxMuddySeamRatio: 0.10,
  /** Advisory warning threshold for single-cell 4-neighbor speckle */
  maxSpeckleWarnRatio: 0.12,
  /** Hard cap on split-domino (`+`) share of playable tiles to preserve gameplay rhythm */
  maxSplitRatio: 0.25,
  /** Lv.1..50 must stay pure core mechanics (no heavy `2` or bridge `=` tiles) */
  coreOnlyMaxLevelId: 50
};

/** @type {Record<string, [number, number, number]>} */
const RGB_OF = {};
/** @type {Record<string, number>} */
const LUMA_OF = {};
for (const [code, hex] of Object.entries(ART_PALETTE)) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  RGB_OF[code] = [r, g, b];
  LUMA_OF[code] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Check the source grid before compilation so short rows and disconnected chunks
 * cannot be silently truncated or treated as playable dominoes.
 * @param {string[]} art
 * @param {number} id
 */
export function inspectArtGrid(art, id) {
  const fail = reason => { throw new Error(`Lv.${id} ${reason}`); };
  if (!Array.isArray(art) || !art.every(row => typeof row === 'string')) fail('expected an array of strings');
  const H = art.length;
  const W = art[0]?.length ?? 0;
  if (W < 4 || H < 4 || W > MAX_GRID_DIM || H > MAX_GRID_DIM) fail(`invalid dimensions ${W}x${H}`);
  const filled = new Set();
  for (let y = 0; y < H; y++) {
    if (art[y].length !== W) fail(`row ${y + 1} has width ${art[y].length}, expected ${W}`);
    for (let x = 0; x < W; x++) {
      const ch = art[y][x];
      if (ch === '.') continue;
      if (!Object.hasOwn(ART_PALETTE, ch)) fail(`unknown color "${ch}" at row ${y + 1}, column ${x + 1}`);
      filled.add(y * W + x);
    }
  }
  if (filled.size < 2 || filled.size > STYLE_LIMITS.maxCells) fail(`invalid filled cell count ${filled.size}`);

  const queue = [filled.values().next().value];
  filled.delete(queue[0]);
  let border = 0, dark = 0;
  for (const i of queue) {
    const y = Math.floor(i / W), x = i % W;
    let outer = false;
    for (const [dy, dx] of Object.values(DV)) {
      const ny = y + dy, nx = x + dx;
      if (ny < 0 || nx < 0 || ny >= H || nx >= W || art[ny][nx] === '.') outer = true;
      else if (filled.delete(ny * W + nx)) queue.push(ny * W + nx);
    }
    if (outer) {
      border++;
      if (art[y][x] === 'K') dark++;
    }
  }
  if (filled.size) fail(`not 4-connected (${filled.size} unreachable cells)`);
  if (dark / border > STYLE_LIMITS.maxDarkBorderRatio) fail(`heavy K outer border (${dark}/${border})`);
  return { width: W, height: H, border, dark, darkBorderRatio: dark / border };
}

/** Strict draft preflight used by both review and targeted regeneration. */
export function inspectArtDraft(id, art) {
  const grid = inspectArtGrid(art, id);
  const { errors, metrics, warnings } = checkLevelStyleRatchet({ levelId: id, name: '', art }, {});
  if (errors.length) throw new Error(errors.join('\n'));
  return { ...grid, ...metrics, warnings };
}

/**
 * Deterministic short SHA-256 fingerprint of a level's 1x1 art grid.
 * @param {string[]} art
 * @returns {string}
 */
export function hashLevelArt(art) {
  return crypto.createHash('sha256').update(art.join('\n'), 'utf8').digest('hex').slice(0, 16);
}

/**
 * Compute objective pixel-art readability & consistency metrics.
 * @param {string[]} art
 */
export function analyzeLevelArtStyle(art) {
  const H = art.length;
  const W = art[0].length;
  const palette = new Set();
  let cells = 0;
  let pairs = 0;
  let muddyPairs = 0;
  let speckles = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = art[y][x];
      if (ch === '.') continue;
      cells++;
      palette.add(ch);
      let hasSame = false;
      for (const d of DIRS) {
        const ny = y + DV[d][0];
        const nx = x + DV[d][1];
        if (ny >= 0 && nx >= 0 && ny < H && nx < W && art[ny][nx] === ch) {
          hasSame = true;
          break;
        }
      }
      if (!hasSame) speckles++;

      for (const [ny, nx] of [[y, x + 1], [y + 1, x]]) {
        if (ny >= H || nx >= W) continue;
        const other = art[ny][nx];
        if (other === '.' || other === ch) continue;
        pairs++;
        const c1 = RGB_OF[ch];
        const c2 = RGB_OF[other];
        if (!c1 || !c2) continue;
        const rgbDist = Math.abs(c1[0] - c2[0]) + Math.abs(c1[1] - c2[1]) + Math.abs(c1[2] - c2[2]);
        const lumaDiff = Math.abs((LUMA_OF[ch] ?? 0) - (LUMA_OF[other] ?? 0));
        if (lumaDiff < STYLE_LIMITS.muddyLumaDelta && rgbDist < STYLE_LIMITS.muddyRgbDist) {
          muddyPairs++;
        }
      }
    }
  }

  return {
    colors: palette.size,
    cells,
    pairs,
    muddyPairs,
    speckles,
    muddySeamRatio: pairs > 0 ? muddyPairs / pairs : 0,
    speckleRatio: cells > 0 ? speckles / cells : 0,
    artHash: hashLevelArt(art)
  };
}

/**
 * Evaluate a level against the Style Ratchet Gate.
 * @param {{ levelId: number, name: string, art: string[] }} def
 * @param {Record<string, { artHash: string, colors: number, muddySeamPct: number }>} baseline
 */
export function checkLevelStyleRatchet(def, baseline) {
  const metrics = analyzeLevelArtStyle(def.art);
  const key = String(def.levelId);
  const entry = baseline[key];
  const strictViolations = [];
  if (metrics.colors > STYLE_LIMITS.maxColors) {
    strictViolations.push(`colors=${metrics.colors}>${STYLE_LIMITS.maxColors}`);
  }
  if (metrics.muddySeamRatio > STYLE_LIMITS.maxMuddySeamRatio) {
    strictViolations.push(
      `muddy-seams=${(metrics.muddySeamRatio * 100).toFixed(1)}%>${STYLE_LIMITS.maxMuddySeamRatio * 100}%`
    );
  }

  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  let exempted = false;

  if (entry) {
    if (metrics.artHash !== entry.artHash) {
      if (strictViolations.length > 0) {
        errors.push(
          `Lv.${def.levelId} ${def.name}: art was modified so legacy baseline exemption expired — ` +
          `must satisfy style guide (${strictViolations.join(', ')}) and be removed from design/level_style_baseline.json`
        );
      } else {
        errors.push(
          `Lv.${def.levelId} ${def.name}: now satisfies style guide — remove stale entry "${key}" from design/level_style_baseline.json (ratchet only shrinks)`
        );
      }
    } else if (strictViolations.length === 0) {
      errors.push(
        `Lv.${def.levelId} ${def.name}: already satisfies style guide — remove stale entry "${key}" from design/level_style_baseline.json`
      );
    } else {
      exempted = true;
      warnings.push(`legacy-baseline (${strictViolations.join(', ')})`);
    }
  } else if (strictViolations.length > 0) {
    errors.push(
      `Lv.${def.levelId} ${def.name}: style violation (${strictViolations.join(', ')}); ` +
      'see docs/specs/art-and-level-style-guide.md (max 7 colors, muddy seams <= 10%)'
    );
  }

  if (metrics.speckleRatio > STYLE_LIMITS.maxSpeckleWarnRatio) {
    warnings.push(
      `speckle=${(metrics.speckleRatio * 100).toFixed(1)}%>${STYLE_LIMITS.maxSpeckleWarnRatio * 100}%`
    );
  }

  return { ok: errors.length === 0, errors, warnings, metrics, exempted };
}

/**
 * Verify Lv.21+ production pack entries match `design/levels/*.src.mjs` source of truth.
 * @param {any[]} levels
 * @param {Map<number, any>} sourceMap
 */
export function checkSourcePackSync(levels, sourceMap) {
  /** @type {string[]} */
  const errors = [];
  const packIds = new Set(levels.map(d => d.levelId));

  for (const [id] of sourceMap) {
    if (!packIds.has(id)) {
      errors.push(`design/levels/*.src.mjs defines Lv.${id} missing from minigame/levels/*.json`);
    }
  }

  for (const def of levels) {
    if (def.levelId <= 20) continue;
    const src = sourceMap.get(def.levelId);
    if (!src) {
      errors.push(`Lv.${def.levelId} ${def.name}: missing source entry in design/levels/*.src.mjs`);
      continue;
    }
    for (const field of ['name', 'tier', 'theme', 'emoji', 'limit']) {
      if (src[field] !== def[field]) {
        errors.push(`Lv.${def.levelId} ${def.name}: src.${field} (${JSON.stringify(src[field])}) !== pack.${field} (${JSON.stringify(def[field])})`);
      }
    }
    if (JSON.stringify(src.art) !== JSON.stringify(def.art)) {
      errors.push(`Lv.${def.levelId} ${def.name}: src.art !== pack.art (edit src.mjs then run npm run regen:levels -- --ids=${def.levelId})`);
    }
    const joined = def.types.join('');
    const packHeavies = joined.split('2').length - 1;
    const packBridges = joined.split('=').length - 1;
    const srcHeavies = Number(src.heavies || 0);
    const srcBridges = Number(src.bridges || 0);
    if (srcHeavies !== packHeavies) {
      errors.push(`Lv.${def.levelId} ${def.name}: src.heavies (${srcHeavies}) !== pack heavy count (${packHeavies})`);
    }
    if (srcBridges !== packBridges) {
      errors.push(`Lv.${def.levelId} ${def.name}: src.bridges (${srcBridges}) !== pack bridge count (${packBridges})`);
    }
  }

  return { ok: errors.length === 0, errors };
}
