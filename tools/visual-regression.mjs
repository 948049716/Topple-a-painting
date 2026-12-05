import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UPDATE = process.argv.includes('--update');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css; charset=utf-8'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
  const full = path.resolve(ROOT, rel);
  const insideRoot = full === ROOT || full.startsWith(ROOT + path.sep);
  const touchesGit = rel === '.git' || rel.startsWith('.git/') || rel.includes('/.git/');
  if (!insideRoot || touchesGit || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(full).pipe(res);
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 4173;
  const url = `http://127.0.0.1:${port}/preview/index.html`;
  const pyArgs = [path.join(ROOT, 'tools', 'visual-regression.py'), '--url', url];
  if (UPDATE) pyArgs.push('--update');

  const child = spawn('python3', pyArgs, { stdio: 'inherit', cwd: ROOT });
  child.on('exit', code => {
    server.close();
    process.exit(code ?? 1);
  });
  child.on('error', err => {
    console.error('Failed to launch python3 visual regression runner:', err.message);
    server.close();
    process.exit(1);
  });
});
