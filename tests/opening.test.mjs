import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openingStats } from '../tools/lib/tune-opening.mjs';
import { SoundEngine } from '../minigame/src/audio/sound-engine.js';

const pack = JSON.parse(readFileSync(new URL('../minigame/levels/levels_001_020.json', import.meta.url)));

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
