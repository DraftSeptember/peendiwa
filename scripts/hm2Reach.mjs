// HM2: report which routes the model's shorter arms cannot climb (nothing is changed).   node scripts/hm2Reach.mjs [zones=camp,woods,crags,azure,home] [--old]
// One headless Edge run per zone and body (scripts/hm2Reach.js); needs a dev server: G7URL=http://localhost:<port>/?debug (else one is started on port 5266).
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hm2r-'));
const zones = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'camp,woods,crags,azure,home').split(','), both = !process.argv.includes('--new-only');
let server = null, url = process.env.G7URL;
if (!url) { server = spawn(process.execPath, [vite, '--port', '5266', '--strictPort'], { cwd: root, stdio: 'ignore' }); url = 'http://localhost:5266/?debug'; for (let i = 0; i < 100; i++) { try { if ((await fetch('http://localhost:5266/')).ok) break; } catch { /* wait */ } await sleep(200); } }
const browser = fs.readFileSync(path.join(root, 'scripts', 'hm2Reach.js'), 'utf8'), all = {};
for (const zone of zones) for (const old of both ? [false, true] : [false]) {
  const f = path.join(tmp, `${zone}-${old}.js`); fs.writeFileSync(f, `const CASE = ${JSON.stringify({ zone, old })};\n${browser}`);
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1920x1080', '-', f], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '1500', FREEZE: '1' } });
  let R = null; try { R = JSON.parse(b.stdout.trim().split('\n')[0]); } catch { console.log(zone, old ? 'OLD' : 'MODEL', 'run failed:', (b.stdout + b.stderr).slice(0, 400)); }
  (all[zone] ||= {})[old ? 'old' : 'model'] = R; console.log(zone, old ? 'old body' : 'model body', R ? R.map(r => `${r.id}:${r.done ? 'done' : r.fail || r.err || 'no'}(${r.moves}/${r.N})`).join(' ') : 'none');
}
fs.writeFileSync(path.join(root, '.cache', 'hm2Reach.json'), JSON.stringify(all, null, 1)); server?.kill();
