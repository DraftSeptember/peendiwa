// VG1 helper: node scripts/vg1Shot.mjs <spot> <WxH> <out.png> [extra query, e.g. v1=0]   (G7URL = dev server, default http://localhost:5262/?debug)
// Runs scripts/v1Shots.js for the spot through g7Shot.mjs (FREEZE=1) and prints its JSON (calls, tris, sky, ground mean colours).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const [spot, size, png, extra = ''] = process.argv.slice(2), root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg1-')), f = path.join(tmp, 'b.js'); fs.writeFileSync(f, `const SHOT = '${spot}';\n` + fs.readFileSync(path.join(root, 'scripts', process.env.VG1BODY || 'v1Shots.js'), 'utf8'));
const base = process.env.G7URL || 'http://localhost:5262/?debug';
const r = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, png, f], { cwd: root, encoding: 'utf8', env: { ...process.env, G7URL: base + (extra ? '&' + extra : ''), G7TIMEOUT: '600', FREEZE: '1' } });
console.log(r.stdout.trim()); fs.rmSync(tmp, { recursive: true, force: true });
