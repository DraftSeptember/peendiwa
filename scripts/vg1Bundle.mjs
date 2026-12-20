// VG1: node scripts/vg1Bundle.mjs  -> builds to a temp dir and prints the gzip KB of the scripts index.html loads at start (limit 320), and of every chunk
import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vg1-build-')), r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8' });
if (r.status) { console.log(r.stderr); process.exit(1); }
const dir = path.join(out, 'assets'), html = fs.readFileSync(path.join(out, 'index.html'), 'utf8'), start = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
let tot = 0; for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) { const kb = zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length / 1024; if (start.has(f)) tot += kb; console.log((start.has(f) ? 'START ' : 'lazy  ') + f.padEnd(40) + kb.toFixed(2) + ' KB'); }
console.log('JS at start: ' + tot.toFixed(2) + ' KB gzip (limit 320)'); fs.rmSync(out, { recursive: true, force: true });
