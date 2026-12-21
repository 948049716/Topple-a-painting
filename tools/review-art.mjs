#!/usr/bin/env node
// Read-only review for an existing pack or an external AI's [{id, name?, art}] file.
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ART_PALETTE, LEVEL_PACK_FILES } from '../minigame/src/core/constants.js';
import { inspectArtDraft } from './lib/level-style.mjs';
import { openingStats } from './lib/tune-opening.mjs';
import { blindSheet, reviewSheet } from './lib/art-review-sheet.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const mask = art => art.map(row => row.replace(/[^.]/g, 'x')).join('/');

function index(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw Error('Expected a non-empty array');
  const result = new Map();
  for (const row of rows) {
    if (!Number.isSafeInteger(row?.id) || row.id < 1) throw Error('Expected a positive integer id');
    if (result.has(row.id)) throw Error('Duplicate id ' + row.id);
    result.set(row.id, row);
  }
  return result;
}

function packEntry(def) {
  const { levelId: id, name, art, limit, sol, types } = def;
  const opening = limit <= 2 ? openingStats(def) : null;
  return { id, name, art, limit, sol, types, opening };
}

export function compareArt(current, before) {
  const alerts = [];
  if (!before || !current.limit) return alerts;
  if (current.limit !== before.limit) alerts.push('推力上限有变化');
  if (mask(current.art) === mask(before.art) &&
      JSON.stringify([current.types, current.sol]) !== JSON.stringify([before.types, before.sol])) {
    alerts.push('轮廓未变，牌型或解法发生了变化');
  }
  const a = before.opening, b = current.opening;
  if (a && b) {
    if (b.wins < a.wins || b.rate < a.rate) alerts.push('有效起手数量或占比下降');
    if (a.peak === a.best && b.peak !== b.best) alerts.push('最大连锁不再有通关路线');
    else if (b.blockedPeaks > (a.blockedPeaks ?? 0) && b.peak === b.best) alerts.push('并列最大连锁中存在无法通关的起手');
  } else {
    alerts.push('三推及以上需单独复核');
  }
  return alerts;
}

export function prepareReview(pack, { ids, drafts, baseline }) {
  const live = new Map(pack.map(def => [def.levelId, def]));
  const selected = drafts !== undefined ? index(drafts) : index(ids.map(id => ({ id })));
  const prior = baseline && index(baseline);
  const rows = [];
  for (const [id, entry] of selected) {
    const def = live.get(id);
    if (!def && !drafts) throw Error('Missing level ' + id);
    if (drafts && Object.keys(entry).some(k => !['id', 'name', 'art'].includes(k))) {
      throw Error('Lv.' + id + ' expects only id, name and art');
    }
    if (drafts && def && entry.name !== undefined && def.name !== entry.name) {
      throw Error('Name mismatch for Lv.' + id);
    }
    const current = drafts
      ? { id, name: def?.name ?? entry.name ?? '新稿', art: entry.art }
      : packEntry(def);
    if (typeof current.name !== 'string') throw Error('Invalid name for ' + id);
    const metrics = inspectArtDraft(id, current.art);
    const old = prior ? prior.get(id) : (drafts && def ? packEntry(def) : null);
    if (prior && !old) throw Error('Missing baseline for ' + id);
    let before = null;
    if (old) {
      inspectArtDraft(id, old.art);
      before = { art: old.art, limit: old.limit, opening: old.opening };
    }
    rows.push({ ...current, metrics, before, alerts: compareArt(current, old) });
  }
  for (let i = rows.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows.map((row, i) => ({ ...row, card: 'A' + String(i + 1).padStart(2, '0') }));
}

// Source the portable prompt from the same guide read by repository agents.
export function authorBrief(rows) {
  const guide = fs.readFileSync(path.join(ROOT, 'docs/specs/art-and-level-style-guide.md'), 'utf8');
  const prompt = guide.match(/<!-- art-brief:start -->([\s\S]+?)<!-- art-brief:end -->/)?.[1].trim();
  if (!prompt) throw Error('Missing art task in the style guide');
  const targets = rows.filter(r => ![55, 75, 99, 100].includes(r.id))
    .sort((a, b) => a.id - b.id)
    .map(({ id, name, art }) => JSON.stringify({ id, name, art }));
  const palette = Object.entries(ART_PALETTE).map(([code, color]) => code + '=' + color);
  return [
    '# 《推出一幅画》像素画任务单',
    prompt,
    '## 可用色码（区分大小写）',
    palette.join('  '),
    '## 本次目标与现有画稿',
    targets.length ? '```json\n[\n' + targets.join(',\n') + '\n]\n```' : '本批仅含受保护关卡，不交付草稿。',
    '只重画目标列表内的关卡。请同时查看随附的新旧对照图和去名小图。'
  ].join('\n\n') + '\n';
}

const usage = 'npm run review:art -- (--ids=4,13 | --art=draft.json) [--out=run] [--base=before]';
function run() {
  const { values: opt } = parseArgs({ options: {
    ids: { type: 'string' }, art: { type: 'string' }, base: { type: 'string' }, out: { type: 'string' }
  } });
  if (!!opt.ids === !!opt.art) throw Error(usage);
  const folder = name => {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw Error('Use letters, digits, _ or - in run names');
    return path.join(ROOT, 'tmp-art-review', name);
  };
  const out = folder(opt.out ?? (opt.art ? 'draft' : 'current'));
  let baseline;
  if (opt.base !== undefined) {
    const base = folder(opt.base);
    if (base.toLowerCase() === out.toLowerCase()) throw Error('Use a different --out to preserve the baseline');
    const saved = read(path.join(base, 'report.json'));
    if (saved.source !== 'pack' || !Array.isArray(saved.rows)) throw Error('Use a saved pack review as the baseline');
    baseline = saved.rows;
  }
  const pack = LEVEL_PACK_FILES.flatMap(file => read(path.join(ROOT, 'minigame', file)));
  const rows = prepareReview(pack, {
    ids: opt.ids?.split(',').map(Number),
    drafts: opt.art ? read(opt.art) : undefined,
    baseline
  });
  if (baseline && rows.length !== baseline.length) throw Error('Expected the same set of IDs as the baseline');
  const report = { source: opt.art ? 'draft' : 'pack', blindReview: 'pending', rows };
  const brief = authorBrief(rows);
  const blind = blindSheet(rows);
  const review = reviewSheet(rows);
  fs.mkdirSync(out, { recursive: true });
  for (const file of ['art-round3-compare-art.png', 'art-round3-tiny-32.png']) {
    fs.copyFileSync(path.join(ROOT, 'docs/assets', file), path.join(out, file));
  }
  fs.writeFileSync(path.join(out, 'brief.md'), brief);
  fs.writeFileSync(path.join(out, 'blind.svg'), blind);
  fs.writeFileSync(path.join(out, 'review.svg'), review);
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  for (const row of rows) {
    for (const warning of [...row.metrics.warnings, ...row.alerts]) console.warn('WARN Lv.' + row.id, warning);
  }
  console.log(`画稿技术检查通过，共 ${rows.length} 幅。盲测待完成。仅将 blind.svg 交给盲测者。\n${out}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { run(); } catch (e) {
    console.error('review:art failed:', e.message);
    process.exitCode = 1;
  }
}
