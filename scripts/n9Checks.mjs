// N9 checks (gear, inventory, the camp shop): node scripts/n9Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5199 (and stopped again). SIZES=1180x820 for one size, NOBUILD=1 skips the bundle size.
// 1 JS at start <= 320 KB gzip in a real build (the panel and the shop are lazy chunks) · 2 in headless Edge at 1180x820 and 1920x1080 (scripts/n9Browser.js through g7Shot.mjs): chalk coins (+5 first send, +1 after,
//   none for Nok, a real send gives them), the stall and its pill at the camp, E opens the shop, buying costs coins only, I and the pebble open the gear panel, equip changes what you wear, the colours on the rig,
//   each effect changing its number in the climb, EN and TH, <= 100 calls and <= 120k tris, 0 page errors · 3 the shots in docs/cards/shots-n9/.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const SIZES = (process.env.SIZES || '1180x820,1920x1080').split(',');

// 1 the bundle
if (!process.env.NOBUILD) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n9-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazy = js.filter(f => !startJs.has(f)), lazyKb = gzk(lazy);
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazy.length} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazy.length} (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(lazy.length >= 1 && !startJs.has(lazy[0]) && lazyKb > 15, `the journal and the gear panel, the shop and the numbers are one lazy chunk (ui/lazy.js): ${lazy.join(', ')} ${lazyKb.toFixed(2)} KB`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 2 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5199; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const shotDir = path.join(root, 'docs', 'cards', 'shots-n9'); fs.mkdirSync(shotDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n9-shots-'));
const PRE = `const step = n => g.step(n, 1 / 60), key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })), sleep = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100 && !g.n9; i++) await sleep(100);
const send = id => dispatchEvent(new CustomEvent('climb:complete', { detail: { id, nok: false } })); localStorage.removeItem('peendiwa.v1'); g.gear.reset(); g.gear.dress(); for (let i = 0; i < 40; i++) send('s' + i);
g.goto('camp'); step(40); for (let i = 0; i < 100 && !g.n9.shop; i++) { await sleep(100); step(2); } const [px, pz] = g.n9.stall, face = Math.atan2(5 - px, 178 - pz);
const at = (d, yaw) => { g.teleport(px + Math.sin(face) * d, pz + Math.cos(face) * d, yaw ?? face + Math.PI); g.cam.st.yaw = yaw ?? face + Math.PI; g.cam.st.pitch = 0.12; step(40); };\n`;
const SHOTS = {
  stall: PRE + `at(9); return { pill: g.n9.shop.pill.visible, near: g.n9.shop.near };`,
  shop: PRE + `at(7.5); key('KeyE'); step(5); return { open: !!document.querySelector('.n9b') && document.querySelector('.n9b').style.display === 'flex' };`,
  gear: PRE + `at(8); for (const id of ['dune', 'edge', 'cord', 'foam', 't1', 'p2', 'h1']) { g.gear.buy(id); g.gear.equip(id); } step(10); key('KeyI'); for (let i = 0; i < 40 && document.querySelector('.n9b')?.style.display !== 'flex'; i++) { await sleep(50); step(1); } return { coins: g.gear.coins };`,
  dressed: PRE + `at(8); for (const id of ['t1', 'p2', 'h1']) { g.gear.buy(id); g.gear.equip(id); } g.cam.st.pitch = 0.2; step(30); return { top: g.gear.worn('top').id };`,
  pad: PRE + `g.goto('woods'); step(30); g.flushExtras(true); for (const id of ['foam', 'soft']) { g.gear.buy(id); g.gear.equip(id); } g.modes.enterClimb('woods-b3'); step(300); return { hw: g.climb.walls['woods-b3'].pad.hw, gx: g.climb.S.gx };`,
};
const shotRes = {}; let allErrs = true;
const num = (v, d = 2) => (typeof v === 'number' ? +v.toFixed(d) : v);
for (const size of SIZES) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/n9Browser.js'], { env: { ...process.env, G7URL: url, G7TIMEOUT: '420' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
  if (R) {
    const S0 = R.start; ok(S0.slots === 8 && S0.items >= 20 && S0.effects >= 7 && S0.cosmetic >= 10 && S0.coins === 0 && Object.values(S0.fx).every(v => v === 0), `${size} gear data: ${S0.slots} slots, ${S0.items} items (${S0.effects} with an effect, ${S0.cosmetic} for the rig), at the start ${S0.coins} coins, worn ${S0.worn}, no effects`);
    const K = R.coins; ok(K.first === 5 && K.again === 1 && K.nok === 0 && K.other === 5 && K.saved && K.sends['x-a'] === 2, `${size} chalk coins: first send +${K.first}, the next +${K.again}, Nok +${K.nok}, another problem +${K.other}, saved in the save (sends ${JSON.stringify(K.sends)})`);
    ok(R.real.done && R.real.gave === 5 && R.real.sends === 1, `${size} a real top-out of woods-b3 gives +${R.real.gave} (climb:complete, ${R.real.sends} send saved)`);
    const H = R.shop; ok(H.built && H.near && H.pill && /Shop/.test(H.pillText) && !H.pillFar, `${size} the gear hut at the camp ${H.stall}: pill "${H.pillText.trim()}" near it, gone 16 m away`);
    ok(H.open && H.uiOpen && /^\d+ chalk coins$/.test(H.coinsLine ?? ''), `${size} E opens the shop (${H.title}; ${H.coinsLine})`);
    ok(R.coinsBefore >= 26 && Object.values(H.price).every(p => p.has && !p.dis), `${size} buy buttons: ${JSON.stringify(H.price)} (coins before ${R.coinsBefore})`);
    ok(H.bought.owns && H.bought.spent === 14 && H.bought.gone && H.tooPoor.dis && H.tooPoor.same && !H.tooPoor.owns && H.second && H.saved && H.closed, `${size} buying: Dune Dust cost ${H.bought.spent} chalk coins, a too-dear one cannot be bought, saved, Esc closes it`);
    const I = R.inv; ok(I.open && I.rows === I.rowsWant && I.eq && I.uiOpen && I.pebble && I.byPebble, `${size} I opens the gear panel (${I.rows} slots), the Gear pebble too`);
    ok(I.afterDune.worn === 'dune' && I.afterDune.fric === 0.05 && /Friction \+5%/.test(I.afterDune.line) && I.afterDune.saved === 'dune' && I.back === 'ch0' && I.closed, `${size} equip: Dune Dust worn, "${I.afterDune.line}", saved; back to plain chalk; Esc closes it`);
    ok(R.rig.length === 4 && R.rig.every(r => r.changed) && R.rig[0].top === R.rig[0].col && R.rig[1].pants === R.rig[1].col && R.rig[2].hat === R.rig[2].col && R.rig[3].shoes === R.rig[3].col, `${size} the rig: ${R.rig.map(r => `${r.id} ${r.col} (picture changed ${r.changed})`).join(', ')}`);
    ok(R.climbOut.top === R.rig[0].col && R.climbOut.pants === R.rig[1].col && R.climbOut.hat === R.rig[2].col, `${size} the climbing body wears them too: ${JSON.stringify(R.climbOut)}`);
    const B = R.base, G = R.gear, Sf = R.soft;
    ok(num(R.dune.woods.friction / B.woods.friction) === 1.05, `${size} chalk A, friction: ${B.woods.friction} -> ${R.dune.woods.friction} (x${num(R.dune.woods.friction / B.woods.friction, 3)}, +5%)`);
    ok(num(G.woods.chalk / B.woods.chalk) === 1.8, `${size} chalk B, lasts longer: ${B.woods.chalk} s -> ${G.woods.chalk} s (x${num(G.woods.chalk / B.woods.chalk)})`);
    ok(num(G.woods.crimp / B.woods.crimp, 2) === 0.84 && G.woods.jug === B.woods.jug, `${size} Edgeline on granite, crimps cost less: pump factor ${B.woods.crimp} -> ${G.woods.crimp} (x${num(G.woods.crimp / B.woods.crimp)}), jugs ${G.woods.jug} the same`);
    ok(num(G.coast.crimp / B.coast.crimp, 2) === 0.92, `${size} Edgeline on limestone, half as much: ${B.coast.crimp} -> ${G.coast.crimp} (x${num(G.coast.crimp / B.coast.crimp)})`);
    ok(num(Sf.coast.smear / (B.coast.smear * 1.05 / 1.05) ) > 1.2 && Sf.coast.smear > G.coast.smear, `${size} Softpaw on limestone, smear holds steeper: ${G.coast.smear}° (Edgeline) -> ${Sf.coast.smear}° (x${num(Sf.coast.smear / G.coast.smear)}); in the woods ${Sf.woods.smear}° (half)`);
    ok(R.base.belay.band[0] === 0.1 && R.base.belay.band[1] === 1.1 && G.belay.band[0] === -0.05 && G.belay.band[1] === 1.4, `${size} Softline rope: the good slack band ${JSON.stringify(R.base.belay.band)} -> ${JSON.stringify(G.belay.band)} m`);
    ok(R.base.belay.short === 15 && num(G.belay.short, 1) === 9, `${size} Easybrake device: a short clip costs ${R.base.belay.short} -> ${G.belay.short} pump`);
    ok(num(G.woods.padBox[0] / B.woods.padBox[0]) === 1.3 && num(G.woods.padBox[1] / B.woods.padBox[1]) === 1.3, `${size} Big Foam pad: the crash pad ${JSON.stringify(B.woods.padBox)} -> ${JSON.stringify(G.woods.padBox)} m (half sizes, x1.3)`);
    const L = R.lang; ok(L.en.pill.trim() === 'Shop' && L.th.pill.trim() === 'ร้านค้า' && /Gear/.test(L.en.peb) && /ชุดปีน/.test(L.th.peb), `${size} EN/TH pill "${L.en.pill.trim()}" / "${L.th.pill.trim()}", pebble "${L.en.peb.split('|').pop()}" / "${L.th.peb.split('|').pop()}"`);
    ok(/Chalk corner/.test(L.en.shop) && /มุมชอล์ก/.test(L.th.shop) && /Gear/.test(L.en.inv) && /chalk coins/.test(L.en.inv) && /ชุดปีน/.test(L.th.inv) && /เหรียญชอล์ก/.test(L.th.inv) && /Chalk Plain chalk: No special effect/.test(L.en.chalk) && /ชอล์ก ชอล์กธรรมดา: ไม่มีผลพิเศษ/.test(L.th.chalk), `${size} EN/TH panels: "${L.en.chalk}" / "${L.th.chalk}"`);
    ok(R.budgetOk, `${size} budget: ${R.budget.map(b => `${b.name} ${b.calls} calls ${(b.tris / 1000).toFixed(1)}k`).join(', ')} (max 100 calls, 120k tris, shadows included)`);
    ok(R.final.mode === 'walk' && !R.final.uiOpen && R.final.phase === 'idle', `${size} ends walking with no card open: ${JSON.stringify(R.final)}`);
  }
  for (const [name, body] of Object.entries(SHOTS)) {
    const f = path.join(tmp, name + '.js'), png = path.join(shotDir, `${name}-${size}.png`); fs.writeFileSync(f, body);
    const s = run(['scripts/g7Shot.mjs', size, png, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '200' } }), sl = s.stdout.trim().split('\n'); let o = null; try { o = JSON.parse(sl[0]); } catch { /* below */ }
    shotRes[`${name}-${size}`] = o; if (!sl.some(l => l.trim() === 'errors: none')) allErrs = false;
  }
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
ok(allErrs && Object.values(shotRes).every(Boolean), `shots in docs/cards/shots-n9: ${Object.keys(shotRes).join(', ')} (0 page errors)`);
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
