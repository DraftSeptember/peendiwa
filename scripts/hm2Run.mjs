// HM2: run one browser body (a .js file with CASE) once through g7Shot.   node scripts/hm2Run.mjs <file.js> '<CASE json>'     (G7URL = a dev server with ?debug, else one on port 5267)
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let server = null, url = process.env.G7URL;
if (!url) { server = spawn(process.execPath, [vite, '--port', '5267', '--strictPort'], { cwd: root, stdio: 'ignore' }); url = 'http://localhost:5267/?debug'; for (let i = 0; i < 100; i++) { try { if ((await fetch('http://localhost:5267/')).ok) break; } catch { /* wait */ } await sleep(200); } }
const f = path.join(os.tmpdir(), 'hm2run-' + process.pid + '.js'); fs.writeFileSync(f, `const CASE = ${process.argv[3] || '{}'};\n` + fs.readFileSync(path.resolve(process.argv[2]), 'utf8'));
const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1920x1080', '-', f], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' } });
console.log(b.stdout.slice(0, 3000) + b.stderr.slice(0, 500)); server?.kill();
