// N19 checks: twelve more decorations for My Camp's Decorate (a hammock, a camp table, lantern lights, a gear rack, a chalk stand, a hangboard post, a tent awning, a log bench, a flower
// crate, a flag line, a pad stack, a rock cairn: our own low-poly pieces made in code, in the placer's one merged mesh), six to a page of the palette; some locked until play opens them
// (sends, the Monolith summit, a week's event, N9 chalk coins) with a padlock and a hint; Turn and Pick up; saved; sitting on the log bench and in the hammock with the camp's pill.
//   node scripts/n19Checks.mjs [--no-shots] [--all]       --all also runs n6 and n17 (each must say ALL OK)
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5253 (and stopped again).
// 1 files and words: every new word has EN and TH; the twelve are in the save's list and made in code (no model files)
// 2 JS at start <= 320 KB gzip, the camp chunk (with the new things) is lazy
// 3 headless Edge at 1180x820 (EN), 1180x820 (TH) and 390x844 (touch): the palette's pages (keys and buttons); locks and hints; each lock opened by its kind of play; buying with coins;
//   all eighteen kinds placed (green ghost, Enter / the button); Turn turns a long thing's colliders too; Pick up takes them all; the camp full at 24; sitting on the bench (E) and in the
//   hammock (the pill), standing up (Esc, the pill, walking away), the seat's colliders off while you sit; the budget with every item and the scan on; saved and back after a reload; 0 page errors.
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const ROOT = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');
const root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const NEW = ['bench', 'table', 'flowers', 'cairn', 'awning', 'flagline', 'chalk', 'hangboard', 'padstack', 'rack', 'lights', 'hammock'];

// 1 files and words (campText.js fills data/strings.js's tables when the camp chunk loads; read here as text)
{
  const txt = read('src/world/campText.js'), en = txt.match(/S\.en\.campItems, \{([^}]*)\}/)?.[1] ?? '', th = txt.match(/S\.th\.campItems, \{([^}]*)\}/)?.[1] ?? '';
  const names = s => Object.fromEntries([...s.matchAll(/(\w+): '([^']*)'/g)].map(m => [m[1], m[2]]));
  const E = names(en), T = names(th);
  ok(NEW.every(k => E[k] && T[k] && /[฀-๿]/.test(T[k])), `the twelve have names in EN and TH (${NEW.map(k => E[k]).join(', ')})`);
  const { S } = await import(new URL('src/data/strings.js', ROOT)); await import(new URL('src/world/campText.js', ROOT));
  const keys = o => Object.keys(o).filter(k => /^deco/.test(k)).flatMap(k => (o[k] && typeof o[k] === 'object' ? Object.keys(o[k]).map(q => k + '.' + q) : [k])).sort().join(',');
  ok(keys(S.en) === keys(S.th) && keys(S.en).split(',').length >= 9 && Object.keys(S.en.campItems).join() === Object.keys(S.th.campItems).join(), 'every N19 word has EN and TH: ' + keys(S.en));
  const thw = Object.keys(S.th).filter(k => /^deco/.test(k)).flatMap(k => { const v = S.th[k]; return typeof v === 'function' ? [v(3, 10)] : typeof v === 'object' ? Object.values(v).map(f => (typeof f === 'function' ? f(3, 10) : f)) : [v]; });
  ok(thw.every(x => /[฀-๿]/.test(x)), 'the TH words are Thai: ' + thw.slice(0, 3).join(' | '));
  ok(/\[ \] page/.test(txt) && /\[ \] เปลี่ยนหน้า/.test(txt), 'the key line names the page keys ([ ]) in EN and TH');
  const save = read('src/core/save.js'), list = save.match(/CAMP_ITEMS = \[([^\]]*)\]/)?.[1] ?? '';
  ok(NEW.every(k => list.includes(`'${k}'`)) && /CAMP_MAX = 24/.test(save) && /bought:/.test(save), 'the save knows the twelve (CAMP_ITEMS), up to 24 things, and what was bought');
  const decor = read('src/world/decor.js');
  ok(NEW.every(k => new RegExp(`\\b${k}: \\{`).test(decor)) && !/\.(glb|gltf|fbx|obj)['"]/.test(decor) && /from '\.\/campProps\.js'/.test(decor), 'the twelve are made in code from the camp\'s own pieces (world/decor.js, no model files)');
  ok(/from '\.\/decor\.js'/.test(read('src/world/placer.js')) && !/decor(Sit)?\.js/.test(read('src/islandMain.js')), 'the placer (camp chunk) brings them in; islandMain does not');
  ok(/DECOR_CULL = 45/.test(read('src/world/placer.js')) && /castShadow = shadow/.test(read('src/world/placer.js')), 'the placer culls the decorations past 45 m and gives a shadow to one of its two meshes');
}

