// G9: node scripts/g9Shots.mjs <prefix>  -> docs/cards/shots-g9/<prefix>-{easy,shell1}-{f40,rest}.png (1180x820, dev server on 5199).
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const prefix = process.argv[2], tpl = fs.readFileSync('scripts/g9Shot.js', 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'g9s-'));
const jobs = [['hub', 'easy', 8, 40, 'easy-f40'], ['hub', 'easy', 8, 110, 'easy-rest'], ['shell', 'shell-1', 10, 40, 'shell1-f40'], ['shell', 'shell-1', 10, 75, 'shell1-rest']];
for (const [sec, id, stop, f, name] of jobs) {
  const file = path.join(dir, name + '.js'); fs.writeFileSync(file, tpl.replace('@SECTOR@', sec).replace('@ID@', id).replace('@STOP@', stop).replace('@F@', f));
  const r = spawnSync('node', ['scripts/g7Shot.mjs', '1180x820', `docs/cards/shots-g9/${prefix}-${name}.png`, file], { env: { ...process.env, G7URL: 'http://localhost:5199/?debug' }, encoding: 'utf8' });
  console.log(name, r.stdout.replace(/\n/g, ' '));
}
fs.rmSync(dir, { recursive: true, force: true });
