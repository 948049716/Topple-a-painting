#!/usr/bin/env node
/**
 * Automated UI Font Scanner & Subsetter for 《推倒一幅画》
 *
 * Scans every runtime JS & JSON file in `minigame/` (excluding code comments) to collect
 * the exact set of characters rendered in-game, then runs `pyftsubset` on the commercially-free
 * SIL OFL rounded Chinese font `ChillRoundGothic_Bold.ttf` (寒蝉圆黑体 Bold) to produce a
 * tiny, crisp TrueType subset at `minigame/assets/game_font.ttf`.
 *
 * Usage:
 *   npm run build:font
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_TTF = process.env.SOURCE_FONT_TTF || '/tmp/ChillRoundGothic_Bold.ttf';
const SOURCE_URL = 'https://raw.githubusercontent.com/Warren2060/ChillRoundGothic/main/ttf/ChillRoundGothic_Bold.ttf';
const OUT_TTF = path.join(ROOT, 'minigame', 'assets', 'game_font.ttf');
const MANIFEST_TXT = path.join(ROOT, 'design', 'fonts', 'used_chars.txt');

/**
 * Recursively collect files with matching extensions under a directory.
 * @param {string} dir
 * @param {string[]} exts
 * @returns {string[]}
 */
function walk(dir, exts) {
  /** @type {string[]} */
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(fp, exts));
    else if (exts.some(e => ent.name.endsWith(e))) out.push(fp);
  }
  return out;
}

/**
 * Extract string content from JS source while ignoring line & block comments.
 * Handles single quotes, double quotes, and template literals cleanly.
 * @param {string} code
 * @returns {string}
 */
function extractJsStringChars(code) {
  let out = '';
  const n = code.length;
  let i = 0;
  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];
    // Skip // line comments
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    // Skip /* block comments */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      while (i < n && code[i] !== quote) {
        if (code[i] === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        out += code[i++];
      }
      i++;
      continue;
    }
    // Template literal (preserve text outside ${...}; nested strings inside ${...} will also be scanned)
    if (ch === '`') {
      i++;
      while (i < n && code[i] !== '`') {
        if (code[i] === '\\' && i + 1 < n) {
          i += 2;
          continue;
        }
        if (code[i] === '$' && code[i + 1] === '{') {
          i += 2;
          let depth = 1;
          let expr = '';
          while (i < n && depth > 0) {
            if (code[i] === '{') depth++;
            else if (code[i] === '}') {
              depth--;
              if (depth === 0) break;
            }
            expr += code[i++];
          }
          out += extractJsStringChars(expr);
          i++;
          continue;
        }
        out += code[i++];
      }
      i++;
      continue;
    }
    i++;
  }
  return out;
}

/**
 * Recursively collect all string values inside parsed JSON data.
 * @param {unknown} val
 * @returns {string}
 */
function extractJsonStrings(val) {
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(extractJsonStrings).join('');
  if (val && typeof val === 'object') {
    return Object.values(val).map(extractJsonStrings).join('');
  }
  return '';
}