// 2 the bundle
let server = null, url = process.env.G7URL;
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n19-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = l => l.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), cl = js.filter(f => /^campLazy/.test(f));
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(cl.length > 0 && cl.every(f => !startJs.has(f)), `the camp chunk with the new things is lazy: ${cl.map(f => f + ' ' + gzk([f]).toFixed(2) + ' KB').join(', ')}`);
  fs.rmSync(out, { recursive: true, force: true });
}
if (!url) {
  const port = 5253; server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  await sleep(500);
}

// 3 the browser. `g` = __game. Returns [[ok, text], ...]
const HELPERS = `
const w = ms => new Promise(r => setTimeout(r, ms)), res = [], ok = (c, m) => res.push([!!c, m]), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], step = (n, dt = 1 / 60) => g.step(n, dt);
const shown = b => { if (!b) return false; for (let e = b; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const hit = b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!top && (b === top || b.contains(top)); };
const onScreen = b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; };
const lang = await import('/src/data/lang.js'), LANG = (typeof N19LANG !== 'undefined' ? N19LANG : 'en'), TH = LANG === 'th', TOUCH = matchMedia('(pointer: coarse)').matches;
const key = (code, up = true) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); if (up) dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
const pill = k => $('[data-k=' + k + ']'), press = async (k, n = 4) => { const b = pill(k); b?.click(); step(n); await w(30); return !!b; };
const sv = await import('/src/core/save.js'), patch = f => { const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); f(s); localStorage.setItem('peendiwa.v1', JSON.stringify(s)); };
const NEW = ${JSON.stringify(NEW)}, ALL = sv.CAMP_ITEMS;
// a free spot for k: the first grid point (1 m steps over the camp) where the ghost is green, away from the fire ring and the tent's door
const spotFor = (P, k) => { const L = g.camp.L; for (let z = L.rect[1] + 1; z < L.rect[3] - 1; z += 1) for (let x = L.rect[0] + 1; x < L.rect[2] - 1; x += 1) { if (Math.hypot(x - L.fire[0], z - L.fire[1]) < 3.6 || Math.hypot(x - L.door[0], z - L.door[1]) < 3) continue; if (P.check(k, x, z) === 'ok') return [x, z]; } return null; };
const placeAt = (P, k) => { P.select(k); const s = spotFor(P, k); if (!s) return null; P.aimAt(s[0], s[1]); step(2); return P.place() === 'ok' ? P.items[P.items.length - 1] : null; };
// the worst draw calls / triangles over 8 spots of the camp x 8 headings (the scan started at each spot)
const SPOTS = [[-1, 204], [-6.5, 201], [-14, 200], [2, 210], [-8, 212], [-16, 212], [5, 199], [-10, 207]];
const budget = scan => { let wc = { calls: 0, tris: 0, at: '' }; for (const [x, z] of SPOTS) { g.teleport(x, z, 0); step(4); if (scan) { g.scan.start('tap'); step(70); } for (let k = 0; k < 8; k++) { g.cam.st.yaw = k * Math.PI / 4; step(3); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); const c = g.renderer.info.render.calls, t = g.renderer.info.render.triangles; if (t > wc.tris) { wc.tris = t; wc.at = x + ',' + z + ' heading ' + k; } wc.calls = Math.max(wc.calls, c); } } return wc; };
const enterDeco = async () => { g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; step(10); await w(30); await press('camp-deco', 6); return g.camp.placer.on; };
`;
const MAIN = `
localStorage.clear(); lang.setLang(LANG); g.goto('home'); step(30); await g.camp.ready(); await g.loadScan(); step(10);
const P = g.camp.placer, S = P.seats; const G = (await import('/src/data/gear.js')).gear; ok(!!P && !!S && typeof P.lock === 'function', 'the camp chunk is loaded (placer, seats)');
// ---- the palette's pages
ok(await enterDeco(), 'Decorate mode on');
const row = () => $$('#decohud [data-k^=item-]').map(b => b.dataset.k.slice(5)), lk = () => $$('#decohud [data-k^=item-]').filter(b => b.classList.contains('lk')).map(b => b.dataset.k.slice(5));
ok(row().join() === ALL.slice(0, 6).join() && P.page === 0 && P.pages === 3, 'page 1 of 3 holds the six first things (N6): ' + row().join(', '));
ok(shown(pill('page-next')) && shown(pill('page-prev')) && (TOUCH ? hit(pill('page-next')) : true), 'the page buttons (‹ ›) show' + (TOUCH ? ' and take a tap' : ''));
await press('page-next'); ok(P.page === 1 && row().join() === ALL.slice(6, 12).join() && lk().length === 0, '› shows page 2: ' + row().join(', ') + ' (none locked)');
key('BracketRight'); step(3); await w(30); ok(P.page === 2 && row().join() === ALL.slice(12, 18).join(), '] shows page 3: ' + row().join(', '));
ok(lk().join() === ALL.slice(12, 18).join(), 'on a fresh save page 3 is all locked (a padlock on each): ' + lk().join(', '));
const lb = pill('item-hammock'); ok(/Monolith|ผายักษ์/.test(lb.getAttribute('aria-label')) && lb.title.length > 5, 'a locked button says how to open it: "' + lb.getAttribute('aria-label') + '"');
key('Digit6'); step(3); await w(30); ok(P.kind === 'hammock', 'on page 3 the key 6 picks the sixth thing there (hammock)');
P.aimAt(-4, 210); step(3); await w(30); const stat = () => $('#decostat').textContent;
ok(P.code === 'locked' && P.ghost.material.color.getHexString() === 'e5483b' && /Monolith|ผายักษ์/.test(stat()), 'a locked thing: the ghost is red and the line gives the hint: ' + stat().split('·')[0].trim());
const n0 = P.items.length; key('Enter'); step(3); ok(P.items.length === n0, 'Enter does not place a locked thing');
key('BracketLeft'); step(2); key('BracketLeft'); step(3); ok(P.page === 0, '[ [ goes back to page 1'); key('BracketLeft'); step(3); ok(P.page === 2, 'and round again to page 3'); key('BracketRight'); step(3);
// ---- the locks open with play
const lockAll = () => Object.fromEntries(NEW.map(k => [k, P.lock(k).open]));
patch(s => { s.sends = { a: 1, b: 1 }; s.ticks = { c: '2026-12-10' }; }); let L = P.lock('chalk'), L2 = P.lock('hangboard');
ok(L.open && !L2.open && L2.have === 3 && L2.need === 10, '3 sends (sends + journal ticks) open the chalk stand; the hangboard post wants 10 (3/10)');
P.select('hangboard'); step(3); await w(30); ok(/3\\/10/.test(stat()), 'its hint counts: ' + stat().split('·')[0].trim());
patch(s => { for (let i = 0; i < 8; i++) s.sends['p' + i] = 1; }); ok(P.lock('hangboard').open, '10 sends open the hangboard post');
ok(!P.lock('hammock').open, 'the hammock waits for the Monolith summit'); patch(s => { s.reached = { summit: '2026-12-10' }; }); ok(P.lock('hammock').open, 'the summit (G-I3b3 reached.summit) opens the hammock');
ok(!P.lock('lights').open, 'the lantern lights wait for an event'); patch(s => { s.board = { ev: { 'rally-2026w50': { got: ['a'], watch: 0, done: null } } }; }); ok(!P.lock('lights').open, 'an event not finished yet does not open them');
patch(s => { s.board.ev['rally-2026w50'].done = '2026-12-10'; }); ok(P.lock('lights').open, 'a finished week\\'s event on the board opens the lantern lights');
// coins: N9's chalk coins
patch(s => { s.gear = { coins: 15 }; }); G.reset(); P.select('padstack'); P.aimAt(-4, 210); step(3); await w(30);
ok(P.code === 'locked' && /12/.test(pill('place').textContent), 'the pad stack costs 12 coins: Place reads "' + pill('place').textContent + '"');
await press('place'); ok(P.lock('padstack').open && sv.getCamp().bought.includes('padstack') && G.coins === 3, 'Place buys it: 15 -> ' + G.coins + ' coins, kept in the save (camp.bought)');
P.select('rack'); step(3); await press('place'); ok(!P.lock('rack').open && G.coins === 3 && /20/.test(stat()), 'the gear rack (20 coins) with 3: not bought, the hint says why: ' + stat().split('·')[0].trim());
patch(s => { s.gear.coins = 25; }); G.reset(); P.select('rack'); step(3); await press('place'); ok(P.lock('rack').open && G.coins === 5, 'with 25 coins it is bought (5 left)');
step(3); await w(30); ok(lk().length === 0 && Object.values(lockAll()).every(v => v), 'now nothing is locked');
// ---- every kind placed
const placed = []; for (const k of ALL) { const it = placeAt(P, k); placed.push(it ? k : k + '?'); } ok(placed.every(k => !k.endsWith('?')) && P.items.length === 18, 'all eighteen kinds placed on green: ' + placed.join(' '));
const tri = m => m.geometry.attributes.position?.count / 3 || 0; ok(sv.getCamp().items.length === 18 && P.decor.visible && P.decorSmall.visible, 'saved (' + sv.getCamp().items.length + ') and drawn as two merged meshes: with a shadow "camp-decor" ' + tri(P.decor) + ' triangles, without "camp-decor-small" ' + tri(P.decorSmall));
const PL = await import('/src/world/placer.js'); ok(P.decor.castShadow && !P.decorSmall.castShadow && ['hammock', 'table', 'awning', 'rack'].every(k => PL.ITEMS[k].shade) && ['chalk', 'cairn', 'lights', 'flagline', 'flag', 'lantern'].every(k => !PL.ITEMS[k].shade) && !!PL.ITEMS.table.bits, 'only the large things cast a shadow (hammock, table, awning, gear rack); the small ones and the table\\'s mug do not');
{ const cp = g.camera.position.clone(), b = P.decor.geometry.boundingSphere, far = (d) => { g.camera.position.copy(b.center).add({ x: 0, y: 0, z: -(b.radius + d) }); P.cull(); return [P.decor.visible, P.decorSmall.visible]; };
  const a = far(40), c = far(50), d = far(100); g.camera.position.copy(cp); P.cull(); ok(a[0] && !c[0] && !d[0] && !d[1] && P.decor.visible && P.decorSmall.visible, 'the camera 40 m from the decorations\\' edge: drawn; 50 m: not drawn (cull at 45 m); back in the camp: drawn'); }
const T = {}; for (const k of NEW) { const pl = await import('/src/world/placer.js'); T[k] = [...pl.ITEMS[k].make(), ...(pl.ITEMS[k].bits?.() ?? [])].reduce((a, q) => a + q.attributes.position.count / 3, 0); } ok(Object.values(T).every(n => n <= 260), 'low-poly: ' + Object.entries(T).map(([k, n]) => k + ' ' + n).join(', ') + ' triangles');
// keyboard: Enter places, R turns, X picks up (a long thing: its posts' colliders turn and go with it)
P.select('flagline'); P.yaw = 0; key('KeyR'); key('KeyR'); step(2); ok(Math.abs(P.yaw - Math.PI / 2) < 1e-6, 'R twice: a quarter turn');
const fs0 = spotFor(P, 'flagline'); if (fs0) { P.aimAt(fs0[0], fs0[1]); step(2); }
const nC = g.colliders.length; key('Enter'); step(3); const fl = P.items[P.items.length - 1];
ok(fl?.k === 'flagline' && fl.cols.length === 2 && g.colliders.length === nC + 2 && Math.abs(fl.cols[0].x - fl.x) < 0.01 && Math.abs(Math.abs(fl.cols[0].z - fl.z) - 1.5) < 0.01, 'Enter places it turned: its two posts stand along z now (' + fl?.cols.map(c => c.x.toFixed(1) + ',' + c.z.toFixed(1)).join(' / ') + ')');
P.aimAt(fl.x, fl.z); step(2); key('KeyX'); step(3); ok(!P.items.includes(fl) && g.colliders.length === nC && !fl.cols.some(c => g.colliders.includes(c)), 'X picks it up, both posts\\' colliders go too');
// the camp fills at 24
for (const k of ['hammock', 'lights', 'rack', 'flowers', 'table', 'bench']) placeAt(P, k); ok(P.items.length === 24, '24 things placed (' + P.items.length + ')');
P.select('cairn'); P.aimAt(-4, 210); step(3); ok(P.code === 'full', 'the 25th is refused: "' + P.code + '"');
// ---- the budget: every item and the scan on (worst of 8 spots x 8 headings). The N19 share = the same views with the decorations hidden.
await press('done'); const on = budget(true), nn = [P.decor.userData.n, P.decorSmall.userData.n]; P.decor.userData.n = P.decorSmall.userData.n = 0; const off = budget(true); [P.decor.userData.n, P.decorSmall.userData.n] = nn;
ok(on.calls <= 100 && on.tris <= 120000, 'My Camp, 24 things and the scan on: ' + on.calls + ' draw calls (max 100), ' + (on.tris / 1000).toFixed(1) + 'k triangles (max 120k) at ' + on.at);   // N19b: the absolute 120k is asserted now that P3's culling is in
ok(on.calls - off.calls <= 3 && on.tris - off.tris <= 6000, 'what the decorations add there (both meshes and the large ones\\' shadow): +' + (on.calls - off.calls) + ' calls, +' + ((on.tris - off.tris) / 1000).toFixed(1) + 'k triangles (allowed +3, +6k)');
res.push([true, 'NOTE absolute: every item and the scan on ' + on.calls + ' calls, ' + (on.tris / 1000).toFixed(1) + 'k; the same views without the decorations ' + off.calls + ' calls, ' + (off.tris / 1000).toFixed(1) + 'k (with P3\\'s culling)']);
// ---- sitting: the bench (E) and the hammock (the pill)
const bench = P.items.find(i => i.k === 'bench'), bx = bench.x, bz = bench.z; g.teleport(bx + Math.sin(bench.yaw) * 1.3, bz + Math.cos(bench.yaw) * 1.3, bench.yaw + Math.PI); step(6); await w(30);
ok(shown(pill('camp-dsit')) && pill('camp-dsit').textContent === (TH ? 'นั่ง' : 'Sit') && pill('camp-dsit').hasAttribute('data-e'), 'by the bench: the pill "' + pill('camp-dsit').textContent + '" (E on it)');
const bc = bench.cols.slice(); key('KeyE'); step(50); ok(S.on && S.k === 1 && !S.seat.lie && bc.every(c => !g.colliders.includes(c)), 'E: sitting on the bench (its collider off while you sit)');
ok(Math.abs(g.hero.pose.hips.y - (bench.y + 0.57)) < 0.05 && Math.hypot(g.hero.s.x - S.seat.x, g.hero.s.z - S.seat.z) < 0.01, 'the hips on the seat (' + g.hero.pose.hips.y.toFixed(2) + ' m, seat ' + (bench.y + 0.45).toFixed(2) + ')');
ok(shown(pill('camp-stand')) && !shown(pill('camp-deco')) && g.modes.uiOpen, 'Stand up shows, Decorate does not, walking is off');
key('Escape'); step(50); ok(!S.on && !g.camp.own.has('dsit') && bc.every(c => g.colliders.includes(c)) && !g.modes.uiOpen && Math.hypot(g.hero.s.x - bx, g.hero.s.z - bz) > 0.5, 'Esc: up again, a step off the seat, the collider back, walking on');
const hm = P.items.find(i => i.k === 'hammock'); g.teleport(hm.x + Math.sin(hm.yaw) * 1.4, hm.z + Math.cos(hm.yaw) * 1.4, hm.yaw + Math.PI); step(6); await w(30);
ok(shown(pill('camp-dsit')) && pill('camp-dsit').textContent === (TH ? 'นอนเล่นในเปล' : 'Rest in the hammock') && (TOUCH ? hit(pill('camp-dsit')) : true), 'by the hammock: "' + pill('camp-dsit').textContent + '"');
await press('camp-dsit', 50); const hp = g.hero.pose; ok(S.on && S.seat.lie && hp.chest.y - hp.hips.y < 0.36 && Math.abs(hp.hips.y - (hm.y + 0.7)) < 0.06, 'the pill: lying back in the hammock (hips ' + (hp.hips.y - hm.y).toFixed(2) + ' m up, the chest leans back)');
await press('camp-stand', 50); ok(!S.on && !g.camp.own.has('dsit'), 'Stand up (the pill) gets out of it');
await press('camp-dsit', 50); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' })); step(30); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' })); step(40); ok(!S.on && !g.camp.own.has('dsit'), 'walking away stands up too');
// the fire's logs still work as before
const L0 = g.camp.L.seats[0]; g.teleport(L0.x + 0.6, L0.z + 0.6, 0); step(6); await w(30); ok(shown(pill('camp-sit')), 'the fire\\'s log seats keep their own Sit');
// ---- the palette fits the screen
g.teleport(2, 214, 0); step(5); ok(await enterDeco() || (g.camp.placer.enter(), false), 'Decorate again after sitting'); g.camp.placer.select('lantern'); key('BracketRight'); key('BracketRight'); step(3); await w(60); const btns = $$('#decohud button').filter(shown);
ok(btns.length >= 12 && btns.every(onScreen) && (TOUCH ? btns.every(hit) : true), 'the palette fits the screen at ' + innerWidth + 'x' + innerHeight + ' (' + btns.length + ' buttons' + (TOUCH ? ', each takes a tap' : '') + ')');
if (TH) ok(/เปลญวน/.test($('#decohud').textContent) && /หน้า|เหรียญ|วาง/.test($('#decohud').textContent + pill('page-next').title), 'TH: the palette is Thai: ' + row().map(k => pill('item-' + k).textContent).join(', '));
await press('done');
return res;`;
// after a reload: the 24 things, the bought ones, the seats
const AFTER = `
lang.setLang(LANG); step(20); await g.camp.ready(); step(10); const P = g.camp.placer;
ok(P.items.length === 24 && sv.getCamp().items.length === 24 && sv.getCamp().bought.join() === 'padstack,rack', 'after a reload the 24 things are back, the pad stack and the gear rack still bought: ' + [...new Set(P.items.map(i => i.k))].length + ' kinds');
const hm = P.items.find(i => i.k === 'hammock'); g.teleport(hm.x + Math.sin(hm.yaw) * 1.4, hm.z + Math.cos(hm.yaw) * 1.4, 0); step(6); await w(30); ok(!!P.seats.near(), 'and the hammock is a seat again');
localStorage.clear(); return res;`;
const camp = `localStorage.clear(); lang.setLang(LANG); patch(s => { s.sends = Object.fromEntries([...'abcdefghij'].map(c => [c, 1])); s.reached = { summit: '2026-12-10' }; s.board = { ev: { 'rally-2026w50': { got: [], watch: 0, done: '2026-12-10' } } }; s.camp = { bought: ['padstack', 'rack'] }; });
  g.goto('home'); step(30); await g.camp.ready(); const P = g.camp.placer; g.teleport(-1, 204, 0); step(3); P.enter(); for (const k of ALL) placeAt(P, k); P.exit(); step(5);`;
