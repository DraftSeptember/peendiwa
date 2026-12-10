// N17 checks: the surface scan (hold Q / tap the grid pebble: tiles over the ground and rock within 12 m, flat / steep / too steep or water / hold, fading after a few seconds) and crash pads
// put down anywhere at a boulder (a ghost on the grid, green on flat tiles, red when blocked; the count from the N9 pad; a softer landing; picked up again; saved per boulder), and My Camp's
// Decorate grid wearing the same look.
//   node scripts/n17Checks.mjs [--no-shots] [--all]       --all also runs n6, n9 and n1 (each must say ALL OK)
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5249 (and stopped again).
// 1 files and words: the scan is its own lazy chunk; every new word has EN and TH; the camp placer draws its grid with the scan's look (world/scanLook.js)
// 2 JS at start <= 320 KB gzip, the scan chunk is lazy
// 3 headless Edge at 1180x820 (EN), 1180x820 (TH) and 390x844 (touch): the scan by key (held) and by the pebble (a tap), its front, its kinds (water at the coast), its fade; the legend; pads by
//   mouse, keyboard and touch; the count from the gear; red on a tree, too far, no pads left; pick up; turn; a fall without and with a placed pad (layers, pump carried, camera bump, words,
//   the pad squashes); saved per boulder and back after a reload; My Camp's Decorate grid; the budget at a boulder with pads and the scan on (<= 100 draw calls, <= 120k triangles); 0 page errors.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const ROOT = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');
const root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });

// 1 files and words
{
  const { addWords } = await import(new URL('src/world/scanText.js', ROOT)); const S = { en: {}, th: {} }; addWords(S);
  const flat = o => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? Object.keys(v).map(q => k + '.' + q) : [k])).sort().join(',');
  ok(flat(S.en) === flat(S.th) && Object.keys(S.en).length >= 15, `every scan / pad word has EN and TH (${Object.keys(S.en).length} keys, nested ${flat(S.en).split(',').length})`);
  const thai = Object.values(S.th).flatMap(v => (typeof v === 'function' ? [v(1, 2)] : typeof v === 'object' ? Object.values(v) : [v]));
  ok(thai.every(s => /[฀-๿]/.test(s)), 'every TH word is Thai');
  const main = read('src/islandMain.js'), pl = read('src/world/placer.js');
  ok(/import\('\.\/world\/scanLazy\.js'\)/.test(main) && !/from '\.\/world\/scan/.test(main), 'islandMain loads the scan only with a dynamic import (a lazy chunk)');
  ok(/from '\.\/scanLook\.js'/.test(pl) && /gridMesh\(/.test(pl) && /from '\.\/scanLook\.js'/.test(read('src/world/scan.js')), 'the camp placer and the scan draw their grids with the same module (world/scanLook.js)');
  ok(!/from 'three'/.test(read('src/world/scan.js') + read('src/world/scanLook.js') + read('src/ui/scanHud.js')), 'the scan chunk does not import three (that would split three.js out of the start chunk)');
}

// 2 the bundle
let server = null, url = process.env.G7URL;
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n17-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = l => l.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), sc = js.filter(f => /^scan/.test(f));
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(sc.length > 0 && sc.every(f => !startJs.has(f)), `the scan is lazy: ${sc.map(f => f + ' ' + gzk([f]).toFixed(2) + ' KB').join(', ')}`);
  fs.rmSync(out, { recursive: true, force: true });
}
if (!url) {
  const port = 5249; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
  await sleep(500);
}