function collectUsedChars() {
  const charSet = new Set();

  // 1) Always include full printable ASCII (numbers, letters, basic symbols)
  for (let cp = 0x20; cp <= 0x7e; cp++) {
    charSet.add(String.fromCodePoint(cp));
  }
  // Essential UI punctuation, arrows & symbols
  for (const ch of '·×—…「」【】（）《》！？，。、：；✓→←↑↓★☆±') {
    charSet.add(ch);
  }

  // 2) Scan all runtime JS & JSON files in minigame/ + spritesheet builder text
  const jsFiles = [
    ...walk(path.join(ROOT, 'minigame', 'src'), ['.js']),
    ...walk(path.join(ROOT, 'minigame', 'openDataContext'), ['.js']),
    path.join(ROOT, 'minigame', 'game.js')
  ].filter(f => fs.existsSync(f));

  for (const fp of jsFiles) {
    const extracted = extractJsStringChars(fs.readFileSync(fp, 'utf8'));
    for (const ch of extracted) {
      const cp = ch.codePointAt(0) || 0;
      // Exclude emoji supplementary planes (rendered by OS fallback if ever needed) & control chars
      if (cp >= 0x20 && cp <= 0xffff && cp !== 0xfe0f) {
        charSet.add(ch);
      }
    }
  }

  // Also scan baked spritesheet labels ("待完成", "8+", etc.)
  const sheetBuilder = path.join(ROOT, 'tools', 'build-ui-spritesheet.mjs');
  if (fs.existsSync(sheetBuilder)) {
    for (const ch of '待完成8+') charSet.add(ch);
  }

  const jsonFiles = walk(path.join(ROOT, 'minigame', 'levels'), ['.json']);
  for (const fp of jsonFiles) {
    const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
    // Extract level titles/names/tags (skip huge pixel art ASCII grids already covered by ASCII)
    if (Array.isArray(data)) {
      for (const lv of data) {
        for (const ch of extractJsonStrings({ name: lv.name, diff: lv.diff, tag: lv.tag, title: lv.title })) {
          const cp = ch.codePointAt(0) || 0;
          if (cp >= 0x20 && cp <= 0xffff) charSet.add(ch);
        }
      }
    }
  }

  return Array.from(charSet).sort((a, b) => (a.codePointAt(0) || 0) - (b.codePointAt(0) || 0));
}

function main() {
  if (!fs.existsSync(SOURCE_TTF)) {
    console.log(`Downloading ChillRoundGothic_Bold.ttf to ${SOURCE_TTF}...`);
    execFileSync('curl', ['-sL', SOURCE_URL, '-o', SOURCE_TTF], { stdio: 'inherit' });
  }

  const chars = collectUsedChars();
  const cjkCount = chars.filter(c => {
    const cp = c.codePointAt(0) || 0;
    return cp >= 0x4e00 && cp <= 0x9fff;
  }).length;

  fs.mkdirSync(path.dirname(MANIFEST_TXT), { recursive: true });
  fs.mkdirSync(path.dirname(OUT_TTF), { recursive: true });
  fs.writeFileSync(MANIFEST_TXT, chars.join(''), 'utf8');

  execFileSync(
    'pyftsubset',
    [
      SOURCE_TTF,
      `--text-file=${MANIFEST_TXT}`,
      `--output-file=${OUT_TTF}`,
      '--layout-features=kern',
      '--no-hinting',
      '--no-notdef-outline',
      '--drop-tables+=DSIG'
    ],
    { stdio: 'inherit' }
  );

  // Audit missing CJK glyphs & verify font metadata cleanly
  const pyCheck = `
from fontTools.ttLib import TTFont
tt = TTFont(${JSON.stringify(OUT_TTF)})
cmap = tt.getBestCmap()
chars = open(${JSON.stringify(MANIFEST_TXT)}, encoding='utf-8').read()
missing = [c for c in chars if 0x4E00 <= ord(c) <= 0x9FFF and ord(c) not in cmap]
fam = ''
for rec in tt['name'].names:
    if rec.nameID == 1 and rec.platformID == 3:
        fam = rec.toUnicode()
        break
print(f'FONT_FAMILY={fam} GLYPHS={len(tt.getGlyphOrder())} MISSING_CJK={len(missing)}')
assert len(missing) == 0, f'Missing CJK glyphs: {"".join(missing)}'
`;
  execFileSync('/usr/bin/python3', ['-c', pyCheck], { stdio: 'inherit' });

  const kb = (fs.statSync(OUT_TTF).size / 1024).toFixed(1);
  console.log(
    `Built subset font: minigame/assets/game_font.ttf (${kb} KB) — ${chars.length} chars (${cjkCount} CJK) from ChillRoundGothic_Bold.ttf`
  );
}

main();
