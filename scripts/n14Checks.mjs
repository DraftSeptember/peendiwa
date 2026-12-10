// N14 checks (photo mode: Auto, Pro, the album): node scripts/n14Checks.mjs [--no-shots] [--all]      --all also runs n8, gi1, gi2, gi3b1, gi4, n1, n3, n4 and n6 (each must say ALL OK)
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5246 (and stopped again).
// 1 a real build: JS at start <= 320 KB gzip, photo mode is its own lazy chunk (not loaded until the first P)
// 2 in headless Edge at 1180x820 and 1920x1080: P and the camera pebble open photo mode in walk, climb, belay, the boat and the rappel, in Auto and in Pro, and Esc gives the game back in the
//   same mode; the game pauses (the hero holds still with W held) while life keeps moving (two frames a second apart differ); Auto: the wheel and a pinch zoom, a tap shoots, the three
//   filters change the picture, Selfie turns the camera to the hero's face, the poses move the arms; Pro: a drag orbits, focal length, exposure and blur each change the picture (pixel
//   diff), the grid shows, Hide HUD hides the controls and Esc brings them back; a shot is saved (PNG + thumbnail) and is on the journal's Photos page after a reload, with its place
//   and date, and Download PNG gives a PNG; every control can be hit; EN and TH; 0 page errors. Shots: docs/cards/shots-n14/.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });

// 1 the bundle (as n8Checks: the start set is index.html's scripts and what they import statically)
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n14-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  const ph = js.filter(f => /^(index|hud|photo|store)-/.test(f) && !startJs.has(f) && /photohud|peendiwa-photos/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  ok(r.status === 0 && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(ph.length >= 1 && !js.filter(f => startJs.has(f)).some(f => /photohud/.test(fs.readFileSync(path.join(dir, f), 'utf8'))), `photo mode is a lazy chunk: ${ph.join(', ')} (${ph.reduce((a, f) => a + gz(f), 0).toFixed(1)} KB gzip), not in the start files`);
  fs.rmSync(out, { recursive: true, force: true });
}
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5246; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
  await sleep(500);
}

