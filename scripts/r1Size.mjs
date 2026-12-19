// JS at start (gzip KB) of a real build: node scripts/r1Size.mjs
import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'r1-build-')), r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const dir = path.join(out, 'assets'), js = fs.readdirSync(dir).filter(f => f.endsWith('.js')), html = fs.readFileSync(path.join(out, 'index.html'), 'utf8'), start = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
for (const f of [...start]) for (const q of [f, ...imports(f)]) if (!start.has(q)) { start.add(q); for (const z of imports(q)) start.add(z); }
const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024;
console.log('status', r.status, r.stderr.slice(0, 300), 'start JS', js.filter(f => start.has(f)).reduce((a, f) => a + gz(f), 0).toFixed(2), 'KB gzip; lazy', js.filter(f => !start.has(f)).map(f => f + ' ' + gz(f).toFixed(1)).join(', '));
fs.rmSync(out, { recursive: true, force: true });
