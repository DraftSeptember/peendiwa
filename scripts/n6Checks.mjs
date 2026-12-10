// N6 checks: My Camp (our own zone), the tent (rest), the campfire (build, wood, sit, roast, the Cozy buff) and Decorate (the surface grid, the ghost, saved decorations).
//   node scripts/n6Checks.mjs [--no-shots] [--all]       --all also runs gi1, gi2, gi3b1, gi4, n1, n3 and n4 (each must say ALL OK)
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5236 (and stopped again).
// 1 data: My Camp is zone `home` (EN "My Camp", TH "แคมป์ของฉัน") with a trail link to Basecamp; its place has slope < 15 degrees; the preview svg has it
// 2 JS at start <= 320 KB gzip (the fire, the placer, the buttons and the words are a lazy chunk)
// 3 in headless Edge at 1180x820 and 1920x1080: walk from the camp spawn to My Camp · rest resets the day's wear and saves · build fire, add wood (bigger and brighter), sit (low camera),
//   roast to raw / burnt / golden (the Cozy buff shows and is saved) · Decorate: red ghost on a collider, green on flat ground, 3 things placed, saved, there again after a reload ·
//   EN and TH · every button can be hit · budget at My Camp with the fire lit <= 100 draw calls and <= 120k triangles · 0 page errors. Shots go to docs/cards/shots-n6/.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
import { readHeight, inPolygon } from '../src/world/island.js';
const ROOT = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');
const root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const D = JSON.parse(read('src/data/island.json'));

// 1 data
{
  const z = D.zones.find(q => q.id === 'home'), l = D.links.find(q => q.id === 'camp-home');
  ok(z && z.name.en === 'My Camp' && z.name.th === 'แคมป์ของฉัน' && l && l.a.zone === 'camp' && l.b.zone === 'home' && D.trails.some(t => t.id === 'camp-home'), 'island.json: zone home "My Camp" / "แคมป์ของฉัน" and the trail camp-home');
  const prev = read('docs/world/island_preview.svg'); ok(/data-zone="home"/.test(prev), 'island_preview.svg draws My Camp');
  const buf = fs.readFileSync(new URL('public/island/height.bin', ROOT)), H = readHeight(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const h = (x, q) => { const fx = (x - H.x0) / H.cell, fz = (q - H.z0) / H.cell, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, g = (a, b) => H.h[b * H.nx + a]; return (g(ix, iz) * (1 - tx) + g(ix + 1, iz) * tx) * (1 - tz) + (g(ix, iz + 1) * (1 - tx) + g(ix + 1, iz + 1) * tx) * tz; };
  const r = [z.center[0] - z.size[0] / 2, z.center[1] - z.size[1] / 2, z.center[0] + z.size[0] / 2, z.center[1] + z.size[1] / 2]; let mx = 0, lo = 1e9, inside = true;
  for (let x = r[0] + 1; x < r[2]; x += 1) for (let q = r[1] + 1; q < r[3]; q += 1) { const e = 1, s = Math.atan(Math.hypot(h(x + e, q) - h(x - e, q), h(x, q + e) - h(x, q - e)) / (2 * e)) * 180 / Math.PI; mx = Math.max(mx, s); lo = Math.min(lo, h(x, q)); if (!inPolygon([x, q], D.outline)) inside = false; }
  const fl = []; for (let x = r[0]; x < r[2]; x += 2) for (let q = r[1] + 2; q < r[3] - 2; q += 2) fl.push(Math.atan(Math.hypot(h(x + 1, q) - h(x - 1, q), h(x, q + 1) - h(x, q - 1)) / 2) * 180 / Math.PI);
  const flat = fl.filter(s => s < 15).length / fl.length;
  ok(inside && lo > 0.8 && flat >= 0.9, `My Camp lies on the island (all ${z.size[0]}x${z.size[1]} m inside the outline, lowest ground ${lo.toFixed(1)} m), ${(flat * 100).toFixed(0)}% of its ground is under 15 degrees (steepest ${mx.toFixed(0)} degrees at the rim)`);
}

// 2 the bundle
let server = null, url = process.env.G7URL;
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n6-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = l => l.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazy = js.filter(f => !startJs.has(f)), lz = gzk(lazy);
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazy.length} file(s), lazy ${lz.toFixed(2)} KB in ${lazy.length} (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}
if (!url) {
  const port = 5236; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
  await sleep(500);
}

