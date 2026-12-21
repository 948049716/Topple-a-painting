import test from 'node:test';
import assert from 'node:assert/strict';
import { compileLevel, simulatePush } from '../minigame/src/core/simulator.js';
import { assessPosition } from '../minigame/src/core/position-feedback.js';
import { previewSteps } from '../minigame/src/renderer/preview-steps.js';

test('Swipe preview follows turns through bridges, marking only prior fallen blockers', () => {
  const level = compileLevel({art: ['RRRR','RRRR','RRRR'], types: ['....','.=.v','....']});
  const f = new Uint8Array(12);
  f[11] = 1;
  const route = previewSteps(level, f, 4, '>');
  assert.deepEqual(route.steps.map(e => e.cellIndex), [5, 6, 7]);
  assert.deepEqual(route.stops, [11]);
  assert.equal(route, previewSteps(level, f, 4, '>'));
  assert.deepEqual(previewSteps(level, f, 4, '^').steps.map(e => e.cellIndex), [0]);
  assert.equal(f.reduce((a, b) => a + b), 1);
  assert.deepEqual(previewSteps(level, new Uint8Array(12), 4, '>').steps.map(e => e.cellIndex), [5,6,7,11]);
});

test('Four-layer preview stops on an uncracked heavy and matches actual fall order', () => {
  const level = compileLevel({art: ['RRRRRRR'], types: ['..2....']});
  const f = new Uint8Array(7);
  assert.deepEqual(previewSteps(level, f, 0, '>').steps.map(e => e.kind), ['fall', 'crack']);
  const cracked = f.slice();
  cracked[2] = 2;
  const wave = simulatePush(1, 7, level.present, level.types, cracked, 0, 0, '>');
  assert.equal(wave.events.length, 7);
  assert.deepEqual(previewSteps(level, cracked, 0, '>').steps, wave.events.slice(1, 5));
});

test('Position feedback distinguishes split, connected-but-impossible, timeout and solvable', () => {
  const line = compileLevel({art: ['RRRR'], types: ['....']});
  const square = compileLevel({art: ['RR','RR'], types: ['..','..']});
  const fresh = new Uint8Array(4);
  assert.deepEqual(assessPosition(line, Uint8Array.of(0, 1, 0, 0), 1), {status:'BLOCKED', groups:2});
  assert.deepEqual(assessPosition(square, fresh, 1), {status:'BLOCKED', groups:1});
  assert.equal(assessPosition(line, fresh, 1, 0).status, 'UNKNOWN');
  assert.equal(assessPosition(line, fresh, 1).status, 'FOUND');
  assert.deepEqual([...fresh], [0,0,0,0]);
});
