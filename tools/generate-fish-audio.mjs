#!/usr/bin/env node
/**
 * Fish Audio TTS generator for 《推出一幅画》 healing atelier voice cues.
 *
 * Capability note:
 *   Fish Audio REST API (`https://api.fish.audio`) is strictly a voice/speech API
 *   (`POST /v1/tts`, `/v1/asr`, `/v1/voice-design`, `/model`); Music & Sound Effects
 *   exist only in the Fish Audio web app (no REST endpoint). Therefore instrumental BGM
 *   (`bgm_sunny_atelier.mp3`, ADR-004 piano-free G-major acoustic loop) remains generated
 *   by `tools/compose-bgm.py`, while this tool synthesizes compact Chinese voice cues
 *   into `minigame/subpackages/audio_bgm/fish/*.mp3` via `POST /v1/tts` (`s3-pro-free`).
 *
 * Env resolution priority (highest -> lowest):
 *   1. `process.env`
 *   2. `~/.codex/word-family/.env.local`
 *   3. `<repo>/.env` (gitignored)
 *
 * Usage:
 *   node tools/generate-fish-audio.mjs                  # Generate all 5 atelier voice cues
 *   node tools/generate-fish-audio.mjs --dry            # Preview resolved config & cue plan
 *   node tools/generate-fish-audio.mjs --only win_clear # Regenerate specific cue(s)
 *   node tools/generate-fish-audio.mjs --voice <id>     # Override Fish Audio reference_id
 *   node tools/generate-fish-audio.mjs --list-voices    # Query gentle Mandarin voice models
 *   node tools/generate-fish-audio.mjs --no-optimize    # Keep raw 64 kbps Fish Audio MP3
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'minigame', 'subpackages', 'audio_bgm', 'fish');
const MAX_FISH_DIR_BYTES = 150 * 1024;

/** Default gentle Mandarin female voice ("温柔") used only when `--default-voice` is requested. */
const RECOMMENDED_HEALING_VOICE_ID = 'df7680a1fb774048b76c7fa4cce43a70';

/**
 * Curated healing atelier cues (zero incentivized-share/superlative copy, soft storybook tone).
 * Each cue stays under ~2.6s so total `fish/` stays compact (< 150 KB).
 */
export const ATELIER_CUES = [
  {
    id: 'win_clear',
    file: 'win_clear.mp3',
    text: '[soft, warm, gentle smile] 画作完成啦！',
    plainText: '画作完成啦！',
    speed: 0.98
  },
  {
    id: 'combo_super',
    file: 'combo_super.mp3',
    text: '[cheerful, bright, light] 超级连锁！',
    plainText: '超级连锁！',
    speed: 1.04
  },
  {
    id: 'combo_mega',
    file: 'combo_mega.mp3',
    text: '[delighted, airy, warm] 绝美大连锁！',
    plainText: '绝美大连锁！',
    speed: 1.02
  },
  {
    id: 'daily_win',
    file: 'daily_win.mp3',
    text: '[soft, warm, joyful] 今日一画点亮啦！',
    plainText: '今日一画点亮啦！',
    speed: 0.98
  },
  {
    id: 'fail_comfort',
    file: 'fail_comfort.mp3',
    text: '[gentle, comforting, soft] 没关系，换个顺序再试试吧。',
    plainText: '没关系，换个顺序再试试吧。',
    speed: 0.96
  }
];

/**
 * Parse a simple `.env` file (`KEY=VALUE`, ignoring comments & blank lines).
 * @param {string} filePath
 * @returns {Record<string, string>}
 */
export function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  /** @type {Record<string, string>} */
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/**
 * Load Fish Audio config with strict priority:
 *   `process.env` > `~/.codex/word-family/.env.local` > `<repo>/.env`
 */
export function loadFishConfig() {
  const projectEnv = parseEnvFile(path.join(ROOT, '.env'));
  const codexLocalEnv = parseEnvFile(path.join(os.homedir(), '.codex', 'word-family', '.env.local'));
  const merged = { ...projectEnv, ...codexLocalEnv };
  /** @param {string} key @param {string} [fallback=''] */
  const pick = (key, fallback = '') => {
    const fromProc = process.env[key];
    if (typeof fromProc === 'string' && fromProc.trim() !== '') return fromProc.trim();
    const fromFile = merged[key];
    if (typeof fromFile === 'string' && fromFile.trim() !== '') return fromFile.trim();
    return fallback;
  };
  return {
    baseUrl: pick('FISH_AUDIO_BASE_URL', 'https://api.fish.audio').replace(/\/+$/, ''),
    model: pick('FISH_AUDIO_MODEL', 's3-pro-free'),
    voiceId: pick('FISH_AUDIO_VOICE_ID', ''),
    apiKey: pick('FISH_AUDIO_API_KEY', '')
  };
}