// 3 the browser. `g` = __game. Returns [[ok, text], ...]
const HELPERS = `
const w = ms => new Promise(r => setTimeout(r, ms)), res = [], ok = (c, m) => res.push([!!c, m]), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const shown = b => { for (let e = b; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const hit = b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!top && (b === top || b.contains(top)); };
const pill = k => $('[data-k=' + k + ']'), vis = () => $$('#camphud button, #decohud button').filter(shown);
const sv = await import('/src/core/save.js'), cond = await import('/src/world/conditions.js'), lang = await import('/src/data/lang.js'), isl = (await import('/src/data/island.json')).default;
const dbg = () => g.camp.fire.debug(), hero = g.hero.s, C = g.camp;
const press = async (k, ms = 150) => { await w(60); const b = pill(k); const v = !!b && shown(b); ok(v && hit(b), k + ' is visible and can be hit'); if (v) { b.click(); g.step(8); await w(ms); } return v; };
const steer = async (tx, tz, tol = 1.0, maxS = 50) => { for (let i = 0; i < maxS * 20; i++) { const dx = tx - hero.x, dz = tz - hero.z; if (Math.hypot(dx, dz) < tol) break; g.cam.st.yaw = Math.atan2(dx, dz); g.input.keys.add('KeyW'); g.step(3, 1 / 60); } g.input.keys.delete('KeyW'); g.step(6); return Math.hypot(tx - hero.x, tz - hero.z); };
const fx = C.L.fire[0], fz = C.L.fire[1], T = isl.zones.find(z => z.id === 'home');
const budget = () => { let tris = 0, calls = 0; const y0 = g.cam.st.yaw; for (let k = 0; k < 4; k++) { g.cam.st.yaw = y0 + k * Math.PI / 2; g.step(6); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); tris = Math.max(tris, g.renderer.info.render.triangles); calls = Math.max(calls, g.renderer.info.render.calls); } g.cam.st.yaw = y0; return { tris, calls }; };
const part = n => g.scene.getObjectByName(n);
`;
const MAIN = `
localStorage.clear(); lang.setLang('en'); g.goto('camp'); g.step(30); await C.ready(); g.step(10); await w(100);
// ---- walk from the camp spawn to My Camp (waypoints round the Basecamp tents and logs; the trail starts at the south edge of Basecamp)
{ const sp = isl.zones.find(z => z.id === 'camp').spawn.pos; ok(Math.hypot(hero.x - sp[0], hero.z - sp[1]) < 3 && g.here === 'camp', 'start at the Basecamp spawn (' + sp + ')');
  let d = 0; for (const [x, z, tol] of [[14, 180, 1.2], [10, 189.5, 1.2], [-3, 189, 1.2], [-4, 198, 1.2]]) d = await steer(x, z, tol);
  ok(g.here === 'home' && g.live.has(g.zones.get('home')) && hero.z > T.center[1] - T.size[1] / 2, 'walked from the camp spawn into My Camp (zone ' + g.here + ', at ' + hero.x.toFixed(1) + ',' + hero.z.toFixed(1) + ')'); }
{ ok(!!C.fire && !!C.placer && !!C.hud, 'the lazy chunk is loaded (fire, placer, buttons)'); ok(!!part('my-camp'), 'the tent, sign and logs are there');
  const sg = $$('.bub').find(b => /My Camp|แคมป์ของฉัน/.test(b.textContent)); ok(!!sg && shown(sg), 'the sign says "My Camp"'); }

// ---- the tent: rest
{ sv.setProgress({ ...sv.getProgress(), day: { date: sv.today(), pops: 6, grips: 9, sessions: 3 } }); sv.setBelayTired(true);
  const s0 = cond.clock.slot + cond.clock.day * 3; await steer(C.L.door[0] + 0.9, C.L.door[1], 0.7);
  ok(C.near.door && C.canRest(), 'at the tent door: Rest is offered'); const pr = pill('camp-rest'); ok(pr && /Rest|พัก/.test(pr.textContent) && pr.querySelector('small'), 'the Rest pill says what time it gets to: ' + (pr?.textContent || '').trim());
  await press('camp-rest', 100); let mid = 0; for (let i = 0; i < 40; i++) { g.step(3, 1 / 60); mid = Math.max(mid, +document.getElementById('gatefade').style.opacity); } await w(100);
  for (let i = 0; i < 80; i++) g.step(3, 1 / 60);
  const s1 = cond.clock.slot + cond.clock.day * 3, p = sv.getProgress(), raw = JSON.parse(localStorage.getItem('peendiwa.v1'));
  ok(mid > 0.9 && +document.getElementById('gatefade').style.opacity === 0 && !g.modes.uiOpen, 'the screen faded out and back (peak ' + mid.toFixed(2) + '), walking is back');
  ok(s1 === s0 + 1, 'time moved on one slot (' + s0 + ' -> ' + s1 + ')'); ok(p.day.pops === 0 && p.day.grips === 0 && p.day.sessions === 0 && !sv.isBelayTired(), 'pump and stamina are reset: pumped-out pops, grips and sessions 0, Nok rested');
  ok(raw.camp?.rests === 1 && raw.cond?.day === cond.clock.day && raw.cond?.slot === cond.clock.slot, 'the game saved: camp.rests ' + raw.camp?.rests + ', cond ' + JSON.stringify(raw.cond) + ' (the clock is ' + cond.clock.day + '/' + cond.clock.slot + ')'); }

// ---- the fire: build
{ await steer(fx - 3.0, fz + 0.5, 0.6); ok(C.near.fire && dbg().state === 'none', 'at the fire pit, no fire yet'); const b0 = pill('camp-build'); ok(b0 && /Build fire|ก่อไฟ/.test(b0.textContent), 'the pill says "Build fire"');
  await press('camp-build', 100); g.step(30); const pit = part('fire-pit'); ok(pit.visible && ['unlit', 'lit'].includes(dbg().state), 'the ring of stones and logs is there (state ' + dbg().state + ')');
  for (let i = 0; i < 30; i++) g.step(4, 1 / 60); await w(100); ok(dbg().state === 'lit' && part('fire-flames').visible && part('fire-glow').visible && part('fire-halo').visible, 'then the lighting flick: the fire is lit (flames, glow decal, halo)');
  ok(part('fire-embers').type === 'Points' && part('fire-smoke').type === 'Points', 'embers and smoke are one particle mesh each');
  for (let i = 0; i < 80; i++) g.step(3, 1 / 60); const lv0 = dbg().lv, fuel0 = dbg().fuel, op0 = part('fire-halo').material.opacity, sz0 = part('fire-halo').scale.x;
  // add wood: bigger and brighter for a while
  await steer(fx - 2.6, fz + 0.5, 0.6); await press('camp-wood', 100); for (let i = 0; i < 25; i++) g.step(3, 1 / 60); const d1 = dbg(), op1 = part('fire-halo').material.opacity, sz1 = part('fire-halo').scale.x;
  ok(d1.fuel > fuel0 + 30 && d1.lv > lv0 * 1.2 && op1 > op0 && sz1 > sz0, 'add wood: the fire is bigger and brighter (level ' + lv0 + ' -> ' + d1.lv + ', halo opacity ' + op0.toFixed(2) + ' -> ' + op1.toFixed(2) + ', fuel ' + fuel0 + ' -> ' + d1.fuel + ')');
  for (let i = 0; i < 1500; i++) g.step(3, 1 / 60); ok(dbg().boost < d1.boost - 0.2, 'the boost wears off again (' + d1.boost + ' -> ' + dbg().boost + ')'); }
// ---- sit
{ const seat = C.L.seats[1], y0 = g.camera.position.y; await steer(seat.x + 1.0, seat.z + 0.3, 0.5); C.fire.addWood(); ok(C.near.seat === 1, 'near a log seat'); const hb = pill('camp-sit'); ok(hb && /Sit|นั่ง/.test(hb.textContent), 'the pill says "Sit"');
  await press('camp-sit', 100); for (let i = 0; i < 60; i++) g.step(2, 1 / 60); await w(100);
  const F = C.fire, gy = g.groundHeight(hero.x, hero.z), cd = g.camera.position.distanceTo(g.hero.pose.hips);
  ok(F.sitting && F.seatK > 0.99 && Math.hypot(hero.x - seat.x, hero.z - seat.z) < 0.15 && g.modes.uiOpen, 'sitting on the log (' + hero.x.toFixed(2) + ',' + hero.z.toFixed(2) + ' vs ' + seat.x.toFixed(2) + ',' + seat.z.toFixed(2) + ')');
  ok(g.hero.pose.hips.y - gy < 0.7 && g.hero.pose.head.y - gy < 1.35, 'the hero is in a sitting pose (hips ' + (g.hero.pose.hips.y - gy).toFixed(2) + ' m, head ' + (g.hero.pose.head.y - gy).toFixed(2) + ' m above the ground)');
  ok(g.camera.position.y - gy < 1.45 && cd < 3.4, 'the camera is low and cosy (' + (g.camera.position.y - gy).toFixed(2) + ' m above the ground, ' + cd.toFixed(1) + ' m from the hero)');
  ok(+document.getElementById('cosyv').style.opacity > 0.5, 'the warm vignette is on'); ok(['camp-roast', 'camp-stand', 'camp-wood'].every(k => shown(pill(k))), 'while sitting: Hold to roast, Add wood, Stand up'); }
// ---- roast: raw, burnt, then golden
{ const F = C.fire, rb = pill('camp-roast'), down = () => rb.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })), up = () => rb.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }));
  ok(hit(rb) && /Hold to roast|กดค้าง/.test(rb.textContent), 'the roast pill says "Hold to roast"');
  down(); for (let i = 0; i < 40; i++) g.step(2, 1 / 60); await w(80); ok(F.roasting && shown($('#roastbar')), 'holding: the marshmallow is in the flames and the colour bar shows'); ok(part('stick')?.visible, 'the stick with the marshmallow is drawn');
  const col = () => { const c = part('stick').geometry.attributes.color, i = c.count - 5; return [c.getX(i), c.getY(i), c.getZ(i)]; }; const c0 = col();
  up(); g.step(3); await w(80); ok(!F.roasting && F.last?.r === 'raw' && !sv.getCamp().buff, 'let go too early: still raw, no buff (p ' + F.last?.p.toFixed(2) + ')');
  down(); for (let i = 0; i < 700 && F.roasting; i++) g.step(2, 1 / 60); up(); g.step(3); ok(F.last?.r === 'burnt' && !sv.getCamp().buff, 'held too long: burnt, no buff'); ok(col()[0] < 0.1, 'the marshmallow is black');
  down(); let p = 0; for (let i = 0; i < 900 && F.roastP < 0.66; i++) g.step(2, 1 / 60); p = F.roastP; const mid = col(); const bm = $('#roastbar .mk').style.left; up(); g.step(3); await w(100);
  ok(F.last?.r === 'gold' && p >= 0.55 && p <= 0.82, 'held to golden (p ' + p.toFixed(2) + '): the marshmallow is golden'); ok(mid[0] < c0[0] && mid[2] < c0[2] - 0.2, 'the colour went from white to gold (blue ' + c0[2].toFixed(2) + ' -> ' + mid[2].toFixed(2) + ')');
  const cz = $('#cozy'), b = sv.getCamp().buff; ok(b?.id === 'cozy' && b.until > Date.now() + 200000, 'the Cozy buff is saved (' + JSON.stringify(b) + ')'); ok(cz && shown(cz) && cz.getAttribute('aria-label') && /Cozy|อบอุ่น/.test(cz.textContent), 'the Cozy icon shows: ' + (cz?.textContent || '').trim());
  const st = pill('camp-stand'); await press('camp-stand', 100); for (let i = 0; i < 60; i++) g.step(2, 1 / 60); ok(!F.sitting && F.seatK === 0 && !g.modes.uiOpen, 'Stand up: the hero walks again'); }

// ---- Decorate
{ await steer(fx + 3.4, fz + 2.2, 0.6); const P = C.placer; await press('camp-deco', 100); ok(P.on && shown($('#decohud')) && !shown(pill('camp-rest')), 'Decorate mode on: the palette shows, the camp buttons are gone');
  ok(CAMP_N === 6 && $$('#decohud [data-k^=item-]').length === 6 && ['place', 'turn', 'take', 'done'].every(k => shown(pill(k))), 'the palette has the six things and Place, Turn, Pick up, Done');
  for (const b of vis()) ok(hit(b), 'palette: ' + b.dataset.k + ' can be hit');
  const bad = (x, z, k) => { pill('item-' + k).click(); P.aimAt(x, z); g.step(3); return [P.code, P.ghost.material.color.getHexString()]; };
  const [tx, tz] = C.L.tent; let r = bad(tx, tz, 'chair'); ok(r[0] === 'hit' && r[1] === 'e5483b', 'on a collider (the tent): the ghost is red, "' + r[0] + '"');
  r = bad(fx, fz, 'rug'); ok(r[0] === 'hit', 'on the fire ring: red, "' + r[0] + '"'); r = bad(T.center[0] - T.size[0] / 2 - 4, tz, 'pot'); ok(r[0] === 'edge', 'outside the camp: red, "' + r[0] + '"');
  r = bad(hero.x, hero.z, 'lantern'); ok(r[0] === 'hit', 'on top of the hero: red, "' + r[0] + '"');
  const cells = (pill('item-pot').click(), P.aimAt(tx + 1.2, tz), g.step(3), P.cells()); ok(cells.length === 49 && cells.some(c => c) && cells.some(c => !c), 'the grid under the ghost shows both: ' + cells.filter(c => c).length + ' green cells, ' + cells.filter(c => !c).length + ' red (7 x 7 of 0.5 m)');
  const spots = [['lantern', 1.5, 207.5], ['rug', 2.5, 211], ['pad', -1, 210.5]]; let n = 0;
  for (const [k, x, z] of spots) { pill('item-' + k).click(); P.aimAt(x, z); g.step(3); await w(60); ok(P.code === 'ok' && P.ghost.material.color.getHexString() === '4fd16a', k + ' on flat ground: the ghost is green, "' + P.code + '"'); ok(P.grid.visible, 'the grid is drawn'); await press('place', 80); n++; ok(P.items.length === n && sv.getCamp().items.length === n, 'placed ' + k + ' (' + n + ' of ' + P.max + '), saved'); }
  pill('turn').click(); g.step(3); ok(Math.abs(P.yaw - Math.PI / 4) < 1e-6, 'Turn rotates the ghost by 45 degrees'); pill('item-flag').click(); P.aimAt(1.5, 207.5); g.step(3); ok(P.code === 'hit', 'a second thing on the lantern is refused, "' + P.code + '"');
  P.aimAt(2.5, 211); g.step(3); pill('item-chair').click(); g.step(3); ok(P.code === 'ok', 'a chair can stand on the rug ("' + P.code + '")');
  P.aimAt(1.5, 207.5); g.step(3); await press('take', 80); ok(P.items.length === 2 && !P.items.some(i => i.k === 'lantern'), 'Pick up takes the lantern back (2 left)'); P.select('lantern'); P.aimAt(1.5, 207.5); g.step(3); await press('place', 80); ok(P.items.length === 3, '3 things placed: ' + P.items.map(i => i.k + '@' + i.x + ',' + i.z).join(' '));
  const deco = part('camp-decor'); ok(deco.visible && deco.geometry.attributes.position.count > 0, 'the placed things are one mesh (one draw call)'); const bu = budget(); ok(bu.tris <= 120000 && bu.calls <= 100, 'budget with the fire lit, 3 things placed and the ghost out: ' + bu.calls + ' draw calls, ' + (bu.tris / 1000).toFixed(1) + 'k triangles (max 100, 120k)');
  await press('done', 80); ok(!P.on && !shown($('#decohud')), 'Done leaves Decorate mode'); }

// ---- EN and TH
{ const words = () => vis().map(b => b.textContent.trim()).join(' | '); await steer(fx - 3.0, fz + 0.5, 0.6); g.step(10); await w(80); const en = words(); ok(/Add wood/.test(en) && !/camp[A-Z]/.test(en), 'EN buttons: ' + en);
  lang.setLang('th'); g.step(10); await w(150); const th = words(); ok(/ใส่ฟืน/.test(th) && !/[A-Za-z]{4}/.test(th.replace(/camp/g, '')), 'TH buttons: ' + th); const sg = $$('.bub').find(b => /แคมป์ของฉัน/.test(b.textContent)); ok(!!sg, 'TH: the sign says แคมป์ของฉัน');
  C.placer.enter(); g.step(5); await w(100); ok(/ตกแต่ง|วาง|เสร็จ/.test($('#decohud').textContent) && /ตะเกียง/.test($('#decohud').textContent), 'TH: the Decorate palette is Thai: ' + $('#decohud').textContent.trim().slice(0, 80)); C.placer.exit();
  $('.wpeb').click(); await w(300); const mp = $('.mp-home .mlb b'); ok(!!mp && mp.textContent === 'แคมป์ของฉัน', 'TH: the journal map names the zone: ' + mp?.textContent); $('[data-k=l]')?.click(); await w(200); ok(document.documentElement.lang === 'en' && $('.mp-home .mlb b')?.textContent === 'My Camp', 'EN: the journal map names it "My Camp"'); g.journal.hide(); await w(100); lang.setLang('en'); }
// ---- budget at My Camp with the fire lit and everything on show
{ const out = {}; for (const [k, x, z] of [['spawn', -4, 199], ['fire', fx - 3, fz + 0.5], ['tent', -10.5, 204.5], ['east', 4, 207], ['south', -6, 213]]) { g.teleport(x, z, 0); g.stream(); g.step(20); out[k] = budget(); }
  C.placer.enter(); g.step(5); out.deco = budget(); C.placer.exit(); const seat = C.L.seats[1]; g.teleport(seat.x + 1, seat.z, 0); g.step(5); C.fire.sit(1); for (let i = 0; i < 60; i++) g.step(2, 1 / 60); C.fire.roastStart(); g.step(10); out.sit = budget(); C.fire.roastEnd(); C.fire.stand(); for (let i = 0; i < 60; i++) g.step(2, 1 / 60);
  const worst = Object.entries(out).reduce((a, b) => (b[1].tris > a[1].tris ? b : a)), calls = Object.entries(out).reduce((a, b) => (b[1].calls > a[1].calls ? b : a));
  ok(worst[1].tris <= 120000 && calls[1].calls <= 100, 'budget at My Camp, fire lit, 3 things placed: worst ' + (worst[1].tris / 1000).toFixed(1) + 'k triangles (' + worst[0] + '), worst ' + calls[1].calls + ' draw calls (' + calls[0] + ') (max 120k, 100)'); }
ok(g.stats && true, 'done'); return res;`;
// after a reload: the fire ring, the decorations and the buff are saved with the game; we are in My Camp again
const AFTER = `
await C.ready(); g.step(30); await w(200);
ok(g.here === 'home', 'after a reload the game is in My Camp (zone ' + g.here + ')'); const it = sv.getCamp().items; ok(it.length === 3 && C.placer.items.length === 3, 'the 3 decorations are saved and back: ' + C.placer.items.map(i => i.k + '@' + i.x + ',' + i.z).join(' '));
ok(part('camp-decor').visible && part('camp-decor').geometry.attributes.position.count > 100, 'they are drawn again'); ok(dbg().state === 'unlit' && part('fire-pit').visible, 'the fire ring is still built (the fire itself went out)');
ok(shown($('#cozy')), 'the Cozy buff is still on'); const P = C.placer; await w(50); const e = hero; P.on || P.enter(); const solid = it.find(i => i.k !== 'rug'); P.aimAt(solid.x, solid.z); g.step(3); ok(P.code === 'hit', 'the ' + solid.k + ' is a collider after the reload too ("' + P.code + '")'); P.exit();
const b = pill('camp-build'); ok(true, 'ok'); localStorage.clear(); return res;`;
const SETUP = {   // each shot's state
  'camp-sign': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); g.cam.st.yaw = Math.PI; g.cam.st.pitch = 0.05; g.teleport(-4, 201, Math.PI); g.step(60); return 1;`,
  'fire-lit': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); g.teleport(fx - 3.4, fz + 1.5, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; g.cam.st.pitch = 0.05; g.step(30); C.fire.build(); for (let i = 0; i < 200; i++) g.step(2, 1 / 60); C.fire.addWood(); for (let i = 0; i < 40; i++) g.step(2, 1 / 60); return 1;`,
  'sit-roast': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); const s = C.L.seats[1]; g.teleport(s.x + 1, s.z + 0.5, Math.PI * 1.5); g.step(20); C.fire.build(); for (let i = 0; i < 200; i++) g.step(2, 1 / 60); C.fire.sit(1); for (let i = 0; i < 80; i++) g.step(2, 1 / 60); C.fire.roastStart(); for (let i = 0; i < 160; i++) g.step(2, 1 / 60); return 1;`,
  'cozy-buff': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); const s = C.L.seats[2]; g.teleport(s.x - 0.5, s.z - 1, 0); g.step(20); C.fire.build(); for (let i = 0; i < 200; i++) g.step(2, 1 / 60); C.fire.sit(2); for (let i = 0; i < 80; i++) g.step(2, 1 / 60); C.fire.roastStart(); for (let i = 0; i < 700 && C.fire.roastP < 0.66; i++) g.step(2, 1 / 60); C.fire.roastEnd(); for (let i = 0; i < 70; i++) g.step(2, 1 / 60); return 1;`,
  'decorate-green': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; g.cam.st.pitch = 0.45; g.step(30); C.placer.enter(); for (const [k, x, z] of [['rug', 3.5, 207.5], ['lantern', 3.5, 204.5], ['chair', 5, 202.5]]) { C.placer.select(k); C.placer.aimAt(x, z); g.step(3); C.placer.place(); } C.placer.select('pad'); C.placer.aimAt(1.5, 210); for (let i = 0; i < 20; i++) g.step(2, 1 / 60); return 1;`,
  'decorate-red': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); const hx = C.L.tent[0] + 4.5, hz = C.L.tent[1] + 3.5; g.teleport(hx, hz, 0); g.cam.st.yaw = Math.atan2(C.L.tent[0] - hx, C.L.tent[1] - hz); g.cam.st.pitch = 0.45; g.step(30); C.placer.enter(); C.placer.select('chair'); C.placer.aimAt(C.L.tent[0] + 1.5, C.L.tent[1] + 1.2); for (let i = 0; i < 20; i++) g.step(2, 1 / 60); return 1;`,
  'rest': `localStorage.clear(); g.goto('home'); g.step(20); await C.ready(); g.teleport(C.L.door[0] + 1.6, C.L.door[1], -Math.PI / 2); g.cam.st.yaw = -Math.PI / 2; g.cam.st.pitch = 0.1; g.step(40); return 1;`,
  'th-camp': `localStorage.clear(); lang.setLang('th'); g.goto('home'); g.step(20); await C.ready(); g.teleport(fx - 3.2, fz + 0.5, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; g.step(30); C.fire.build(); for (let i = 0; i < 200; i++) g.step(2, 1 / 60); g.step(30); return 1;`,
  'th-decorate': `localStorage.clear(); lang.setLang('th'); g.goto('home'); g.step(20); await C.ready(); g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; g.cam.st.pitch = 0.45; g.step(30); C.placer.enter(); C.placer.select('pot'); C.placer.aimAt(3, 206); for (let i = 0; i < 20; i++) g.step(2, 1 / 60); return 1;`,
};
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n6'); fs.mkdirSync(shotsDir, { recursive: true });
const g7 = (size, out, body, extra = {}) => {
  const tmp = path.join(os.tmpdir(), `n6-body-${process.pid}.js`); fs.writeFileSync(tmp, HELPERS.replace('const dbg =', 'const CAMP_N = 6; const dbg =') + body);
  const r = run(['scripts/g7Shot.mjs', size, out, tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '400', ...extra } }); fs.rmSync(tmp, { force: true }); return r;
};
try {
  for (const size of ['1180x820', '1920x1080']) {
    const after = path.join(os.tmpdir(), `n6-after-${process.pid}.js`); fs.writeFileSync(after, HELPERS.replace('const dbg =', 'const CAMP_N = 6; const dbg =') + AFTER);
    const b = g7(size, '-', MAIN.replace("ok(g.stats && true, 'done'); return res;", "return res;") + '\n', { THEN: after }), lines = b.stdout.trim().split('\n'); let R = null, R2 = null;
    try { R = JSON.parse(lines[0]); } catch { /* reported below */ } try { R2 = JSON.parse(lines.find(l => l.startsWith('after reload'))?.slice(13)); } catch { /* reported below */ }
    fs.rmSync(after, { force: true });
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 1200) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
    for (const [label, RR] of [['', R], ['reload: ', R2]]) if (RR) { const bad = RR.filter(r => !r[0]), pass = RR.length - bad.length; for (const r of RR) if (!r[0] || process.env.VERBOSE) console.log(`  ${r[0] ? 'ok  ' : 'FAIL'} ${size} ${label}${r[1]}`); ok(bad.length === 0, `${size} ${label}${pass} of ${RR.length} checks`); }
    if (!R2) ok(false, `${size} the check after the reload did not run`);
    if (!process.argv.includes('--no-shots')) for (const [k, body] of Object.entries(SETUP)) { const f = path.join(shotsDir, `${k}-${size}.png`), r = g7(size, f, body + '\nreturn 1;'); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`); }
  }
  if (!process.argv.includes('--no-shots')) for (const k of ['decorate-green', 'fire-lit']) { const f = path.join(shotsDir, `${k}-390x844.png`), r = g7('390x844', f, SETUP[k] + '\nreturn 1;'); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`); }
  if (process.argv.includes('--all')) for (const [f, args] of [['gi1Check.mjs', []], ['gi2Check.mjs', []], ['gi3b1Checks.mjs', []], ['gi4Checks.mjs', ['--no-shots']], ['n1Checks.mjs', ['--no-shots']], ['n3Checks.mjs', []], ['n4Checks.mjs', ['--no-shots', '--no-gi4']]]) {
    const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim().slice(0, 300)}`);
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
