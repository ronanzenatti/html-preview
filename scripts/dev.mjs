// Servidor local que imita o Vercel: SHELL em :3000 (+ /api/resolve) e RENDER em :3001.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import resolveHandler from '../api/resolve.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = (...p) => path.join(root, 'public', ...p);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

execFileSync(process.execPath, [path.join(root, 'build.mjs')], { stdio: 'inherit' });

async function send(res, file, extra = {}) {
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ...extra });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('not found');
  }
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost:3000');
  if (u.pathname === '/api/resolve') {
    const r = await resolveHandler(new Request(u));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  const csp = { 'Content-Security-Policy': "default-src 'self'; frame-src http://localhost:3001; object-src 'none'; base-uri 'none'" };
  if (u.pathname === '/' || u.pathname.startsWith('/gh/')) return send(res, pub('index.html'), csp);
  if (u.pathname === '/shell.js' || u.pathname === '/shell.css') return send(res, pub(u.pathname.slice(1)), csp);
  res.writeHead(404); res.end('not found');
}).listen(3000, () => console.log('SHELL  http://localhost:3000'));

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost:3001');
  if (u.pathname === '/sw.js') return send(res, pub('render', 'sw.js'), { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
  return send(res, pub('render', 'boot.html'));
}).listen(3001, () => console.log('RENDER http://localhost:3001'));
