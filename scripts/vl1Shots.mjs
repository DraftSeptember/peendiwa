// VL1 shots: node scripts/vl1Shots.mjs <dev server url> <out folder> <tag: before|after> [size WxH] [scene...]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const [url, outDir, tag, size = '1920x1080', ...scenes] = process.argv.slice(2);
const list = scenes.length ? scenes : ['cragswide', 'foot:crags-sw:0:6:1.6', 'foot:crags-sw:50:6:1.6', 'foot:crags-sw:-50:6:1.6', 'foot:crags-w:0:6:1.6', 'foot:crags-w:50:6:1.6', 'foot:crags-w:-50:6:1.6', 'foot:crags-nw:0:6:1.6', 'foot:crags-n:0:6:1.6'];
fs.mkdirSync(outDir, { recursive: true });
for (const s of list) {
  const f = path.join(os.tmpdir(), 'vl1shot-' + process.pid + '.js'); fs.writeFileSync(f, `const SHOT = ${JSON.stringify(s)}, WIN = 700;\n` + fs.readFileSync(new URL('./vl1Shots.js', import.meta.url), 'utf8'));
  const png = path.join(outDir, s.replace(/[:]/g, '_') + '-' + tag + '-' + size + '.png');
  const r = spawnSync('node', ['scripts/g7Shot.mjs', size, png, f], { env: { ...process.env, G7URL: url + '/?debug', FREEZE: '1' }, encoding: 'utf8', maxBuffer: 1 << 28 });
  const first = (r.stdout || '').trim().split('\n')[0]; let j = null; try { j = JSON.parse(first); } catch { /* not JSON */ }
  if (j?.imgs) { j.imgs.forEach((d, i) => fs.writeFileSync(path.join(outDir, `vineseq-${tag}-${i + 1}.png`), Buffer.from(d.split(',')[1], 'base64'))); delete j.imgs; }
  console.log(s, j ? JSON.stringify(j) : (r.stdout || '').slice(0, 300), r.stderr?.slice(0, 200) || '');
}