// 2 the browser. `g` = __game. Returns [[ok, text], ...]
const HELPERS = `
const w = ms => new Promise(r => setTimeout(r, ms)), res = [], ok = (c, m) => res.push([!!c, m]), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], step = n => g.step(n, 1 / 60);
const shown = b => { for (let e = b; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return false; } const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const hit = b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!top && (b === top || b.contains(top)); };
const key = (c, type = 'keydown') => document.body.dispatchEvent(new KeyboardEvent(type, { code: c, bubbles: true }));
const K = k => $('#photohud [data-k=' + k + ']'), click = k => { const b = K(k); b?.click(); return b; };
const store = await import('/src/photo/store.js'), lang = await import('/src/data/lang.js');
const cv = document.createElement('canvas'); cv.width = 192; cv.height = 128; const cx = cv.getContext('2d', { willReadFrequently: true });
const pix = () => { g.draw(); cx.drawImage(g.renderer.domElement, 0, 0, 192, 128); return cx.getImageData(0, 0, 192, 128).data; };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
const ptr = (type, id, x, y) => g.renderer.domElement.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }));
const P = () => g.photo;
`;
const MAIN = `
localStorage.clear(); await store.clearShots(); lang.setLang('en'); g.goto('camp'); g.step(30); await w(100);
ok(!g.photo, 'photo mode is not loaded before the first P');
// ---- the camera pebble and P open it; the HUD of the game is hidden; Esc closes it
{ const pb = g.camPeb; ok(pb && shown(pb) && hit(pb) && /Photo mode/.test(pb.getAttribute('aria-label')), 'the camera pebble is in the top-right corner and can be hit: "' + pb?.getAttribute('aria-label') + '"');
  pb.click(); for (let i = 0; i < 40 && !P()?.on; i++) await w(50); step(3); ok(P()?.on && shown($('#photohud')), 'the camera pebble opens photo mode');
  ok(!shown($('#placecard')) && !shown(pb), 'the game HUD is hidden while the camera is up'); key('Escape'); await w(50); step(2); ok(!P().on && shown(pb) && !g.modes.uiOpen, 'Esc closes it, the HUD is back'); }
// ---- every mode: P opens Auto and Pro, a shot is taken, Esc gives the game back in the same mode
const inMode = async (name, want) => {
  const m0 = g.modes.mode, x0 = g.state.x, z0 = g.state.z;
  key('KeyP'); await w(80); step(2); const on = P().on; ok(on && P().S.mode === 'auto' || on && P().S.mode === 'pro', name + ': P opens photo mode (' + P().S.mode + ', game ' + g.modes.mode + ')');
  for (const m of ['auto', 'pro']) { click('ph-' + m); step(6); await w(30); ok(P().S.mode === m && shown(K('ph-shoot')), name + ': ' + m + ' is open'); const s = await P().shoot(); ok(!!s && s.bytes > 1000, name + ' ' + m + ': a shot is saved (' + (s ? s.w + 'x' + s.h + ', ' + Math.round(s.bytes / 1024) + ' KB PNG' : 'none') + ')'); }
  click('ph-auto'); step(2); key('Escape'); await w(50); step(4);
  ok(!P().on && g.modes.mode === m0 && (!want || want()), name + ': Esc gives the game back in the same mode (' + g.modes.mode + ')');
};
await inMode('walk');
// the game is paused: W held does not move the hero; life keeps moving (two pictures a second apart are not the same)
{ g.teleport(-6, 172, 0); step(20); key('KeyP'); await w(80); step(2); const x = g.state.x, z = g.state.z; key('KeyW'); g.input.keys.add('KeyW'); const a = pix(); step(60); const b = pix(); g.input.keys.delete('KeyW'); key('KeyW', 'keyup');
  ok(Math.hypot(g.state.x - x, g.state.z - z) < 1e-6, 'paused: the hero holds still with W held'); ok(diff(a, b) > 0.15, 'life keeps moving: a second later the picture differs by ' + diff(a, b).toFixed(2) + ' levels');
  // ---- Auto: zoom (wheel, pinch), tap to shoot, filters, selfie, poses
  const f0 = P().S.focal; dispatchEvent(new WheelEvent('wheel', { deltaY: -200 })); step(2); const f1 = P().S.focal; ok(f1 > f0 * 1.2 && $('.phzoom').textContent !== '1.0x', 'Auto: the wheel zooms in (' + f0.toFixed(0) + ' -> ' + f1.toFixed(0) + ' mm, ' + $('.phzoom').textContent + ')');
  const X = innerWidth / 2, Y = innerHeight / 2; ptr('pointerdown', 1, X - 40, Y); ptr('pointerdown', 2, X + 40, Y); ptr('pointermove', 1, X - 90, Y); ptr('pointermove', 2, X + 90, Y); ptr('pointerup', 1, X - 90, Y); ptr('pointerup', 2, X + 90, Y); step(2);
  ok(P().S.focal > f1 * 1.5, 'Auto: a pinch zooms in (' + f1.toFixed(0) + ' -> ' + P().S.focal.toFixed(0) + ' mm)'); P().setFocal(16); step(2);
  const n0 = P().S.shots; ptr('pointerdown', 1, X, Y); ptr('pointerup', 1, X, Y); for (let i = 0; i < 40 && P().S.shots === n0; i++) await w(50); ok(P().S.shots === n0 + 1, 'Auto: a tap on the picture shoots');
  const p0 = pix(), d = []; for (const i of [1, 2, 3]) { click('ph-f' + i); step(3); d.push(diff(p0, pix())); } click('ph-f0'); step(3);
  ok(d.every(v => v > 2), 'Auto: Warm, Cool and Film each change the picture (' + d.map(v => v.toFixed(1)).join(', ') + ' levels)');
  click('ph-selfie'); step(10); const cam = g.camera, hd = g.hero.pose.head, fw = cam.position.clone(); cam.getWorldDirection(fw);
  const to = [hd.x - cam.position.x, hd.y - cam.position.y, hd.z - cam.position.z], L = Math.hypot(...to), dot = (fw.x * to[0] + fw.y * to[1] + fw.z * to[2]) / L, face = Math.sin(g.state.yaw) * (cam.position.x - hd.x) + Math.cos(g.state.yaw) * (cam.position.z - hd.z);
  ok(P().S.selfie && dot > 0.97 && L < 2.2 && face > 0.8, 'Selfie: the camera is in front of the hero, ' + L.toFixed(2) + ' m from the face, looking at it');
  const hy = () => g.hero.pose.rHand.y; let shownPoses = $$('#photohud [data-k^=ph-pose]').filter(shown).length; ok(shownPoses === 4, 'Selfie: four poses (stand, wave, thumbs up, chalk clap)');
  const rig = () => { const m = g.rig.mesh, a = new Float32Array(m.instanceMatrix.array); return a; }, r0 = rig(), q0 = pix();
  const out = {}; for (const [i, nm] of [[1, 'wave'], [2, 'thumbs up'], [3, 'chalk clap']]) { click('ph-pose' + i); step(12); const r1 = rig(); let dm = 0; for (let j = 0; j < r1.length; j++) dm = Math.max(dm, Math.abs(r1[j] - r0[j])); out[nm] = [dm, diff(q0, pix())]; }
  ok(Object.values(out).every(([m, p]) => m > 0.05 && p > 0.3), 'the poses move the arms: ' + Object.entries(out).map(([k, [m, p]]) => k + ' ' + m.toFixed(2) + ' m / ' + p.toFixed(1)).join(', '));
  click('ph-pose0'); click('ph-selfie'); step(6); ok(!P().S.selfie, 'Back camera');
  // ---- Pro: orbit, focal, exposure, blur, grid, hide HUD
  click('ph-pro'); step(10); const c0 = g.camera.position.clone(); ptr('pointerdown', 1, X, Y); for (let i = 1; i <= 10; i++) { ptr('pointermove', 1, X + i * 18, Y - i * 4); step(1); } ptr('pointerup', 1, X + 180, Y - 40); step(20);
  ok(g.camera.position.distanceTo(c0) > 0.8, 'Pro: a drag orbits round the hero (' + g.camera.position.distanceTo(c0).toFixed(2) + ' m)');
  const sl = (k, v) => { const i = K('ph-' + k); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); step(4); };
  const b0 = pix(); sl('focal', Math.log(50)); const df = diff(b0, pix()); ok(Math.abs(P().S.focal - 50) < 0.5 && df > 3, 'Pro: focal length 50 mm changes the picture by ' + df.toFixed(1) + ' (the view: ' + g.camera.fov.toFixed(0) + ' deg)');
  const b1 = pix(); sl('ev', 1.5); const de = diff(b1, pix()); ok(P().S.ev === 1.5 && de > 8, 'Pro: exposure +1.5 EV changes it by ' + de.toFixed(1)); sl('ev', -1.5); ok(diff(b1, pix()) > 8, 'Pro: exposure -1.5 EV too'); sl('ev', 0);
  sl('focus', Math.log(2)); const b2 = pix(); sl('dof', 1); const dd = diff(b2, pix()); ok(P().S.dof === 1 && dd > 1.5, 'Pro: blur (focus 2 m) changes it by ' + dd.toFixed(1)); sl('focus', Math.log(40)); ok(diff(b2, pix()) > 1.5, 'Pro: focus 40 m changes it again'); sl('dof', 0);
  ok(shown($('.phgrid')), 'Pro: the thirds grid is on'); click('ph-grid'); step(2); ok(!shown($('.phgrid')), 'Pro: Grid turns it off'); click('ph-grid');
  click('ph-hide'); step(2); ok(!shown(K('ph-shoot')) && shown(K('ph-show')), 'Pro: Hide HUD leaves only the show button'); key('Escape'); await w(30); step(2); ok(P().on && shown(K('ph-shoot')), 'Esc brings the controls back (and does not close)');
  // every control can be hit, in Pro and in Auto (with Selfie)
  for (const m of ['pro', 'auto']) { click('ph-' + m); if (m === 'auto') click('ph-selfie'); step(4); await w(80); const bs = $$('#photohud button, #photohud input').filter(shown); const bad = bs.filter(b => !hit(b)).map(b => b.dataset.k); ok(bs.length >= (m === 'pro' ? 10 : 12) && !bad.length, m + ': all ' + bs.length + ' controls can be hit' + (bad.length ? ' except ' + bad : '')); if (m === 'auto') click('ph-selfie'); }
  // TH
  lang.setLang('th'); step(4); await w(60); const th = $('#photohud').textContent; ok(/อัตโนมัติ/.test(th) && /โปร/.test(th) && /ฟิล์ม/.test(th), 'TH: the controls are Thai (' + $$('#photohud button').filter(shown).map(b => b.textContent.trim()).filter(Boolean).slice(0, 6).join(' · ') + ')');
  click('ph-pro'); step(3); ok(/ทางยาวโฟกัส/.test($('.phpro').textContent) && /ค่าแสง/.test($('.phpro').textContent), 'TH: the Pro panel is Thai'); lang.setLang('en'); click('ph-auto'); step(3);
  key('Escape'); await w(50); step(3); ok(!P().on && g.modes.mode === 'walk' && Math.abs(g.state.x - x) < 1e-6, 'closed: walking again, the hero where it was'); }
// ---- the other modes
g.goto('woods'); step(10); g.flushExtras(true); { const b = g.spots.find(q => q.id === 'easy'); g.teleport(b.marker.x + 0.8, b.marker.z + 0.5, 0); step(20); g.modes.enterClimb('easy'); step(80); }
await inMode('climb', () => g.modes.mode === 'climb');
for (let i = 0; i < 6 && g.modes.mode !== 'walk'; i++) { $$('button').find(q => /back/.test(q.id) && shown(q))?.click(); step(70); await w(60); }
g.goto('crags'); step(20); g.flushExtras(true); { const L = g.leads[0]; g.teleport(L.marker.x + 0.8, L.marker.z + 0.5, 0); step(20); g.belay.start(L.id); step(120); ok(g.modes.mode === 'belay' || g.belay.on, 'belaying Nok'); }
await inMode('belay'); g.belay.stop?.(); step(80);
g.goto('azure'); step(30); g.flushExtras(true); step(10); g.dws.board(); step(200); ok(g.dws.on, 'in the boat');
await inMode('boat', () => g.dws.on);
g.goto('crags'); step(20); { const W = g.azWall; g.rappel.start({ wall: W, top: W.topY, bottom: W.ledgeY + 0.95, onEnd: () => {} }); step(60); } ok(g.modes.mode === 'rappel', 'on the rappel');
{ const pb = g.camPeb; ok(shown(pb) && hit(pb), 'rappel: the camera pebble can be hit'); }
await inMode('rappel', () => g.modes.mode === 'rappel');
const n = (await store.listShots()).length; ok(n >= 11, n + ' shots in the album'); window.__n14n = n; localStorage.setItem('n14n', n);
return res;`;
const AFTER = `
localStorage.removeItem('peendiwa.v1'); await w(100); g.goto('camp'); step(10); g.journal.show('@photos'); for (let i = 0; i < 40 && !$('.phg figure'); i++) await w(100); await w(400);
const want = +localStorage.getItem('n14n'), figs = $$('.phg figure'), imgs = figs.map(f => f.querySelector('img'));
ok(figs.length === want && figs.length > 0, 'after a reload the Photos page shows all ' + figs.length + ' shots (' + want + ' taken)');
ok(imgs.every(i => i.complete && i.naturalWidth === 320), 'each has its thumbnail (320 px)'); ok(figs.every(f => /\\S/.test(f.querySelector('figcaption').textContent)) && /Azure|Basecamp|Mossy|Canopy/.test(figs.map(f => f.textContent).join(' ')), 'each says where and when: ' + figs.slice(0, 3).map(f => f.querySelector('figcaption').textContent).join(' | '));
ok($('[data-k=tab-5]')?.getAttribute('aria-current') === 'true' && /Photos/.test($('[data-k=tab-5]').textContent), 'the journal has a Photos tab');
const b = $('[data-k=dl-0]'); ok(b && hit(b), 'Download PNG can be hit'); const list = await store.listShots(), png = await store.pngOf(list[0].id);
let dl = null; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { dl = this.download; }; b.click(); await w(400); HTMLAnchorElement.prototype.click = orig;
ok(png && png.type === 'image/png' && png.size > 10000 && /^peendiwa-.+\\.png$/.test(dl || ''), 'Download PNG saves ' + dl + ' (' + Math.round((png?.size || 0) / 1024) + ' KB, ' + png?.type + ')');
lang.setLang('th'); await w(300); ok(/รูปภาพ/.test($('[data-k=tab-5]').textContent) && /ดาวน์โหลด PNG/.test($('[data-k=dl-0]').textContent), 'TH: the Photos page is Thai'); lang.setLang('en'); g.journal.hide();
await store.clearShots(); return res;`;
const SHOTS = {
  'auto-walk': `localStorage.clear(); g.goto('camp'); step(20); g.teleport(-2, 170, 2.6); step(30); await g.openPhoto('auto'); step(10); return 1;`,
  'auto-film': `localStorage.clear(); g.goto('woods'); step(30); g.flushExtras(true); await g.openPhoto('auto'); P().setFilter(3); P().setFocal(24); step(10); return 1;`,
  'selfie-wave': `localStorage.clear(); g.goto('camp'); step(20); g.teleport(-2, 170, 2.6); step(30); await g.openPhoto('auto'); P().setSelfie(true); P().setPose(1); step(40); return 1;`,
  'selfie-clap': `localStorage.clear(); g.goto('woods'); step(20); g.flushExtras(true); step(20); await g.openPhoto('auto'); P().setSelfie(true); P().setPose(3); P().setFilter(1); step(40); return 1;`,
  'pro-dof': `localStorage.clear(); g.goto('camp'); step(20); g.teleport(-2, 170, 2.6); step(30); await g.openPhoto('pro'); step(4); P().setFocal(50); P().set('focus', 3.5); P().set('dof', 0.85); step(20); return 1;`,
  'pro-climb': `localStorage.clear(); g.goto('woods'); step(10); g.flushExtras(true); const b = g.spots.find(q => q.id === 'easy'); g.teleport(b.marker.x + 0.8, b.marker.z + 0.5, 0); step(20); g.modes.enterClimb('easy'); step(160); await g.openPhoto('pro'); step(4); P().setFocal(28); step(20); return 1;`,
  'boat': `localStorage.clear(); g.goto('azure'); step(30); g.flushExtras(true); g.dws.board(); step(400); await g.openPhoto('auto'); P().setFilter(2); step(10); return 1;`,
  'th-pro': `localStorage.clear(); lang.setLang('th'); g.goto('camp'); step(20); await g.openPhoto('pro'); step(10); return 1;`,
  'gallery': `localStorage.clear(); g.goto('camp'); step(20); await g.openPhoto('auto'); for (const [f, y] of [[0, 0], [1, 1], [3, 2], [2, 3]]) { P().setFilter(f); P().S.yaw += 0.9; step(4); await P().shoot(); } key('Escape'); await w(60); step(3); g.journal.show('@photos'); await w(900); return 1;`,
  'gallery-th': `localStorage.clear(); lang.setLang('th'); g.goto('camp'); step(20); await g.openPhoto('auto'); for (const f of [0, 3]) { P().setFilter(f); P().S.yaw += 1.4; step(4); await P().shoot(); } key('Escape'); await w(60); step(3); g.journal.show('@photos'); await w(900); return 1;`,
};
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n14'); fs.mkdirSync(shotsDir, { recursive: true });
const g7 = (size, out, body, extra = {}) => {
  const tmp = path.join(os.tmpdir(), `n14-body-${process.pid}.js`); fs.writeFileSync(tmp, HELPERS + body);
  const r = run(['scripts/g7Shot.mjs', size, out, tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '400', ...extra } }); fs.rmSync(tmp, { force: true }); return r;
};
try {
  for (const size of ['1180x820', '1920x1080']) {
    const after = path.join(os.tmpdir(), `n14-after-${process.pid}.js`); fs.writeFileSync(after, HELPERS + AFTER);
    const b = g7(size, '-', MAIN, { THEN: after }), lines = b.stdout.trim().split('\n'); let R = null, R2 = null;
    try { R = JSON.parse(lines[0]); } catch { /* reported below */ } try { R2 = JSON.parse(lines.find(l => l.startsWith('after reload'))?.slice(13)); } catch { /* reported below */ }
    fs.rmSync(after, { force: true });
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 1500) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
    for (const [label, RR] of [['', R], ['reload: ', R2]]) if (RR) { const bad = RR.filter(r => !r[0]), pass = RR.length - bad.length; for (const r of RR) if (!r[0] || process.env.VERBOSE) console.log(`  ${r[0] ? 'ok  ' : 'FAIL'} ${size} ${label}${r[1]}`); ok(bad.length === 0, `${size} ${label}${pass} of ${RR.length} checks`); }
    if (!R2) ok(false, `${size} the check after the reload did not run`);
    if (!process.argv.includes('--no-shots')) for (const [k, body] of Object.entries(SHOTS)) { const f = path.join(shotsDir, `${k}-${size}.png`), r = g7(size, f, body); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`); }
  }
  if (!process.argv.includes('--no-shots')) for (const k of ['auto-walk', 'pro-dof', 'gallery']) { const f = path.join(shotsDir, `${k}-390x844.png`), r = g7('390x844', f, SHOTS[k]); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`); }
  if (process.argv.includes('--all')) for (const [f, args] of [['n8Checks.mjs', ['--shots', 'none']], ['gi1Check.mjs', []], ['gi2Check.mjs', []], ['gi3b1Checks.mjs', []], ['gi4Checks.mjs', ['--no-shots']], ['n1Checks.mjs', ['--no-shots']], ['n3Checks.mjs', []], ['n4Checks.mjs', ['--no-shots', '--no-gi4']], ['n6Checks.mjs', ['--no-shots']]]) {
    const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').filter(l => /^FAIL|ALL OK|FAILED/.test(l)).slice(-4).join(' | ') || r.stderr).trim().slice(0, 400)}`);
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