// 3 the browser. `g` = __game. Returns [[ok, text], ...]
const HELPERS = `
const w = ms => new Promise(r => setTimeout(r, ms)), res = [], ok = (c, m) => res.push([!!c, m]), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], step = (n, dt = 1 / 60) => g.step(n, dt);
const shown = b => { for (let e = b; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const hit = b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!top && (b === top || b.contains(top)); };
const onScreen = b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; };
const lang = await import('/src/data/lang.js'), LANG = (typeof N17LANG !== 'undefined' ? N17LANG : 'en'), TH = LANG === 'th', TOUCH = matchMedia('(pointer: coarse)').matches;
const key = (code, up = true) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); if (up) dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
const budget = () => { let tris = 0, calls = 0; const y0 = g.cam.st.yaw; for (let k = 0; k < 4; k++) { g.cam.st.yaw = y0 + k * Math.PI / 2; step(6); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); tris = Math.max(tris, g.renderer.info.render.triangles); calls = Math.max(calls, g.renderer.info.render.calls); } g.cam.st.yaw = y0; return { tris, calls }; };
const toMarker = b => { g.teleport(b.marker.x, b.marker.z, Math.atan2(b.pos[0] - b.marker.x, b.pos[1] - b.marker.z)); g.cam.st.yaw = Math.atan2(b.pos[0] - b.marker.x, b.pos[1] - b.marker.z); step(20); };
// a fall off the start holds: both hands let go. -> what the body landed on, the pump the next try starts with, the words, the camera's dip
const fallOn = async id => { g.modes.enterClimb(id); for (let i = 0; i < 400 && g.climb.phase !== 'climb'; i++) step(1); const C = g.climb, hip = C.pose.hips.clone(); for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; }
  let land = null, say = '', dip = 0, prevY = null, sq = 0; for (let f = 0; f < 900 && g.modes.mode !== 'walk'; f++) { step(1); if (C.phase === 'fall') { if (C.S.land) land = { layers: C.S.land.layers, jar: C.S.land.jar, bump: C.S.land.bump, say: C.S.land.say, pad: !!C.S.land.pad, t: C.S.land.t };
    const fc = $('#fallchip'); if (fc && shown(fc) && !say) say = fc.textContent; if (C.S.land?.t !== undefined && C.S.land.t < 0.4) dip = Math.max(dip, C.S.land.bump * Math.exp(-C.S.land.t * 6) * Math.abs(Math.sin(Math.min(C.S.land.t * 24, Math.PI * 3)))); sq = Math.max(sq, ...g.scan.pads.list.map(p => p.sq)); } }
  step(10); g.modes.enterClimb(id); for (let i = 0; i < 400 && g.climb.phase !== 'climb'; i++) step(1); const pump = g.climb.pump; g.climb.S.phase = 'exit'; g.climb.S.t = 1; step(300);
  return { hip: [hip.x, hip.z], land, say, dip, sq, pump }; };
`;
const MAIN = `
localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10);
await g.loadScan(); const S = g.scan, P = S.pads, U = S.mesh.material.uniforms, H = g.scanHud; ok(!!S && !!P && !!H, 'the scan chunk is loaded (scan, pads, buttons)');
const B = g.spots.find(q => q.id === 'easy'); toMarker(B);
// ---- the pebble and the legend
{ const pb = H.pebble; ok(shown(pb) && hit(pb) && onScreen(pb), 'the grid pebble is shown, on screen, and can be hit'); ok((TH ? /สแกนพื้น/ : /Scan the ground/).test(pb.getAttribute('aria-label')) && /Q/.test(pb.getAttribute('aria-label')), 'its label says what it does and the key: ' + pb.getAttribute('aria-label'));
  ok(!shown(H.legend) && !S.mesh.visible, 'no grid and no legend before a scan'); }
// ---- the scan by key: Q held
{ key('KeyQ', false); step(1); const r0 = U.uR.value; step(10); const r1 = U.uR.value; ok(S.on && S.src === 'key' && S.mesh.visible && r1 > r0 && r1 < S.SC.r, 'Q starts the scan: the front grows from the hero (' + r0.toFixed(1) + ' -> ' + r1.toFixed(1) + ' m)');
  step(60); ok(U.uR.value >= S.SC.r && U.uFade.value === 1, 'the front reaches ' + S.SC.r + ' m in under a second (' + U.uR.value.toFixed(1) + ' m)');
  const c = S.counts; ok(c.flat > 300 && c.steep > 0 && c.no > 0 && c.hold > 0, 'tiles of every kind round the boulder: ' + JSON.stringify(c) + ' (' + S.cellCount + ' tiles, ' + S.faceCount + ' on the boulder faces)');
  const far = []; for (let i = 0; i < S.mesh.count; i++) { const p = S.mesh.geometry.attributes.position, x = (p.getX(i * 4) + p.getX(i * 4 + 2)) / 2, z = (p.getZ(i * 4) + p.getZ(i * 4 + 2)) / 2; far.push(Math.hypot(x - g.hero.s.x, z - g.hero.s.z)); } ok(Math.max(...far) <= S.SC.r + 0.5 && Math.max(...far) > S.SC.r - 1, 'the grid reaches about 12 m (furthest tile ' + Math.max(...far).toFixed(1) + ' m)');
  ok(shown(H.legend) && H.legend.querySelectorAll('div').length === 4 && (TH ? /ราบ/ : /Flat/).test(H.legend.textContent) && onScreen(H.legend) && (innerWidth >= 700 || H.legend.getBoundingClientRect().height < 40), 'the legend of the four kinds shows' + (innerWidth < 700 ? ' (one short row on a phone)' : '') + ': ' + [...H.legend.querySelectorAll('div')].map(d => d.textContent).join(' / '));
  // the kinds: flat where the ground is flat, no on a tree, the N1 slope limit
  const hx = g.hero.s.x, hz = g.hero.s.z, tree = g.colliders.filter(q => q.h > 0.15 && q.r > 0.25 && q.r < 1.0 && Math.hypot(q.x - hx, q.z - hz) < 10 && Math.hypot(q.x - hx, q.z - hz) > 3 && S.kindAt(q.x, q.z) !== null && !S.rockAt(q.x, q.z, 99))[0];   // (a trunk or a prop: not a rock's footprint circle)
  ok(!!tree && S.kindAt(tree.x, tree.z) === 'no', 'a tile on a tree trunk says no (' + S.kindAt(tree?.x, tree?.z) + ')'); ok(S.kindAt(hx, hz) === 'flat', 'the tile under the hero says flat');
  ok(S.SC.flat === 20 && S.SLOPE === 65, 'flat up to ' + S.SC.flat + ' deg, steep up to the N1 walk limit ' + S.SLOPE + ' deg, steeper is no');
  for (let i = 0; i < 300; i++) step(1); ok(S.mesh.visible && U.uFade.value === 1, 'while Q is held the grid stays (' + (300 / 60).toFixed(0) + ' s later)');
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'q' })); step(30); let t = 0; for (; t < 600 && S.mesh.visible; t++) step(1); ok(!S.mesh.visible && !S.on && t < 330, 'let go: it fades and is gone after ' + ((t + 30) / 60).toFixed(1) + ' s'); step(2); ok(!shown(H.legend), 'the legend goes with it'); }
// ---- the scan by the pebble (a tap or a click): a few seconds
{ H.pebble.click(); step(2); ok(S.on && S.src === 'tap', 'the pebble starts it too'); let t = 0, mid = 0; for (; t < 600 && S.mesh.visible; t++) { step(1); if (t === 150) mid = U.uFade.value; } ok(mid === 1 && t > 200 && t < 330, 'a tap shows it for ' + (t / 60).toFixed(1) + ' s, then it fades'); }
// ---- no scan with the journal open
{ g.journal.show(); await w(250); step(3); key('KeyQ'); step(5); ok(!S.on, 'with the journal open Q does nothing'); g.journal.hide(); await w(100); step(5); }
// ---- crash pads: the pill at a boulder
toMarker(B); step(10); const pill = $('[data-k=pads]');
{ ok(shown(pill) && hit(pill) && onScreen(pill), 'at a boulder the "Crash pads" pill shows and can be hit'); ok((TH ? /เบาะรองตก/ : /Crash pads/).test(pill.textContent) && (TH ? /วางแล้ว 0 จาก 2/ : /0 of 2 placed/).test(pill.textContent), 'it says how many: ' + pill.textContent.trim());
  pill.click(); step(5); ok(P.on && S.on && S.mesh.visible && P.wall?.id === 'easy', 'pad mode: the grid is on, the pads go to this boulder (' + P.wall?.id + ')');
  for (const b of $$('#padhud .pbtn')) ok(shown(b) && hit(b) && onScreen(b), 'pad bar: ' + b.dataset.k + ' ("' + b.textContent + '") can be hit');
  const st = $('#padstat'); ok(shown(st) && onScreen(st) && (TH ? /วางแล้ว/ : /placed/).test(st.textContent) && (TOUCH ? (TH ? /แตะพื้น/ : /Tap the ground/) : /Enter/).test(st.textContent), 'the bar says why, how many, and how: ' + st.textContent.trim()); }
// ---- the ghost: green on flat tiles, red when blocked, snapped to the 0.5 m tiles
const W = P.wall;
const at = (f, u) => [W.base.x + W.front.x * f + W.right.x * u, W.base.z + W.front.z * f + W.right.z * u];
{ let good = null; for (const f of [2.5, 3, 3.5, 2]) { for (const u of [-1.5, 1.5, 0]) { P.aimAt(...at(f, u)); step(2); if (P.code === 'ok') { good = [f, u]; break; } } if (good) break; }
  ok(!!good && P.ghost.visible && P.ghost.material.color.getHexString() === '4fd16a', 'on flat tiles in front of the boulder the ghost is green (' + good + ')');
  ok(P.aim.every(v => Math.abs(v / 0.5 - Math.round(v / 0.5 - 0.5) - 0.5) < 1e-6), 'the ghost snaps to the middle of a 0.5 m tile: ' + P.aim);
  const fl = []; const c = Math.cos(P.yaw), s = Math.sin(P.yaw); for (const a of [-0.5, 0.5]) for (const b of [-0.35, 0.35]) fl.push(S.groundKindAt(P.aim[0] + a * c + b * s, P.aim[1] - a * s + b * c)); ok(fl.every(k => k === 'flat'), 'the tiles under it are flat: ' + fl);
  // a tree trunk in reach of a boulder (the woods boulders in turn: 'easy' has none within 6.5 m of its face)
  let tr = null, tb = null, tcode = '', tcol = ''; for (const b of g.spots.filter(q => !q.lead && g.climb.walls[q.id])) { P.exit(); toMarker(b); if (!P.enter()) continue; step(2); const Wb = P.wall;
    for (const q of g.colliders.filter(q => q.h > 0.15 && q.r > 0.25 && q.r < 1.0 && Math.hypot(q.x - Wb.pad.x, q.z - Wb.pad.z) < 9 && S.kindAt(q.x, q.z) !== null && !S.rockAt(q.x, q.z, 99))) { P.aimAt(q.x, q.z); step(2); if (P.code !== 'far') { tr = q; tb = b.id; tcode = P.code; tcol = P.ghost.material.color.getHexString(); break; } } if (tr) break; }
  ok(!!tr && tcode === 'hit' && tcol === 'e5483b', 'on a tree trunk by ' + tb + ': red, "' + tcode + '"'); P.exit(); toMarker(B); P.enter(); step(3);
  P.aimAt(...at(9, 0)); step(2); ok(P.code === 'far', 'too far out from the face: red, "' + P.code + '"');
  ok($('#padstat').classList.contains('bad') && (TH ? /ไกล/ : /Too far/).test($('#padstat').textContent), 'the bar says why: ' + $('#padstat').textContent.trim().split('·')[0]);
  const y0 = P.yaw; $('[data-k=pad-turn]').click(); step(2); ok(Math.abs(((P.yaw - y0 + 2 * Math.PI) % (2 * Math.PI)) - Math.PI / 4) < 1e-6, 'Turn turns it 45 degrees'); key('KeyR'); step(2); ok(Math.abs(((P.yaw - y0 + 2 * Math.PI) % (2 * Math.PI)) - Math.PI / 2) < 1e-6, 'R turns it too'); P.yaw = y0;
  // mouse: the ghost follows the ground under the mouse
  if (!TOUCH) { const tgt = at(3, 0.5), p = new g.THREE.Vector3(tgt[0], g.groundHeight(...tgt), tgt[1]), sp = g.worldToScreen(p, g.camera, new g.THREE.Vector2()); P.fixed = false; g.input.mouse = { x: sp.x, y: sp.y }; step(3); ok(Math.hypot(P.aim[0] - tgt[0], P.aim[1] - tgt[1]) < 0.75, 'mouse: the ghost goes where the mouse points (' + P.aim.map(v => v.toFixed(2)) + ' vs ' + tgt.map(v => v.toFixed(2)) + ')'); g.input.mouse = null; }
  // touch: a tap on the ground aims there
  { const tgt = at(2.5, -1), p = new g.THREE.Vector3(tgt[0], g.groundHeight(...tgt), tgt[1]), sp = g.worldToScreen(p, g.camera, new g.THREE.Vector2()), cv = document.getElementById('c'), o = { pointerId: 31, pointerType: 'touch', clientX: sp.x, clientY: sp.y, bubbles: true, isPrimary: true };
    cv.dispatchEvent(new PointerEvent('pointerdown', o)); cv.dispatchEvent(new PointerEvent('pointerup', o)); step(2); ok(P.fixed && Math.hypot(P.aim[0] - tgt[0], P.aim[1] - tgt[1]) < 0.75, 'touch: a tap on the ground aims the ghost there (' + P.aim.map(v => v.toFixed(2)) + ')'); } }
// ---- the fall without a placed pad, then pads under it
const f1 = await fallOn('easy'); ok(f1.land && f1.land.layers === 1 && f1.land.jar === 8 && Math.round(f1.pump) >= 6, 'a fall onto the boulder own pad: 1 layer, ' + f1.land?.jar + ' pump carried into the next try (it starts at ' + f1.pump.toFixed(1) + ')');
ok((TH ? /เบาะนุ่ม/ : /Soft landing/).test(f1.say), 'the words: "' + f1.say + '"');
toMarker(B); P.enter(); step(3); let placed = null; const tried = [];
outer: for (const df of [0, 0.25, 0.5, 0.75, 1]) for (const du of [0, -0.5, 0.5]) { const x = f1.hip[0] + W.front.x * df + W.right.x * du, z = f1.hip[1] + W.front.z * df + W.right.z * du; P.aimAt(x, z); step(1); tried.push(P.code); if (P.code === 'ok') { placed = [x, z]; break outer; } }
ok(!!placed, 'a spot for a pad under the hang line (' + tried.join(' ') + ')');
if (TOUCH) $('[data-k=pad-place]').click(); else key('Enter'); step(3); ok(P.list.length === 1 && P.list[0].id === 'easy', 'placed by ' + (TOUCH ? 'a tap on Place' : 'Enter') + ': 1 pad at the boulder');
{ const p = P.list[0], top = W.floor(p.x, p.z); ok(top > g.groundHeight(p.x, p.z) + 0.1 && Math.abs(top - (p.y + P.PADS.h - 0.01)) < 0.02, 'the body lands on it: the floor there is the pad top (' + (top - g.groundHeight(p.x, p.z)).toFixed(2) + ' m over the ground)');
  const sv = JSON.parse(localStorage.getItem('peendiwa.v1')).pads; ok(sv?.easy?.length === 1 && Math.abs(sv.easy[0].x - p.x) < 1e-6, 'saved per boulder: ' + JSON.stringify(sv));
  ok(g.scene.getObjectByName('placed-pads').visible, 'the placed pads are drawn (one mesh)'); }
// count from the gear: 2 with the free pad; the next is refused once both are down; Big Foam gives 3
{ for (const f of [2.5, 3, 3.5]) { for (const u of [-1.5, 1.5]) { P.aimAt(...at(f, u)); step(1); if (P.code === 'ok') break; } if (P.code === 'ok') break; } $('[data-k=pad-place]').click(); step(2); ok(P.list.length === 2, 'a second pad by the Place button (2 of ' + P.max() + ')');
  for (const f of [2.5, 3, 3.5, 4]) { for (const u of [-1.5, 1.5, 0]) { P.aimAt(...at(f, u)); step(1); if (!['hit', 'slope', 'rock'].includes(P.code)) break; } if (!['hit', 'slope', 'rock'].includes(P.code)) break; }
  ok(P.code === 'none' && P.max() === 2, 'a third is refused with the free pad: "' + P.code + '" (' + (TH ? 'วางได้ 2' : 'max 2') + ')');
  g.gear.grant('foam'); g.gear.equip('foam'); step(3); ok(P.max() === 3, 'wearing Big Foam (N9) you have ' + P.max() + ' pads'); g.gear.equip('pd0'); step(2);
  const last = P.list[1]; P.aimAt(last.x, last.z); step(1); key('KeyX'); step(2); ok(P.list.length === 1 && JSON.parse(localStorage.getItem('peendiwa.v1')).pads.easy.length === 1, 'X picks the second pad up again (saved)');
  }
if (P.list.length === 0) { P.aimAt(...placed); step(1); P.place(); step(2); }
// budget at the boulder with a pad down and the scan on
toMarker(B); P.enter(); step(10); const bu = budget(); ok(bu.calls <= 100 && bu.tris <= 120000, 'budget at the boulder, pad down, ghost and scan on: ' + bu.calls + ' draw calls, ' + (bu.tris / 1000).toFixed(1) + 'k triangles (max 100, 120k)');
if (TOUCH) $('[data-k=pad-done]').click(); else key('Escape'); step(3); ok(!P.on && !shown($('#padhud .prow')), 'Done / Esc leaves pad mode');
// the fall onto the pads
const f2 = await fallOn('easy'); ok(f2.land && f2.land.layers === 2 && f2.land.pad && f2.land.jar < f1.land.jar && f2.pump < f1.pump, 'a fall onto the placed pad: ' + f2.land?.layers + ' layers, ' + f2.land?.jar + ' pump carried (was ' + f1.land?.jar + '), the next try starts at ' + f2.pump.toFixed(1) + ' (was ' + f1.pump.toFixed(1) + ')');
ok(f2.land.bump < f1.land.bump && f2.dip > 0 && f1.dip > f2.dip, 'a softer camera bump (' + f2.dip.toFixed(3) + ' m vs ' + f1.dip.toFixed(3) + ' m)'); ok(f2.sq > 0.5, 'the pad squashes as the body lands (' + f2.sq.toFixed(2) + ')');
ok((TH ? /เบาะนุ่ม ๆ/ : /on the pads/).test(f2.say), 'the words: "' + f2.say + '"');
// off every pad: a hard landing
{ const mid = g.spots.find(q => q.id === 'mid'); toMarker(mid); const Wm = g.climb.walls.mid; const keep = Wm.pad.hw; Wm.pad.hw = -1; const f3 = await fallOn('mid'); Wm.pad.hw = keep; ok(f3.land && f3.land.layers === 0 && f3.land.jar === 18 && (TH ? /ตกแข็ง/ : /Hard landing/).test(f3.say), 'with no pad under you: a hard landing, ' + f3.land?.jar + ' pump carried, "' + f3.say + '"'); }
// water: the coast
{ g.goto('azure'); step(30);
  S.stop(); S.start('tap'); step(30); ok(S.counts.water > 20, 'by the sea the scan shows water tiles (' + S.counts.water + ')'); S.stop(); }
// My Camp: Decorate wears the same look (and the legend shows)
{ g.goto('home'); step(20); await g.camp.ready(); g.teleport(-1, 204, Math.PI * 0.5); step(20); g.camp.placer.enter(); step(5); const gr = g.scene.getObjectByName('camp-grid');
  ok(gr && gr.visible && gr.material === gr.material && gr.material.uniforms?.uR && gr.material.type === 'ShaderMaterial' && gr.material.fragmentShader === S.mesh.material.fragmentShader, 'My Camp Decorate draws its grid with the scan look (same shader)');
  const cl = g.camp.placer.cells(); ok(cl.length === 49 && cl.some(c => c), 'Decorate: still 7 x 7 tiles under the ghost (' + cl.filter(c => c).length + ' green)'); ok(shown(H.legend), 'and the legend shows there too'); g.camp.placer.exit(); step(3); }
return res;`;
// after a reload: the pad is back at its boulder, drawn, the floor knows it
const AFTER = `
lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); step(20); const P = g.scan.pads;
ok(P.list.length === 1 && P.list[0].id === 'easy', 'after a reload the pad is back at its boulder (' + P.list.map(p => p.id + '@' + p.x + ',' + p.z).join(' ') + ')');
const p = P.list[0], W = g.climb.walls.easy; ok(p && W && W.floor(p.x, p.z) > g.groundHeight(p.x, p.z) + 0.1 && g.scene.getObjectByName('placed-pads').visible, 'it is drawn and the body lands on it');
localStorage.clear(); return res;`;
const SETUP = {   // each shot's state
  'scan-woods': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'easy'); toMarker(B); g.teleport(B.marker.x + 2, B.marker.z + 3, 0); g.cam.st.yaw = Math.atan2(B.pos[0] - B.marker.x - 2, B.pos[1] - B.marker.z - 3); g.cam.st.pitch = 0.35; step(20); g.scan.start('tap'); step(14); return 1;`,
  'scan-full': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'mid'); toMarker(B); g.cam.st.pitch = 0.5; step(20); g.scan.start('tap'); step(80); return 1;`,
  'pads-ghost': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'easy'); toMarker(B); g.cam.st.pitch = 0.4; step(10); const P = g.scan.pads; P.enter(); step(5); const W = P.wall; P.aimAt(W.base.x + W.front.x * 3 + W.right.x * 1.5, W.base.z + W.front.z * 3 + W.right.z * 1.5); step(60); return 1;`,
  'pads-red': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'easy'); toMarker(B); g.cam.st.pitch = 0.4; step(10); const P = g.scan.pads; P.enter(); step(5); const W = P.wall; let tr = null; for (const q of g.colliders.filter(q => q.h > 0.15 && q.r > 0.25 && q.r < 1.0 && Math.hypot(q.x - W.pad.x, q.z - W.pad.z) < 9 && !g.scan.rockAt(q.x, q.z, 99))) { P.aimAt(q.x, q.z); step(2); if (P.code !== 'far') { tr = q; break; } } P.aimAt(tr.x + 0.4, tr.z); step(60); return 1;`,
  'pads-placed': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'easy'); toMarker(B); const P = g.scan.pads; P.enter(); step(5); const W = P.wall; for (const [f, u] of [[0.5, -0.5], [2.5, 1.5]]) { P.aimAt(W.base.x + W.front.x * f + W.right.x * u, W.base.z + W.front.z * f + W.right.z * u); step(1); P.place(); } P.exit(); g.teleport(B.marker.x + W.right.x * 3, B.marker.z + W.right.z * 3, 0); g.cam.st.yaw = Math.atan2(W.base.x - B.marker.x - W.right.x * 3, W.base.z - B.marker.z - W.right.z * 3); g.cam.st.pitch = 0.3; step(200); return 1;`,
  'fall-pads': `localStorage.clear(); lang.setLang(LANG); g.goto('woods'); step(30); g.flushExtras(true); step(10); await g.loadScan(); const B = g.spots.find(q => q.id === 'easy'); toMarker(B); const P = g.scan.pads; P.enter(); step(5); const W = P.wall; P.aimAt(W.base.x + W.front.x * 0.5 - W.right.x * 0.5, W.base.z + W.front.z * 0.5 - W.right.z * 0.5); step(1); P.place(); P.exit(); step(5);
    g.modes.enterClimb('easy'); for (let i = 0; i < 400 && g.climb.phase !== 'climb'; i++) step(1); for (const k of ['L', 'R']) { g.climb.hands[k].state = 'dangle'; g.climb.hands[k].hold = null; } for (let f = 0; f < 400 && !(g.climb.S.land?.t > 0.1); f++) step(1); return 1;`,
  'camp-decorate': `localStorage.clear(); lang.setLang(LANG); g.goto('home'); step(20); await g.camp.ready(); await g.loadScan(); g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; g.cam.st.pitch = 0.45; step(30); g.camp.placer.enter(); g.camp.placer.select('chair'); g.camp.placer.aimAt(3, 206); for (let i = 0; i < 20; i++) step(2); return 1;`,
};
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n17'); fs.mkdirSync(shotsDir, { recursive: true });
const g7 = (size, out, body, extra = {}, lg = 'en') => {
  const tmp = path.join(os.tmpdir(), `n17-body-${process.pid}.js`); fs.writeFileSync(tmp, `const N17LANG = '${lg}';\n` + HELPERS + body);
  const r = run(['scripts/g7Shot.mjs', size, out, tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '400', ...extra } }); fs.rmSync(tmp, { force: true }); return r;
};
try {
  for (const [size, lg] of [['1180x820', 'en'], ['1180x820', 'th'], ['390x844', 'en']]) {
    const tag = `${size} ${lg.toUpperCase()}`, after = path.join(os.tmpdir(), `n17-after-${process.pid}.js`); fs.writeFileSync(after, `const N17LANG = '${lg}';\n` + HELPERS + AFTER);
    const b = g7(size, '-', MAIN + '\n', { THEN: after }, lg), lines = b.stdout.trim().split('\n'); let R = null, R2 = null;
    try { R = JSON.parse(lines[0]); } catch { /* reported below */ } try { R2 = JSON.parse(lines.find(l => l.startsWith('after reload'))?.slice(13)); } catch { /* reported below */ }
    fs.rmSync(after, { force: true });
    ok(!!R, `${tag} browser run${R ? '' : ': ' + b.stdout.slice(0, 1200) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${tag} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
    for (const [label, RR] of [['', R], ['reload: ', R2]]) if (RR) { const bad = RR.filter(r => !r[0]), pass = RR.length - bad.length; for (const r of RR) if (!r[0] || process.env.VERBOSE) console.log(`  ${r[0] ? 'ok  ' : 'FAIL'} ${tag} ${label}${r[1]}`); ok(bad.length === 0, `${tag} ${label}${pass} of ${RR.length} checks`); }
    if (!R2) ok(false, `${tag} the check after the reload did not run`);
    if (!process.argv.includes('--no-shots')) for (const [k, body] of Object.entries(SETUP)) {
      if (lg === 'th' && !['scan-woods', 'pads-ghost'].includes(k)) continue; if (size === '390x844' && !['scan-full', 'pads-ghost', 'pads-placed', 'camp-decorate'].includes(k)) continue;
      const f = path.join(shotsDir, `${k}-${size}${lg === 'th' ? '-th' : ''}.png`), r = g7(size, f, body + '\nreturn 1;', {}, lg); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`);
    }
  }
  if (process.argv.includes('--all')) for (const [f, args] of [['n6Checks.mjs', ['--no-shots']], ['n9Checks.mjs', []], ['n1Checks.mjs', ['--no-shots']]]) {
    const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim().slice(0, 300)}`);
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0);
