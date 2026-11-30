import fs from 'node:fs';
import path from 'node:path';

/**
 * Recursively collect files with matching extensions under a directory.
 * @param {string} dir
 * @param {string[]} exts
 * @returns {string[]}
 */
export function walkFiles(dir, exts) {
  /** @type {string[]} */
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules') continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(fp, exts));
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
export function extractJsStringChars(code) {
  let out = '';
  const n = code.length;
  let i = 0;
  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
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
export function extractJsonStrings(val) {
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(extractJsonStrings).join('');
  if (val && typeof val === 'object') {
    return Object.values(val).map(extractJsonStrings).join('');
  }
  return '';
}

/**
 * Collect the exact sorted character set rendered in-game across `minigame/` runtime files,
 * level packs (`name`/`tier`/`theme`), and cloud-returned user messages (`cloudfunctions/gameApi/core.js`).
 * @param {string} rootDir
 * @returns {string[]}
 */
export function collectRuntimeUsedChars(rootDir) {
  const charSet = new Set();

  // 1) Full printable ASCII
  for (let cp = 0x20; cp <= 0x7e; cp++) {
    charSet.add(String.fromCodePoint(cp));
  }
  // 2) Essential UI punctuation, arrows & symbols
  for (const ch of '·×—…「」【】（）《》！？，。、：；✓→←↑↓★☆±') {
    charSet.add(ch);
  }

  // 3) All runtime JS files in minigame/ + CloudBase user-facing toast/error strings
  const jsFiles = [
    ...walkFiles(path.join(rootDir, 'minigame', 'src'), ['.js']),
    ...walkFiles(path.join(rootDir, 'minigame', 'openDataContext'), ['.js']),
    path.join(rootDir, 'minigame', 'game.js'),
    path.join(rootDir, 'cloudfunctions', 'gameApi', 'core.js')
  ].filter(f => fs.existsSync(f));

  for (const fp of jsFiles) {
    const extracted = extractJsStringChars(fs.readFileSync(fp, 'utf8'));
    for (const ch of extracted) {
      const cp = ch.codePointAt(0) || 0;
      if (cp >= 0x20 && cp <= 0xffff && cp !== 0xfe0f) {
        charSet.add(ch);
      }
    }
  }

  // 4) Baked spritesheet labels ("待完成", "8+", etc.)
  const sheetBuilder = path.join(rootDir, 'tools', 'build-ui-spritesheet.mjs');
  if (fs.existsSync(sheetBuilder)) {
    for (const ch of '待完成8+') charSet.add(ch);
  }

  // 5) Level pack metadata strings (name, tier, theme)
  const jsonFiles = walkFiles(path.join(rootDir, 'minigame', 'levels'), ['.json']);
  for (const fp of jsonFiles) {
    const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (Array.isArray(data)) {
      for (const lv of data) {
        for (const ch of extractJsonStrings({ name: lv.name, tier: lv.tier, theme: lv.theme })) {
          const cp = ch.codePointAt(0) || 0;
          if (cp >= 0x20 && cp <= 0xffff) charSet.add(ch);
        }
      }
    }
  }

  return Array.from(charSet).sort((a, b) => (a.codePointAt(0) || 0) - (b.codePointAt(0) || 0));
}