const SETUP = {   // each shot's state
  'palette-p2': `localStorage.clear(); lang.setLang(LANG); g.goto('home'); step(30); await g.camp.ready(); await g.loadScan(); await enterDeco(); key('BracketRight'); g.camp.placer.select('bench'); g.camp.placer.aimAt(2, 207); g.cam.st.pitch = 0.45; for (let i = 0; i < 20; i++) step(2); return 1;`,
  'palette-locked': `localStorage.clear(); lang.setLang(LANG); patch(s => { s.sends = { a: 1, b: 1, c: 1, d: 1 }; }); g.goto('home'); step(30); await g.camp.ready(); await g.loadScan(); await enterDeco(); key('BracketRight'); key('BracketRight'); g.camp.placer.select('hangboard'); g.camp.placer.aimAt(2, 207); g.cam.st.pitch = 0.45; for (let i = 0; i < 20; i++) step(2); return 1;`,
  'camp-all': camp + ` g.teleport(-3, 202.5, Math.PI); g.cam.st.yaw = Math.PI * 1.1; g.cam.st.pitch = 0.32; step(60); return 1;`,
  'camp-all-back': camp + ` g.teleport(-9, 199, 0); g.cam.st.yaw = Math.PI * 0.05; g.cam.st.pitch = 0.4; step(60); return 1;`,
  'sit-bench': camp + ` const b = P.items.find(i => i.k === 'bench'); g.teleport(b.x + Math.sin(b.yaw) * 1.3, b.z + Math.cos(b.yaw) * 1.3, 0); step(5); P.seats.sit(); step(60); g.cam.st.yaw = b.yaw + Math.PI * 0.8; g.cam.st.pitch = 0.3; step(40); return 1;`,
  'sit-hammock': camp + ` const h = P.items.find(i => i.k === 'hammock'); g.teleport(h.x + Math.sin(h.yaw) * 1.4, h.z + Math.cos(h.yaw) * 1.4, 0); step(5); P.seats.sit(); step(60); g.cam.st.yaw = h.yaw + Math.PI * 0.85; g.cam.st.pitch = 0.3; step(40); return 1;`,
};
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n19'); fs.mkdirSync(shotsDir, { recursive: true });
const g7 = (size, out, body, extra = {}, lg = 'en') => {
  const tmp = path.join(os.tmpdir(), `n19-body-${process.pid}.js`); fs.writeFileSync(tmp, `const N19LANG = '${lg}';\n` + HELPERS + body);
  const r = run(['scripts/g7Shot.mjs', size, out, tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500', ...extra } }); fs.rmSync(tmp, { force: true }); return r;
};
try {
  for (const [size, lg] of [['1180x820', 'en'], ['1180x820', 'th'], ['390x844', 'en']]) {
    const tag = `${size} ${lg.toUpperCase()}`, after = path.join(os.tmpdir(), `n19-after-${process.pid}.js`); fs.writeFileSync(after, `const N19LANG = '${lg}';\n` + HELPERS + AFTER);
    const b = g7(size, '-', MAIN + '\n', { THEN: after }, lg), lines = b.stdout.trim().split('\n'); let R = null, R2 = null;
    try { R = JSON.parse(lines[0]); } catch { /* reported below */ } try { R2 = JSON.parse(lines.find(l => l.startsWith('after reload'))?.slice(13)); } catch { /* reported below */ }
    fs.rmSync(after, { force: true });
    ok(!!R, `${tag} browser run${R ? '' : ': ' + b.stdout.slice(0, 1200) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${tag} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
    for (const [label, RR] of [['', R], ['reload: ', R2]]) if (RR) { const bad = RR.filter(r => !r[0]), pass = RR.length - bad.length; for (const r of RR) if (!r[0] || process.env.VERBOSE || r[1].startsWith('NOTE') || /budget|draw calls|adds there/.test(r[1])) console.log(`  ${r[0] ? 'ok  ' : 'FAIL'} ${tag} ${label}${r[1]}`); ok(bad.length === 0, `${tag} ${label}${pass} of ${RR.length} checks`); }
    if (!R2) ok(false, `${tag} the check after the reload did not run`);
    if (!process.argv.includes('--no-shots')) for (const [k, body] of Object.entries(SETUP)) {
      if (lg === 'th' && !['palette-locked', 'sit-hammock'].includes(k)) continue; if (size === '390x844' && !['palette-locked', 'camp-all', 'sit-bench'].includes(k)) continue;
      const f = path.join(shotsDir, `${k}-${size}${lg === 'th' ? '-th' : ''}.png`), r = g7(size, f, body + '\nreturn 1;', {}, lg); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `shot ${path.basename(f)}${/errors: none/.test(r.stdout) ? '' : ' ' + r.stdout.slice(0, 300)}`);
    }
  }
  if (process.argv.includes('--all')) for (const [f, args] of [['n6Checks.mjs', ['--no-shots']], ['n17Checks.mjs', ['--no-shots']]]) {
    const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim().slice(0, 300)}`);
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0);