/**
 * Call Fish Audio `POST /v1/tts` and return the synthesized MP3 Buffer.
 * @param {{ baseUrl: string; model: string; voiceId: string; apiKey: string }} cfg
 * @param {{ text: string; speed?: number; voiceId?: string; bitrate?: 64 | 128 | 192 }} opts
 * @returns {Promise<Buffer>}
 */
export async function synthesizeFishTts(cfg, opts) {
  if (!cfg.apiKey) {
    throw new Error('Missing FISH_AUDIO_API_KEY (set via env, ~/.codex/word-family/.env.local, or gitignored .env).');
  }
  const refId = (opts.voiceId ?? cfg.voiceId ?? '').trim();
  /** @type {Record<string, unknown>} */
  const payload = {
    text: opts.text,
    format: 'mp3',
    mp3_bitrate: opts.bitrate ?? 64,
    sample_rate: 44100,
    language: 'zh',
    normalize: true,
    temperature: 0.65,
    top_p: 0.7,
    prosody: {
      speed: opts.speed ?? 1.0,
      volume: 0
    }
  };
  if (refId) payload.reference_id = refId;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(`${cfg.baseUrl}/v1/tts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        model: cfg.model
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Fish Audio HTTP ${res.status} ${res.statusText}: ${errText.slice(0, 300)}`);
    }
    const ct = res.headers.get('content-type') || '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 256 || (!ct.includes('audio') && !ct.includes('octet-stream'))) {
      throw new Error(`Unexpected Fish Audio response (ct=${ct}, bytes=${buf.length})`);
    }
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/** Check whether a CLI binary exists on PATH. */
function hasBinary(bin) {
  try {
    execFileSync('which', [bin], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Trim dead silence, gently warm-EQ & loudness-polish, and compress to compact 32-40 kbps mono MP3
 * so all 5 game cues stay crisp and well under 150 KB total inside `audio_bgm`.
 * @param {string} rawPath
 * @param {string} outPath
 * @param {number} targetKbps
 */
function optimizeMp3WithFfmpeg(rawPath, outPath, targetKbps = 40) {
  const filter = [
    'silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB:detection=peak',
    'areverse',
    'silenceremove=start_periods=1:start_duration=0.04:start_threshold=-45dB:detection=peak',
    'areverse',
    'apad=pad_dur=0.06',
    'highpass=f=95',
    'lowpass=f=9500',
    'loudnorm=I=-18.5:TP=-2.0:LRA=7',
    'afade=t=in:st=0:d=0.015'
  ].join(',');
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', rawPath,
    '-af', filter,
    '-ac', '1', '-ar', '24000',
    '-c:a', 'libmp3lame', '-b:a', `${targetKbps}k`,
    outPath
  ], { stdio: 'inherit' });
}

/**
 * Probe an MP3 file via `ffprobe` and return codec, bitrate, sample rate, channels, duration, size.
 * @param {string} filePath
 */
function probeAudio(filePath) {
  const size = fs.statSync(filePath).size;
  if (!hasBinary('ffprobe')) {
    return { size, duration: null, bitRate: null, sampleRate: null, channels: null, codec: null };
  }
  const raw = execFileSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'a:0',
    '-show_entries', 'stream=codec_name,sample_rate,channels,bit_rate:format=duration,bit_rate',
    '-of', 'json',
    filePath
  ], { encoding: 'utf8' });
  const parsed = JSON.parse(raw);
  const st = parsed.streams?.[0] || {};
  const fmt = parsed.format || {};
  return {
    size,
    codec: st.codec_name || null,
    sampleRate: st.sample_rate ? Number(st.sample_rate) : null,
    channels: st.channels ? Number(st.channels) : null,
    bitRate: Number(st.bit_rate || fmt.bit_rate || 0) || null,
    duration: fmt.duration ? Number(fmt.duration) : null
  };
}

/** Parse CLI arguments. */
function parseArgs(argv) {
  /** @type {{ dry: boolean; listVoices: boolean; optimize: boolean; plain: boolean; voice: string | null; defaultVoice: boolean; only: string[]; kbps: number }} */
  const opts = {
    dry: false,
    listVoices: false,
    optimize: true,
    plain: false,
    voice: null,
    defaultVoice: false,
    only: [],
    kbps: 40
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry') opts.dry = true;
    else if (a === '--list-voices') opts.listVoices = true;
    else if (a === '--no-optimize') opts.optimize = false;
    else if (a === '--plain') opts.plain = true;
    else if (a === '--default-voice') opts.defaultVoice = true;
    else if (a === '--voice' && argv[i + 1]) opts.voice = argv[++i];
    else if (a === '--only' && argv[i + 1]) opts.only.push(...argv[++i].split(',').map(s => s.trim()).filter(Boolean));
    else if (a === '--kbps' && argv[i + 1]) opts.kbps = Math.max(24, Math.min(64, Number(argv[++i]) || 40));
  }
  return opts;
}

