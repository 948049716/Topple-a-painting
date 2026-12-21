import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { threePushStats } from '../tools/lib/three-push.mjs';
import { openingStats } from '../tools/lib/tune-opening.mjs';
import { LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';
import { compileLevel, countStanding, listLegalPushes, simulatePush } from '../minigame/src/core/simulator.js';
import { SoundEngine } from '../minigame/src/audio/sound-engine.js';

const pack = LEVEL_PACK_FILES.flatMap(file =>
  JSON.parse(readFileSync(new URL('../minigame/' + file, import.meta.url))));

test('Intro boards offer multiple openings and reward large chains', () => {
  for (const [id, min] of [[2, 12], [3, 20], [4, 32], [5, 10], [7, 18], [8, 20], [9, 10], [10, 20], [15, 25]]) {
    const s = openingStats(pack[id-1]);
    assert.ok(s.wins >= min, 'Too few openings in level ' + id);
    assert.equal(s.best, s.peak, 'Largest opening is blocked in level ' + id);
  }
});

test('Unsupported players do not recursively restart music', async () => {
  let attempts = 0;
  const sound = new SoundEngine({ createBgmPlayer() { attempts++; return null; } });
  assert.equal(await sound.startBgm(), false);
  assert.equal(attempts, 1);
});

test('Two-push levels keep their opening choices and a finish after a maximum cascade', () => {
  for (const [id, min] of [[21, 43], [22, 95], [37, 96], [47, 25], [48, 21], [51, 34], [58, 126], [61, 33], [74, 58], [76, 31]]) {
    const s = openingStats(pack.find(l => l.levelId === id));
    assert.equal(s.blockedPeaks, 0, 'A tied maximum opening is blocked in level ' + id);
    assert.ok(s.wins >= min && s.rate >= 0.04, 'Too few viable openings in level ' + id);
    assert.equal(s.best, s.peak, 'Largest opening is blocked in level ' + id);
  }
});

test('A cracked heavy tile remains a legal final push, including ties for maximum coverage', () => {
  const stats = openingStats({ levelId: 58, limit: 2, art: ['RR'], types: ['.2'], sol: [] });
  // Four pushes into the heavy first, or the normal tile aimed right to crack it.
  assert.equal(stats.wins, 5);
  assert.equal(stats.peak, 1);
  assert.equal(stats.blockedPeaks, 3);
});

test('Every tied maximum opening in one- and two-push boards can finish in the game simulator', () => {
  for (const def of pack) {
    if (def.limit > 2) continue;
    const { H, W, present, types } = compileLevel(def);
    const empty = new Uint8Array(H * W);
    const moves = state => listLegalPushes(H, W, present, types, state);
    const push = (state, move) => simulatePush(H, W, present, types, state, ...move).nextFallen;
    const left = state => countStanding(present, state, types);
    const openings = moves(empty).map(move => ({ move, state: push(empty, move) }));
    const minimum = Math.min(...openings.map(({ state }) => left(state)));
    assert.ok(Number.isFinite(minimum));
    if (minimum === 0) continue;
    assert.equal(def.limit, 2);
    for (const { move, state } of openings) {
      if (left(state) !== minimum) continue;
      assert.ok(moves(state).some(next => left(push(state, next)) === 0),
        'No finish from maximum opening ' + move + ' in level ' + def.levelId);
    }
  }
});

test('Three-push boards reward every maximum cascade and keep multiple second moves', () => {
  const floors = new Map([[34, 65], [39, 36], [44, 50], [49, 44], [54, 45], [59, 56],
    [64, 41], [79, 94], [84, 55], [89, 62], [94, 44]]);
  for (const [id, floor] of floors) {
    const s = threePushStats(pack.find(l => l.levelId === id));
    assert.ok(s.wins >= floor && s.rate >= 0.05, 'Opening choices reduced at level ' + id);
    assert.equal(s.blockedPeaks, 0, 'Maximum first push fails at level ' + id);
    assert.equal(s.blockedSeconds, 0, 'Maximum second push fails at level ' + id);
    assert.ok(s.minSeconds >= 3, 'Too few second moves at level ' + id);
  }
});

test('Redrawn one- and two-push boards preserve opening choices and rates', () => {
  // Before the latest redraw of each level, measured as winning / legal cell-direction pairs.
  const floors = [
    [13, 40, 598], [19, 43, 635], [22, 95, 569], [28, 33, 663], [41, 54, 541],
    [45, 5, 557], [46, 49, 648], [47, 25, 454], [50, 5, 695], [52, 39, 475],
    [53, 26, 437], [55, 5, 513], [56, 20, 486], [58, 126, 526], [60, 5, 314],
    [61, 33, 535], [63, 30, 402], [65, 5, 527], [66, 53, 671], [67, 31, 553],
    [68, 33, 540], [72, 52, 453], [73, 25, 437], [74, 61, 550], [76, 31, 508],
    [78, 25, 470], [81, 25, 541], [85, 5, 417], [86, 64, 431], [88, 25, 607],
    [90, 2, 726], [93, 24, 392], [97, 37, 321], [98, 25, 458]
  ];
  for (const [id, wins, legal] of floors) {
    const def = pack.find(l => l.levelId === id);
    const stats = openingStats(def);
    assert.equal(def.limit, [45, 50, 55, 60, 65, 85, 90].includes(id) ? 1 : 2);
    assert.ok(stats.wins >= wins && stats.rate >= wins / legal, 'Opening regression in level ' + id);
    assert.equal(stats.blockedPeaks, 0);
    if (id === 55) assert.equal(def.types.join('').split('2').length - 1, 2);
  }
});

test('Unicorn finale keeps five one-push openings', () => {
  const def = pack.find(l => l.levelId === 100);
  assert.equal(def.limit, 1);
  assert.equal(openingStats(def).wins, 5);
});
