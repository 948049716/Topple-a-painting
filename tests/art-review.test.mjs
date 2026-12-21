import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ART_PALETTE, LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';
import { inspectArtDraft } from '../tools/lib/level-style.mjs';
import { authorBrief, prepareReview, compareArt } from '../tools/review-art.mjs';
import { blindSheet, reviewSheet } from '../tools/lib/art-review-sheet.mjs';

const root = new URL('../', import.meta.url);
const read = file => fs.readFileSync(new URL(file, root), 'utf8');
const levels = LEVEL_PACK_FILES.flatMap(rel => JSON.parse(read('minigame/' + rel)));
const art = ['RRRR', 'R..R', 'R..R', 'RRRR'];

test('Draft preflight rejects broken geometry, invalid code, excess black border and style drift', () => {
  for (const [rows, problem] of [
    [[], /dimensions/],
    [Array(4).fill('....'), /cell count/],
    [Array(16).fill('R'.repeat(16)), /cell count/],
    [['RRRR', 'RRRR', 'RR', 'RRRR'], /row 3/],
    [['RRRR', 'RRRR', 'RR?R', 'RRRR'], /row 3, column 3/],
    [['RR..', 'RR..', '..GG', '..GG'], /4-connected/],
    [['KKKK', 'KRRK', 'KRRK', 'KKKK'], /outer border/],
    [['ROYB', 'SSGC', 'SSWC', 'SSSS'], /colors=8/],
    [Array(4).fill('fffW'), /muddy-seams/]
  ]) assert.throws(() => inspectArtDraft(101, rows), problem);
  assert.equal(inspectArtDraft(101, art).cells, 12, 'negative space in a single object is legal');
  assert.equal(inspectArtDraft(101, ['RROY', 'RROY', 'SSGC', 'SSWC']).warnings.length, 1);
});

test('The blind sheet includes anonymous keys but no title, hash, level or answer metadata', () => {
  const drafts = [{ id: 101, name: 'example <title>', art }, { id: 102, name: 'another & title', art }];
  const rows = prepareReview(levels, { drafts });
  const blind = blindSheet(rows);
  const review = reviewSheet(rows);
  for (const row of rows) {
    assert.ok(!row.opening && !row.before);
    assert.ok(blind.includes(row.card) && review.includes(row.card));
    assert.ok(!blind.includes(row.metrics.artHash));
  }
  assert.doesNotMatch(blind, /example|another|title|<script/);
  assert.match(review, /example &lt;/);
  assert.match(review, /草稿未排牌/);
  assert.throws(() => prepareReview(levels, { drafts: [drafts[0], drafts[0]] }), /Duplicate/);
  assert.throws(() => prepareReview(levels, { drafts: [{ id: 1, name: 'wrong', art }] }), /Name mismatch/);
  assert.throws(() => prepareReview(levels, { drafts: [{ id: 1, types: [], art }] }), /only id/);
});

test('Pack comparison never certifies draft gameplay or invents three-push odds', () => {
  const ids = [1, 4, 34];
  const baseline = prepareReview(levels, { ids });
  const current = prepareReview(levels, { ids, baseline });
  for (const row of current) {
    assert.deepEqual(row.opening, row.before.opening);
    if (row.limit === 3) {
      assert.equal(row.opening, null);
      assert.match(row.alerts[0], /三推/);
    } else {
      assert.ok(row.opening.wins > 0);
      assert.deepEqual(row.alerts, []);
    }
  }
  const before = baseline.find(r => r.id === 1);
  const after = { ...before, types: [], opening: { wins: 0, rate: 0, peak: 2, best: 1 } };
  assert.equal(compareArt(after, before).length, 3);
  const tied = { ...before, opening: { ...before.opening, blockedPeaks: 2, best: 5, peak: 5 } };
  assert.match(compareArt(tied, { ...before, opening: { ...before.opening, blockedPeaks: 0 } })[0], /并列/);
  const [draft] = prepareReview(levels, { drafts: [{ id: 4, art }], baseline });
  assert.equal(draft.opening, undefined);
  assert.ok(draft.before.opening.wins > 0);
  assert.throws(() => prepareReview(levels, { ids: [5], baseline }), /Missing baseline/);
});

test('Every agent uses the shared guide, and briefs include the live palette and only editable targets', () => {
  for (const file of ['AGENTS.md', 'CLAUDE.md', '.cursor/rules/project-standards.mdc', '.github/copilot-instructions.md']) {
    assert.match(read(file), /art-and-level-style-guide\.md/);
    assert.match(read(file), /review:art/);
  }
  const rows = prepareReview(levels, { ids: [4, 13, 55, 75, 99, 100] });
  const brief = authorBrief(rows);
  for (const [code, color] of Object.entries(ART_PALETTE)) assert.ok(brief.includes(code + '=' + color));
  const entries = JSON.parse(brief.split('```json')[1].split('```')[0]);
  assert.deepEqual(entries.map(e => e.id), [4, 13]);
  assert.deepEqual(entries[0].art, levels[3].art);
  assert.equal(prepareReview(levels, { drafts: entries }).length, entries.length);
});

test('A paint-only regeneration rejects silhouette edits before any writes', () => {
  const input = JSON.stringify([{ id: 4, art }]);
  const dir = fs.mkdtempSync(new URL('./art-check-', import.meta.url));
  const file = dir + '/draft.json';
  try {
    fs.writeFileSync(file, input);
    const check = spawnSync(process.execPath, [
      'tools/regen-levels.mjs', '--ids=4', '--dry', '--keep-layout', '--art=' + file
    ], { cwd: root, encoding: 'utf8' });
    assert.notEqual(check.status, 0);
    assert.match(check.stderr, /--keep-layout requires an unchanged mask/);
  } finally {
    fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
});