async function listHealingVoices(cfg) {
  if (!cfg.apiKey) throw new Error('Missing FISH_AUDIO_API_KEY.');
  const url = `${cfg.baseUrl}/model?language=zh&title=${encodeURIComponent('温柔')}&page_size=8`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${cfg.apiKey}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  console.log('Fish Audio gentle Mandarin voice models:');
  for (const m of data.items || []) {
    console.log(`  ${m._id}  ${m.title}  — ${(m.description || '').slice(0, 72).replace(/\s+/g, ' ')}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadFishConfig();
  const effectiveVoice = args.voice ?? (args.defaultVoice ? RECOMMENDED_HEALING_VOICE_ID : cfg.voiceId);

  if (args.listVoices) {
    await listHealingVoices(cfg);
    return;
  }

  const cues = args.only.length > 0
    ? ATELIER_CUES.filter(c => args.only.includes(c.id))
    : ATELIER_CUES;
  if (cues.length === 0) {
    throw new Error(`No matching cues for --only=${args.only.join(',')}`);
  }

  console.log(
    `Fish Audio TTS config: base=${cfg.baseUrl} model=${cfg.model} voice=${effectiveVoice || '(model default)'} key=${cfg.apiKey ? 'configured' : 'MISSING'}`
  );
  if (args.dry) {
    for (const c of cues) {
      const prompt = args.plain ? c.plainText : c.text;
      console.log(`  [dry] ${c.file} <= "${prompt}" (speed=${c.speed})`);
    }
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const canOptimize = args.optimize && hasBinary('ffmpeg');
  let totalBytes = 0;

  for (const cue of cues) {
    const prompt = args.plain ? cue.plainText : cue.text;
    const outPath = path.join(OUT_DIR, cue.file);
    const rawTmp = path.join(os.tmpdir(), `fish_raw_${cue.id}_${Date.now()}.mp3`);
    process.stdout.write(`Synthesizing ${cue.file} ("${cue.plainText}")... `);
    const mp3Buf = await synthesizeFishTts(cfg, {
      text: prompt,
      speed: cue.speed,
      voiceId: effectiveVoice,
      bitrate: 64
    });
    fs.writeFileSync(rawTmp, mp3Buf);
    try {
      if (canOptimize) {
        optimizeMp3WithFfmpeg(rawTmp, outPath, args.kbps);
      } else {
        fs.copyFileSync(rawTmp, outPath);
      }
    } finally {
      if (fs.existsSync(rawTmp)) fs.unlinkSync(rawTmp);
    }

    const info = probeAudio(outPath);
    totalBytes += info.size;
    const durStr = info.duration != null ? `${info.duration.toFixed(2)}s` : 'n/a';
    const kbpsStr = info.bitRate != null ? `${Math.round(info.bitRate / 1000)}kbps` : 'n/a';
    console.log(
      `OK (${(info.size / 1024).toFixed(1)} KB, ${durStr}, ${info.codec || 'mp3'} ${kbpsStr} ${info.sampleRate || '?'}Hz ${info.channels || '?'}ch)`
    );
    if (info.duration != null && (info.duration < 0.35 || info.duration > 6.0)) {
      throw new Error(`Suspicious duration ${info.duration.toFixed(2)}s for ${cue.file}; aborting.`);
    }
  }

  // Verify aggregate fish/ directory size budget (< 150 KB)
  const dirBytes = fs.readdirSync(OUT_DIR)
    .filter(f => f.endsWith('.mp3'))
    .reduce((acc, f) => acc + fs.statSync(path.join(OUT_DIR, f)).size, 0);
  console.log(
    `Generated ${cues.length} Fish Audio cues (${(totalBytes / 1024).toFixed(1)} KB written; fish/ total = ${(dirBytes / 1024).toFixed(1)} KB / ${(MAX_FISH_DIR_BYTES / 1024).toFixed(0)} KB budget).`
  );
  if (dirBytes > MAX_FISH_DIR_BYTES) {
    throw new Error(`fish/ directory (${(dirBytes / 1024).toFixed(1)} KB) exceeds 150 KB budget!`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(err => {
    console.error(`[generate-fish-audio] ${err.message}`);
    process.exit(1);
  });
}
