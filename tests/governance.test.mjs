// @ts-check
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { SKINS } from '../minigame/src/core/constants.js';
import {
  SKIN_AMBIENT_PALETTES,
  SKIN_FRAME_PALETTES,
  SKIN_PANEL_PAPER,
  SPECIAL_TILE_PALETTES,
  UI_COLORS,
  UI_RGB,
  WIN_MAT_COLORS,
  rgba
} from '../minigame/src/renderer/ui-tokens.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('AGENTS.md stays under 10 KB so AI agent rule loaders never truncate it', () => {
  const bytes = fs.statSync(path.join(ROOT, 'AGENTS.md')).size;
  assert.ok(bytes > 2000 && bytes <= 10240, `Expected AGENTS.md in (2000, 10240] bytes, got ${bytes}`);
});

test('ui-tokens.js covers all skins and clamps rgba() alpha cleanly', () => {
  assert.equal(rgba(UI_RGB.modalScrim, 0.5), 'rgba(14, 16, 36, 0.500)');
  assert.equal(rgba(UI_RGB.modalScrim, -1), 'rgba(14, 16, 36, 0.000)');
  assert.equal(rgba(UI_RGB.modalScrim, 2.5), 'rgba(14, 16, 36, 1.000)');

  for (const skin of SKINS) {
    assert.ok(SKIN_PANEL_PAPER[skin.id], `Missing SKIN_PANEL_PAPER for ${skin.id}`);
    assert.ok(WIN_MAT_COLORS[skin.id], `Missing WIN_MAT_COLORS for ${skin.id}`);
    assert.ok(
      /** @type {Record<string, unknown>} */ (SPECIAL_TILE_PALETTES)[skin.id],
      `Missing SPECIAL_TILE_PALETTES for ${skin.id}`
    );
    assert.ok(
      /** @type {Record<string, unknown>} */ (SKIN_FRAME_PALETTES)[skin.id],
      `Missing SKIN_FRAME_PALETTES for ${skin.id}`
    );
    assert.ok(
      /** @type {Record<string, unknown>} */ (SKIN_AMBIENT_PALETTES)[skin.id],
      `Missing SKIN_AMBIENT_PALETTES for ${skin.id}`
    );
    if (skin.id !== 'warm_wood') {
      assert.ok(
        /** @type {Record<string, unknown>} */ (UI_COLORS.mascot.fxColors)[skin.id],
        `Missing UI_COLORS.mascot.fxColors for mascot skin ${skin.id}`
      );
    }
  }
});

test('Required AI governance specs, ADR log, PR template, and visual baselines exist (and deprecated Scheme B is archived)', () => {
  const requiredFiles = [
    'AGENTS.md',
    'CLAUDE.md',
    '.github/copilot-instructions.md',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.cursor/rules/project-standards.mdc',
    'docs/DECISIONS.md',
    'docs/09_《推出一幅画》扩关51-100关关卡设计蓝图.md',
    'docs/specs/ui-design-system.md',
    'docs/specs/art-and-level-style-guide.md',
    'docs/specs/copywriting-guide.md',
    'docs/specs/ai-asset-prompt-guide.md',
    'docs/specs/skin-authoring-guide.md',
    'docs/specs/mechanics-spec.md',
    'docs/specs/code-conventions.md',
    'docs/specs/package-capacity-plan.md',
    'docs/archive/level-art-scheme-b-pipeline.md'
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing required governance doc: ${rel}`);
  }
  assert.equal(
    fs.existsSync(path.join(ROOT, 'docs/specs/level-art-scheme-b-pipeline.md')),
    false,
    'Deprecated Scheme B doc must stay archived under docs/archive/, never in docs/specs/'
  );

  const baselineDir = path.join(ROOT, 'design/visual-baselines');
  const baselines = fs.readdirSync(baselineDir).filter(f => f.endsWith('.png'));
  assert.ok(baselines.length >= 14, `Expected >= 14 golden UI baselines, found ${baselines.length}`);
});

test('Active documentation has zero broken relative Markdown links', () => {
  /** @type {string[]} */
  const mdFiles = [
    'AGENTS.md',
    'CLAUDE.md',
    'README.md',
    'design/README.md',
    '.github/copilot-instructions.md',
    '.github/PULL_REQUEST_TEMPLATE.md'
  ].map(rel => path.join(ROOT, rel));

  for (const sub of ['docs', 'docs/specs', 'docs/releases']) {
    const dir = path.join(ROOT, sub);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        mdFiles.push(path.join(dir, entry.name));
      }
    }
  }

  /** @type {string[]} */
  const broken = [];
  for (const file of mdFiles) {
    const raw = fs.readFileSync(file, 'utf8')
      // Ignore fenced code blocks
      .replace(/```[\s\S]*?```/g, '');
    const dir = path.dirname(file);
    for (const m of raw.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const href = m[1];
      if (/^(?:https?:|mailto:|file:|#)/.test(href)) continue;
      const cleanPath = decodeURIComponent(href.split('#')[0]);
      if (!cleanPath) continue;
      const target = path.resolve(dir, cleanPath);
      if (!fs.existsSync(target)) {
        broken.push(`${path.relative(ROOT, file)} -> ${href}`);
      }
    }
  }
  assert.deepEqual(broken, [], `Broken relative Markdown links found:\n${broken.join('\n')}`);
});

test('Numbered docs (docs/00..09) keep top-table version synced with latest revision log row', () => {
  const docsDir = path.join(ROOT, 'docs');
  const numbered = fs.readdirSync(docsDir).filter(f => /^0\d_.*\.md$/.test(f)).sort();
  assert.ok(numbered.length >= 9, `Expected docs/00..09 (excluding reserved 03), found ${numbered.length}`);

  for (const name of numbered) {
    const raw = fs.readFileSync(path.join(docsDir, name), 'utf8');
    const topMatch = raw.match(/\|\s*\*\*当前版本\*\*\s*\|\s*`(v\d+\.\d+\.\d+)`\s*\|/);
    assert.ok(topMatch, `Missing top-table **当前版本** in docs/${name}`);
    const topVer = topMatch[1];

    const revIdx = raw.lastIndexOf('修订记录');
    assert.ok(revIdx !== -1, `Missing 修订记录 section in docs/${name}`);
    const revTail = raw.slice(revIdx);
    const revMatches = [...revTail.matchAll(/\|\s*`(v\d+\.\d+\.\d+)`\s*\|\s*\d{4}-\d{2}-\d{2}\s*\|/g)];
    assert.ok(revMatches.length > 0, `No version rows found under 修订记录 in docs/${name}`);
    const latestRevVer = revMatches[revMatches.length - 1][1];
    assert.equal(
      topVer,
      latestRevVer,
      `Version mismatch in docs/${name}: top table (${topVer}) !== latest revision row (${latestRevVer})`
    );
  }
});
