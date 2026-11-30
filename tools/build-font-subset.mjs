#!/usr/bin/env node
/**
 * Automated UI Font Scanner & Subsetter for 《推出一幅画》
 *
 * Uses `tools/lib/font-chars.mjs` to scan every runtime JS & level JSON file in `minigame/`
 * plus cloud-returned toast messages in `cloudfunctions/gameApi/core.js`, then runs `pyftsubset`
 * on the commercially-free SIL OFL rounded Chinese font `ChillRoundGothic_Bold.ttf` (寒蝉圆黑体 Bold)
 * to produce a minimal TrueType subset at `minigame/assets/game_font.ttf`.
 *
 * Usage:
 *   npm run build:font
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectRuntimeUsedChars } from './lib/font-chars.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_TTF = process.env.SOURCE_FONT_TTF || '/tmp/ChillRoundGothic_Bold.ttf';
const SOURCE_URL = 'https://raw.githubusercontent.com/Warren2060/ChillRoundGothic/main/ttf/ChillRoundGothic_Bold.ttf';
const OUT_TTF = path.join(ROOT, 'minigame', 'assets', 'game_font.ttf');
const MANIFEST_TXT = path.join(ROOT, 'design', 'fonts', 'used_chars.txt');

function main() {
  if (!fs.existsSync(SOURCE_TTF)) {
    console.log(`Downloading ChillRoundGothic_Bold.ttf to ${SOURCE_TTF}...`);
    execFileSync('curl', ['-sL', SOURCE_URL, '-o', SOURCE_TTF], { stdio: 'inherit' });
  }

  const chars = collectRuntimeUsedChars(ROOT);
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
  execFileSync('python3', ['-c', pyCheck], { stdio: 'inherit' });

  const kb = (fs.statSync(OUT_TTF).size / 1024).toFixed(1);
  console.log(
    `Built subset font: minigame/assets/game_font.ttf (${kb} KB) — ${chars.length} chars (${cjkCount} CJK) from ChillRoundGothic_Bold.ttf`
  );
}

main();
