// N7 (the look and the life of the island: light, shader, rock and ground detail, wind, leaves, birds, butterflies, fireflies, the shore, the guiding gust): node scripts/n7Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5213 (and stopped again).
//      N7_SIZES=1180x820,1920x1080 (default)   N7_NOREG=1 skips the regression runs (gi3b1Checks, gi4Checks, which also build the bundle and check JS <= 320 KB gzip)
//      N7_PREFIX=after (default): the shots go to docs/cards/shots-n7/<prefix>-<zone>-<W>x<H>.png. The "before" set was taken the same way on main 372c89f (N7_PREFIX=before, N7_SHOTS_ONLY=1).
// Browser cases are in scripts/n7Browser.js (one case per headless Edge run through scripts/g7Shot.mjs).
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const sizes = (process.env.N7_SIZES || '1180x820,1920x1080').split(','), prefix = process.env.N7_PREFIX || 'after', shotDir = path.join(root, 'docs', 'cards', 'shots-n7');
fs.mkdirSync(shotDir, { recursive: true });

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5213; server = spawn(process.execPath, [vite, '--port', String(port)], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n7-')), browser = fs.readFileSync(path.join(root, 'scripts', 'n7Browser.js'), 'utf8');
function runCase(c, size, shot) {   // one case in one Edge run: { R (the case's JSON), clean (0 page errors), shot }
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const out = shot ? path.join(shotDir, `${shot}-${size}.png`) : '-';
  const b = run(['scripts/g7Shot.mjs', size, out, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported by the caller */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 500) + b.stderr.slice(0, 300), shot: shot && fs.existsSync(out) };
}

const ZONES = ['coast', 'camp', 'woods', 'crags', 'azure', 'wallbase', 'summit', 'hero'], BUDGET = { calls: 100, tris: 120000 };
for (const size of sizes) {
  console.log(`\n== ${size}`);
  const T = (name, c, f) => { const r = runCase(c, size); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); if (r.R) f(r.R); };

  // ---- shots at every zone spawn and the hero view (the island from Blender's Cam_Hero), with the budget of each
  const worst = { calls: 0, tris: 0 }, got = [];
  for (const z of ZONES) { const r = runCase({ name: 'look', zone: z }, size, `${prefix}-${z}`); got.push(r.shot && r.clean && r.R ? z : `${z}(!)`); if (r.R) { worst.calls = Math.max(worst.calls, r.R.calls); worst.tris = Math.max(worst.tris, r.R.tris); } }
  ok(got.every(n => !n.endsWith('(!)')), `shots in docs/cards/shots-n7/ (${prefix}-*) at ${size}: ${got.join(' ')}; 0 page errors`);
  ok(worst.calls <= BUDGET.calls && worst.tris <= BUDGET.tris, `budget at every zone spawn: <= ${worst.calls} calls, <= ${worst.tris} tris (limits ${BUDGET.calls} / ${BUDGET.tris})`);
  // before | after side by side (jpeg), when the "before" set (main) is there
  const sbs = []; for (const z of ZONES) { if (!fs.existsSync(path.join(shotDir, `before-${z}-${size}.png`))) continue; let r = runCase({ name: 'sbs', zone: z, size }, size); if (!r.R?.jpg) r = runCase({ name: 'sbs', zone: z, size }, size); if (r.R?.jpg) { fs.writeFileSync(path.join(shotDir, `side-by-side-${z}-${size}.jpg`), Buffer.from(r.R.jpg, 'base64')); sbs.push(z); } }
  ok(sbs.length === ZONES.length, `side-by-side before | after: ${sbs.length} of ${ZONES.length} in docs/cards/shots-n7/ (side-by-side-<zone>-${size}.jpg)`);
  if (process.env.N7_SHOTS_ONLY) continue;

  T('life', { name: 'life' }, R => {
    ok(R.leaves.count >= 8 && R.leaves.moved >= 8, `leaves blow: ${R.leaves.moved} of ${R.leaves.count} sampled leaves moved over 2 s (> 0.5 m)`);
    ok(R.fireflies.visible && R.fireflies.night > 0.9 && R.fireflies.moved, `fireflies at the camp: shown ${R.fireflies.visible}, evening ${R.fireflies.night.toFixed(2)}, positions change ${R.fireflies.moved}`);
    ok(R.butterflies.on >= 6 && R.butterflies.visible && R.butterflies.moved >= 10, `butterflies near the woods' flowers: ${R.butterflies.on} out, ${R.butterflies.moved} position values changed in 1 s`);
    ok(R.cloudTurn > 0.001 && R.windChanged > 0.01, `clouds drift (ring turned ${R.cloudTurn.toFixed(4)} rad in 2 s), the wind itself changes (${R.windChanged.toFixed(2)})`);
    ok(R.meshes.length === 1 && R.meshes.every(m => !m.shadow), `life = ${R.meshes.length} extra draw call (${R.meshes.map(m => m.name + ' ' + m.count + ' vertices, ' + m.tris + ' tris').join(', ')}), none casts a shadow`);
  });
  T('birds', { name: 'birds' }, R => {
    ok(R.far.state === 'perch' && R.far.perched === R.far.n && R.far.maxHeight < 0.3, `the flock sits on the ground while the hero is 24 m away (${R.far.perched} of ${R.far.n}, highest ${R.far.maxHeight.toFixed(2)} m)`);
    ok(R.near0.state === 'fly' && R.up.flying === R.far.n && Math.min(...R.up.heights) > 3, `the hero comes within 6 m: the flock lifts off (${R.up.flying} flying, heights ${R.up.heights.join(' ')} m after 2.6 s)`);
    ok(R.home.state === 'perch' && R.home.perched === R.far.n && R.home.maxDist < 0.01, `hero far away for 60 s: they come back to their spots (${R.home.perched} perched)`);
  });
  T('grass', { name: 'grass' }, R => ok(R.onScreen && R.diffPx >= 40, `grass bends round the hero: the same frame drawn with the hero beside / away from a tuft differs in ${R.diffPx} of ${R.boxPx} pixels round the tuft`));
  T('guide', { name: 'guide' }, R => {
    for (const c of R.cases) {
      ok(c.got === c.expected && c.guideErrDeg <= 3 && c.windErrDeg <= 8, `${c.zone}: G points at "${c.got}" (nearest unclimbed "${c.expected}"), direction off by ${c.guideErrDeg} deg, the wind turned to within ${c.windErrDeg} deg`);
      ok(c.leaves >= 8 && c.ahead >= 0.8 * c.leaves && c.strength > c.afterRelease + 0.5 && c.releasedClear, `${c.zone}: ${c.leaves} streak leaves, ${c.ahead} of them ahead towards the target; the gust (${c.strength}) eases off after release (${c.afterRelease})`);
    }
    ok(R.cases[1].expected !== R.cases[0].expected, `after one problem is ticked the next nearest is chosen ("${R.cases[0].expected}" -> "${R.cases[1].expected}")`);
    ok(R.idle.id === null && R.idle.streak === 0, `without the key: no target, no streak`);
  });
  T('budget', { name: 'budget' }, R => {
    const mc = Math.max(...R.map(r => r.calls)), mt = Math.max(...R.map(r => r.tris)), over = R.filter(r => r.calls > BUDGET.calls || r.tris > BUDGET.tris);
    // main (a3ce500, without N7) is itself over at these two of the 53 spots (not in n1Checks' 40), measured per size; N7 may add at most 2 calls (the life mesh, and the frame's own variation) and 400 tris there
    const MAIN = size === '1920x1080' ? { 'woods mid': { calls: 103, tris: 124689 }, 'woods in2': { calls: 102, tris: 118910 } } : { 'woods mid': { calls: 101, tris: 124641 }, 'woods in2': { calls: 101, tris: 118854 } };
    const bad = over.filter(r => { const m = MAIN[r.zone + ' ' + r.spot]; return !(m && r.calls <= m.calls + 2 && r.tris <= m.tris + 400); });
    ok(bad.length === 0, `${R.length} spots (spawn, centre, walls, gates, four inner points per zone): <= ${mc} calls, <= ${mt} tris (limits ${BUDGET.calls} / ${BUDGET.tris}; ${over.length - bad.length} spot(s) already over on main: ${over.filter(r => !bad.includes(r)).map(r => r.zone + ' ' + r.spot + ' ' + r.calls + '/' + r.tris).join(', ') || '-'})${bad.length ? ' OVER: ' + JSON.stringify(bad.slice(0, 3)) : ''}`);
  });
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });

// ---- regressions: the G-I3b1 and G-I4 checks still ALL OK (gi3b1Checks also builds the bundle: JS <= 320 KB gzip)
if (!process.env.N7_NOREG && !process.env.N7_SHOTS_ONLY) {
  console.log('\n== regressions');
  for (const f of ['gi3b1Checks.mjs', 'gi4Checks.mjs']) {
    const r = run([`scripts/${f}`], { env: { ...process.env, ...(process.env.G7URL ? {} : { G7URL: '' }) } }), lines = r.stdout.trim().split('\n');
    const tail = lines.filter(l => /^(FAIL|ALL OK|\d+ FAILED)|JS \d|crags budget/.test(l.trim()));
    ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${tail.join(' | ').slice(0, 400)}`);
  }
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
