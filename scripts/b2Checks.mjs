// B2 checks (the UI, warp, journal and save bugs of docs/cards/B2.md): node scripts/b2Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5194 (and stopped again).
// Headless Edge (scripts/b2Browser.js through g7Shot.mjs) at 1180x820 (behaviour and layout), a phone upright and a phone on its side (layout); at 1180x820 then
// a reload on a broken old save (scripts/b2Reload.js).
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5194; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const J = l => { try { return JSON.parse(l); } catch { return null; } };
for (const [size, touch] of [['1180x820', ''], ['390x844', '1'], ['844x390', '1']]) {
  const desk = size === '1180x820';
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', 'scripts/b2Browser.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '600', TOUCH: touch, ...(desk ? { THEN: 'scripts/b2Reload.js' } : {}) } });
  const lines = b.stdout.trim().split('\n'), R = J(lines[0]);
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
  if (!R) continue;
  const j = v => JSON.stringify(v), gb = R.goBack, m = R.map, s = R.sent, p = R.photo;
  ok(gb.both && gb.apart && gb.backReach && gb.goReach, `${size} a place's page: "Go" and the "Map" back button side by side, both can be tapped ${j(gb)}`);
  ok(m.w >= (size === '390x844' ? 250 : 300) && m.tags >= 5 && m.goOnGo === 0, `${size} journal map: ${m.w} px wide, ${m.tags} "Go" tags, none on another ${j(m)}`);
  ok(s.keep && s.book, `${size} the Sent card: both buttons on screen and tappable ${j(s)}`);
  ok(p.inside && p.shutter && p.apart && p.close && p.auto && p.h >= 120, `${size} photo Pro: the panel on screen, clear of the shutter, close and Auto ${j(p)}`);
  if (!desk) continue;
  const f = R.fire, k = R.keys, rest = R.rest, w = R.wild, lk = R.look, pt = R.pitch;
  ok(f.sat && f.tags === 0 && f.went === false && f.canAfter, `sitting by the fire: no "Go", no warp; both again after standing ${j(f)}`);
  ok(f.closed && f.stillSitting, `Esc closes the journal and does not stand you up ${j(f)}`);
  ok(!k.space && !k.arrow && k.quiet === 0 && k.jCloses && k.walkSpace && k.heard, `a card keeps the keys: Space and arrows left to it, E and F quiet, J closes; walking again they work ${j(k)}`);
  ok(rest.r && !rest.open && rest.held && !rest.can, `My Camp rest fade: J opens nothing, no warp ${j(rest)}`);
  ok(w.r && !w.open && w.resting && w.held, `wild camp rest fade: J opens nothing, you stay held ${j(w)}`);
  ok(lk.looking && !lk.open && lk.still && lk.walked < 0.1, `a Look: J opens nothing, you cannot walk off ${j(lk)}`);
  ok(pt.went && pt.here === 'camp' && !pt.joined && pt.mode === 'free' && pt.canJoin, `a warp off a multi-pitch ledge leaves the group; the Join pill is back at the wall ${j(pt)}`);
  const after = J((lines.find(l => l.startsWith('after reload ')) || '').slice('after reload '.length));
  ok(!!after && after.here === 'coast' && after.lang === 'th' && after.pages.length === 7 && after.walked > 0.5, `reload on a broken old save: starts where you were, in Thai, all 7 book pages open, walking ${j(after)}`);
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
