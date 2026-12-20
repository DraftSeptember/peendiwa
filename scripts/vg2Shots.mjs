// VG2 shots: node scripts/vg2Shots.mjs <dev server url> <out folder> <tag: before|after> [size WxH] [scene...]
// Scenes (the V2 shot body, scripts/v2Shots.js, FREEZE=1 so main and this branch draw the same instants): camp, woods, coast, crags, cragswide. Writes <scene>-<tag>-<size>.png
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const [url, outDir, tag, size = '1920x1080', ...scenes] = process.argv.slice(2);
const list = scenes.length ? scenes : ['camp', 'woods', 'cragswide', 'coast'];
fs.mkdirSync(outDir, { recursive: true });
for (const s of list) {
  const f = path.join(os.tmpdir(), 'vg2shot-' + process.pid + '.js'); fs.writeFileSync(f, `const SHOT = ${JSON.stringify(s)};\n` + fs.readFileSync(new URL('./v2Shots.js', import.meta.url), 'utf8'));
  const png = path.join(outDir, s + '-' + tag + '-' + size + '.png');
  const r = spawnSync('node', ['scripts/g7Shot.mjs', size, png, f], { env: { ...process.env, G7URL: url.replace(/\/?(\?.*)?$/, '') + '/?debug', FREEZE: '1' }, encoding: 'utf8', maxBuffer: 1 << 28 });
  console.log(s, (r.stdout || '').trim().split('\n')[0].slice(0, 300), r.stderr?.slice(0, 200) || '');
}
