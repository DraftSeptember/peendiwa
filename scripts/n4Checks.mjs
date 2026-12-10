// N4 checks: the journal and the map on the island.   node scripts/n4Checks.mjs [--no-shots] [--no-gi4]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5214 (and stopped again).
// 1 data: every zone of island.json is in docs/world/island_preview.svg (same rectangle)
// 2 JS <= 320 KB gzip · 3 gi4Checks ALL OK (it gets the same dev server)
// 4 in headless Edge at 1180x820 and 1920x1080: every visible button gives a visible result (walk, journal pages, a place, the Sent card, the boulder label, inspect, climb)
//   and can be hit (it is on screen and nothing lies over its centre) · the journal opens and closes with a click, with J and with Esc · the map page has every zone of island.json
//   where it is (within 2 m of the preview) · the labels do not overlap and stay inside the map, in EN and TH · the hat is where the hero stands · a sent route is filled · 0 page errors.
//   Shots go to docs/cards/shots-n4/.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const ROOT = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');
const root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const D = JSON.parse(read('src/data/island.json')), NB = JSON.parse(read('public/island/boulders.json')).boulders;   // N2: the problems on the Blender rocks are problems of the island too

// 1 data: the preview svg (written by gi1Check from island.json) has the same zone rectangles
const prev = {};
for (const m of read('docs/world/island_preview.svg').matchAll(/data-zone="(\w+)" x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"/g)) prev[m[1]] = [+m[2] + m[4] / 2, +m[3] + m[5] / 2];
ok(D.zones.every(z => prev[z.id] && Math.hypot(prev[z.id][0] - z.center[0], prev[z.id][1] - z.center[1]) < 0.5), `island_preview.svg has the ${D.zones.length} zones of island.json at their centres`);

// 2 the bundle
let server = null, url = process.env.G7URL;
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n4-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  // N1: the journal and the map are a lazy chunk: the limit is for the JS loaded at start (index.html's script and its static imports); the lazy chunks are printed beside it
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazyKb = gzk(js.filter(f => !startJs.has(f))), lazyN = js.filter(f => !startJs.has(f)).length;
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazyN} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazyN} (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}
if (!url) {
  const port = 5214; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
  await sleep(500);
}

// 4 the browser. `g` = __game. Returns [[ok, text], ...]. EXPECT: what the page must show (from island.json and the preview svg).
const EXPECT = { zones: D.zones.map(z => ({ id: z.id, en: z.name.en, th: z.name.th, at: prev[z.id] })), outline: D.outline, n: { trails: D.trails.filter(t => t.id !== 'crags-azure').length, rope: 1, stops: D.boatStops.length, views: D.viewpoints.filter(v => v.pos).length, pebbles: D.problems.length + D.routes.length + NB.length, all: D.problems.length + D.routes.length + NB.length, woods: D.problems.filter(p => p.zone === 'woods').length + NB.filter(b => b.zone === 'woods').length } };
const HELPERS = `
const w = ms => new Promise(r => setTimeout(r, ms)), res = [], ok = (c, m) => res.push([!!c, m]), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const shown = b => { for (let e = b; e && e !== document.documentElement; e = e.parentElement) if (getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const UI = document.getElementById('ui'), vis = () => [...$$('#ui button'), ...$$('body > button')].filter(shown);
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
const snap = () => hash(UI.innerHTML + '|' + g.modes.mode + '|' + g.journal.open + '|' + g.journal.sent + '|' + localStorage.getItem('peendiwa.v1') + '|' + document.documentElement.lang + '|' + [...$$('#ui > *')].map(e => e.style.display).join());
const name = b => (b.id || b.dataset.k || b.className.split(' ')[0]) + ' "' + (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 24) + '"';
const hit = b => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y); return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight && !!top && (b === top || b.contains(top)); };
const key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const JB = () => $('.jr-back'), jopen = () => g.journal.open && getComputedStyle(JB()).display !== 'none';
const openBook = async () => { if (!jopen()) { $('.wpeb').click(); await w(200); } };
const tab = async i => { let b = $('[data-k=tab-' + i + ']'); if (!b) { $('[data-k=back]').click(); await w(60); b = $('[data-k=tab-' + i + ']'); } b.click(); await w(60); };
const nav = async p => { await openBook(); if (p === 'map') await tab(0); else if (p === 'routes') await tab(1); else if (p === 'me') await tab(2); else { await tab(0); $('.mp-' + p.slice(5)).click(); } await w(120); };
const sv = await import('/src/core/save.js'), isl = (await import('/src/data/island.json')).default;
`;
const AUDIT = `
localStorage.clear(); g.goto('coast'); g.step(10); g.draw(); await w(100);
// walk: every visible button
{ const bs = vis(); ok(bs.length >= 1 && bs.some(b => /journal|สมุด/i.test(b.getAttribute('aria-label'))), 'walk: the journal pebble is there (' + bs.map(name).join(', ') + ')');
  for (const b of bs) { ok(hit(b), 'walk: ' + name(b) + ' can be hit'); const s0 = snap(); b.click(); await w(250); if (b.classList.contains('campeb')) { for (let i = 0; i < 60 && !g.photo?.on; i++) await w(50); ok(g.photo?.on && $('#photohud')?.style.display === 'block', 'walk: ' + name(b) + ' opens photo mode'); g.photo?.close(); await w(100); continue; }   // N14: the camera pebble (photo mode hides the HUD: closed again here)
    ok(snap() !== s0, 'walk: ' + name(b) + ' gives a visible result'); if (jopen()) { g.journal.hide(); await w(100); } const inv = $('.n9b'); if (inv?.style.display === 'flex') { inv.querySelector('.closex').click(); await w(100); } } }   // P2: N9's Gear pebble opens its panel: close it too, or it stays over the journal
// open and close: pebble, the close button, J, Esc, a tap outside the card
{ await openBook(); const c = $('.jr-back .jc').getBoundingClientRect(); ok(jopen() && g.modes.uiOpen && c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, 'journal opens with the pebble: the card is on screen (' + Math.round(c.width) + 'x' + Math.round(c.height) + ') and walking is blocked');
  const x = $('.jr-back .closex');   // P2: the journal's own: N9's inventory card (made first, in the same lazy chunk) is a .jc with a .closex too, and its hidden one came first
  ok(hit(x), 'close button can be hit'); x.click(); await w(150); ok(!jopen() && !g.modes.uiOpen, 'the close button closes it');
  key('KeyJ'); await w(150); ok(jopen(), 'J opens it'); key('KeyJ'); await w(150); ok(!jopen() && !g.modes.uiOpen, 'J closes it');
  await openBook(); key('Escape'); await w(150); ok(!jopen(), 'Esc closes it');
  await openBook(); JB().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await w(150); ok(!jopen(), 'a tap outside the card closes it'); }
// every page: every visible button hits and does something
const pages = ['map', 'routes', 'me', ...isl.zones.map(z => 'zone:' + z.id)];
for (const p of pages) {
  await nav(p); const n = vis().filter(b => JB().contains(b)).length; let done = 0;
  for (let i = 0; i < n; i++) {
    await nav(p); const b = vis().filter(q => JB().contains(q))[i]; if (!b) continue;
    const h = hit(b), s0 = snap(), cur = b.getAttribute('aria-current') === 'true'; b.click(); await w(120); const s1 = snap();
    ok(h && (cur || s1 !== s0), 'page ' + p + ': ' + name(b) + (h ? '' : ' CANNOT BE HIT') + (cur || s1 !== s0 ? ' ok' : ' did nothing')); done++;
    if (b.dataset.k === 'l') { await openBook(); const l = $('[data-k=l]'); if (l) { l.click(); await w(120); } }   // the language button: back to EN
  }
  ok(n > 0 && done === n, 'page ' + p + ': ' + done + ' buttons');
}
g.journal.hide(); await w(100);
// the "Sent" card (after a top-out): its two buttons
{ g.journal.showSent('easy'); await w(200); const bs = vis().filter(b => b.dataset.k === 'k' || b.dataset.k === 'j'); ok(g.journal.sent && bs.length === 2 && bs.every(hit), 'Sent card: 2 buttons that can be hit');
  bs[0].click(); await w(150); ok(!g.journal.sent && !g.modes.uiOpen, 'Sent card: "keep exploring" closes it');
  g.journal.showSent('easy'); await w(150); vis().find(b => b.dataset.k === 'j').click(); await w(200); ok(!g.journal.sent && jopen(), 'Sent card: "open journal" opens the journal'); g.journal.hide(); await w(100); }
// the boulder label, inspect and climb: each state's visible buttons; leaving by the back button
{ const back = async () => { for (let i = 0; i < 6 && g.modes.mode !== 'walk'; i++) { vis().find(q => /back/.test(q.id))?.click(); g.step(70); await w(120); } };
  g.goto('woods'); g.step(5); const b = g.spots.find(q => q.id === 'easy'); g.teleport(b.marker.x + 0.8, b.marker.z + 0.5, 0); g.step(20); await w(150);
  const bs = vis(), pill = bs.find(q => q.classList.contains('bub')); ok(pill && hit(pill), 'boulder label is a button that can be hit: ' + bs.map(name).join(', '));
  const look = bs.find(q => q.classList.contains('lookpill')); ok(look && hit(look), 'look label can be hit'); look?.click(); g.step(10); await w(200); ok(g.modes.mode === 'inspect', 'look label opens the inspect view (mode ' + g.modes.mode + ')'); await back(); g.step(20); await w(100);
  pill?.click(); g.step(40); await w(200); ok(g.modes.mode === 'climb', 'boulder label starts the climb (mode ' + g.modes.mode + ')');
  for (const q of vis()) { ok(hit(q), 'climb: ' + name(q) + ' can be hit'); const m0 = g.modes.mode, s0 = snap(); q.click(); g.step(70); await w(200); if (q.classList.contains('campeb')) { for (let i = 0; i < 60 && !g.photo?.on; i++) await w(50); ok(g.photo?.on && g.modes.mode === m0, 'climb: ' + name(q) + ' opens photo mode'); g.photo?.close(); g.step(2); await w(100); continue; }   // N14
    ok(g.modes.mode !== m0 || snap() !== s0, 'climb: ' + name(q) + ' gives a visible result (' + m0 + ' > ' + g.modes.mode + ')'); }
  await back(); ok(g.modes.mode === 'walk', 'back to walking from the climb');
  g.inspect.enter('easy'); g.step(5); await w(200); ok(g.modes.mode === 'inspect' && vis().length > 0, 'inspect: ' + vis().map(name).join(', '));
  for (const q of vis()) { ok(hit(q), 'inspect: ' + name(q) + ' can be hit'); const m0 = g.modes.mode, s0 = snap(); q.click(); g.step(70); await w(200); ok(g.modes.mode !== m0 || snap() !== s0, 'inspect: ' + name(q) + ' gives a visible result (' + m0 + ' > ' + g.modes.mode + ')'); await back(); if (g.modes.mode === 'walk') { g.inspect.enter('easy'); g.step(5); await w(150); } }
  await back(); g.step(10); ok(g.modes.mode === 'walk', 'walking again'); }
`;
const MAPCHECK = lang => `
{ await nav('map'); const wrap = $('.mapw'), svg = wrap.querySelector('svg'), vb = svg.viewBox.baseVal, wr = wrap.getBoundingClientRect(), L = ${JSON.stringify(lang)}, X = ${JSON.stringify(EXPECT)};
  const metre = (px, py) => [vb.x + (px - wr.left) / wr.width * vb.width, vb.y + (py - wr.top) / wr.height * vb.height];
  for (const z of X.zones) { const b = $('.mp-' + z.id); if (!b) { ok(false, L + ' map: zone ' + z.id + ' is missing'); continue; } const r = b.getBoundingClientRect(), [mx, mz] = metre(r.left + r.width / 2, r.top + r.height / 2), e = Math.hypot(mx - z.at[0], mz - z.at[1]);
    ok(e <= 2 && hit(b), L + ' map: ' + z.id + ' sits at (' + Math.round(mx) + ',' + Math.round(mz) + ') m, the preview has (' + z.at.map(Math.round) + '): ' + e.toFixed(1) + ' m off, can be hit');
    ok($('.mp-' + z.id + ' .mlb b').textContent === z[L], L + ' map: ' + z.id + ' is named "' + z[L] + '"'); }
  const lb = $$('.mlb').map(e => e.getBoundingClientRect()), bad = []; lb.forEach((a, i) => { if (a.left < wr.left - 1 || a.right > wr.right + 1 || a.top < wr.top - 1 || a.bottom > wr.bottom + 1) bad.push('out ' + i); lb.forEach((c, j) => { if (j > i && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) bad.push(i + '/' + j); }); });
  ok(lb.length === X.zones.length && bad.length === 0, L + ' map: ' + lb.length + ' name tags, none overlapping and all inside the map' + (bad.length ? ' (' + bad + ')' : ''));
  const ob = svg.querySelector('[data-coast]').getBBox(), xs = X.outline.map(p => p[0]), zs = X.outline.map(p => p[1]), d = Math.max(Math.abs(ob.x - Math.min(...xs)), Math.abs(ob.y - Math.min(...zs)), Math.abs(ob.x + ob.width - Math.max(...xs)), Math.abs(ob.y + ob.height - Math.max(...zs)));
  ok(d <= 4, L + ' map: the coastline is the island outline (box within ' + d.toFixed(1) + ' m)');
  const q = s => svg.querySelectorAll(s).length; ok(q('[data-trail]') === X.n.trails && q('[data-rope]') === X.n.rope && q('[data-stop]') === X.n.stops && q('[data-view]') === X.n.views && q('[data-peb]') === X.n.pebbles && q('[data-monolith]') === 1, L + ' map: ' + [q('[data-trail]') + ' trails', q('[data-rope]') + ' rope', q('[data-stop]') + ' boat stops', q('[data-view]') + ' viewpoints', q('[data-peb]') + ' pebbles', q('[data-monolith]') + ' Monolith'].join(', '));
  const h = $('.youhere'); ok(!!h, L + ' map: a "you are here" hat'); if (h) { const [hx, hz] = h.dataset.at.split(',').map(Number); ok(Math.hypot(hx - g.hero.s.x, hz - g.hero.s.z) < 1.5, L + ' map: the hat is at (' + hx + ',' + hz + '), the hero at (' + g.hero.s.x.toFixed(0) + ',' + g.hero.s.z.toFixed(0) + ')'); }
}`;
const MAIN = AUDIT + `
// the map, EN then TH, with the hero in the coast and again in the woods
for (const where of ['coast', 'woods']) { g.goto(where); g.step(10); await nav('map'); ${MAPCHECK('en')}
  const l = $('[data-k=l]'); l.click(); await w(200); ok(document.documentElement.lang === 'th' && $('[data-k=tab-0]').textContent === 'แผนที่', 'TH: the journal is in Thai'); ${MAPCHECK('th')}
  $('[data-k=l]').click(); await w(200); ok(document.documentElement.lang === 'en', 'EN again'); g.journal.hide(); await w(100); }
// a sent route is filled (round for a boulder, square for a lead route), the others are not
{ sv.recordTick('easy'); sv.recordTick('c1'); await nav('map'); const on = $$('[data-peb][data-on="1"]').map(e => e.dataset.peb), f = id => $('[data-peb=' + id + ']').getAttribute('fill');
  ok(on.length === 2 && on.includes('easy') && on.includes('c1') && f('easy') === '#a94722' && f('c1') === '#a94722' && f('hard') === '#fffaec', 'a ticked route is filled on the map: ' + on + ' (easy ' + f('easy') + ', c1 ' + f('c1') + ', hard ' + f('hard') + ')');
  ok($('.mp-woods small').textContent === '1/' + ${EXPECT.n.woods} && $('.mp-crags small').textContent === '1/6' && $('.sub').textContent.includes('2 of ' + ${EXPECT.n.all}), 'the zone tags and the tally count them: woods ' + $('.mp-woods small').textContent + ', crags ' + $('.mp-crags small').textContent + ', ' + $('.sub').textContent.slice(0, 40));
  await nav('routes'); const rows = $$('.row'); ok(rows.length === ${EXPECT.n.all} && rows.filter(r => r.querySelector('.box path[stroke="#a94722"]')).length === 2, 'Routes page: ' + rows.length + ' routes, ' + rows.filter(r => r.querySelector('.box path[stroke="#a94722"]')).length + ' ticked, grades ' + rows.map(r => r.querySelector('.gr').textContent.split(' ')[0]).join(' '));
  await nav('zone:wallbase'); ok(/3 pitches/.test($('.zl').textContent), 'Monolith Foot page lists the three pitches'); g.journal.hide(); await w(100); }
localStorage.clear(); return res;`;
// shots: the state each picture needs, then the page is photographed by g7Shot
const SHOTS = {
  'map-en': `g.goto('woods'); g.step(5); sv.recordTick('easy'); sv.recordTick('c1'); await nav('map'); return 1;`,
  'map-th': `g.goto('camp'); g.step(5); await nav('map'); $('[data-k=l]').click(); await w(300); return 1;`,
  'zone-crags': `sv.recordTick('c1'); sv.recordTick('lead1'); await nav('zone:crags'); return 1;`,
  'routes': `sv.recordTick('easy'); sv.recordTick('mid'); await nav('routes'); return 1;`,
  'climber': `await nav('me'); return 1;`,
  'zone-wallbase': `await nav('zone:wallbase'); return 1;`,
};
const PHONE_TABS = String.raw`if ('__LANG__' === 'th') (await import('/src/data/lang.js')).setLang('th');
g.journal.show(); for (let i = 0; i < 50 && !document.querySelector('.tabs button'); i++) await new Promise(r => setTimeout(r, 100));
const R = e => e.getBoundingClientRect(), ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, out = [];
for (let i = 0; i < 6; i++) {
  document.querySelectorAll('.tabs button')[i].click(); await new Promise(r => setTimeout(r, 400));
  const nav = document.querySelector('.tabs'), card = nav.closest('.jc'), cr = R(card), x = card.querySelector('.closex'), bs = [...nav.querySelectorAll('button')], bad = [];
  if (bs.length !== 6) bad.push(bs.length + ' tabs');
  for (const q of bs) { const r = R(q); if (q.scrollWidth > q.clientWidth + 1 || q.scrollHeight > q.clientHeight + 1) bad.push('clipped ' + q.textContent); if (r.right > cr.right - 1 || r.left < cr.left + 1) bad.push('outside ' + q.textContent); if (r.height < 43) bad.push('short ' + q.textContent); if (x && ov(r, R(x))) bad.push('under the close button ' + q.textContent); }
  for (let a = 0; a < bs.length; a++) for (let c = a + 1; c < bs.length; c++) if (ov(R(bs[a]), R(bs[c]))) bad.push('overlap ' + bs[a].textContent + ' / ' + bs[c].textContent);
  const scrollers = [...card.querySelectorAll('*')].filter(e => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && /auto|scroll|hidden/.test(getComputedStyle(e).overflowX)).slice(0, 3).map(e => (e.className?.baseVal ?? e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth);
  out.push({ rows: new Set(bs.map(q => Math.round(R(q).top))).size, bad, scrollers, doc: document.documentElement.scrollWidth });
}
return out;`;
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n4'); fs.mkdirSync(shotsDir, { recursive: true });
const g7 = (size, out, body) => {
  const tmp = path.join(os.tmpdir(), `n4-body-${process.pid}.js`); fs.writeFileSync(tmp, HELPERS + body);
  const r = run(['scripts/g7Shot.mjs', size, out, tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '300' } }); fs.rmSync(tmp, { force: true }); return r;
};
try {
  for (const size of ['1180x820', '1920x1080']) {
    const b = g7(size, '-', MAIN), lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
    if (R) { const bad = R.filter(r => !r[0]), pass = R.length - bad.length; for (const r of R) if (!r[0] || process.env.VERBOSE) console.log(`  ${r[0] ? 'ok  ' : 'FAIL'} ${size} ${r[1]}`); ok(bad.length === 0, `${size}: ${pass} of ${R.length} checks`); }
    if (!process.argv.includes('--no-shots')) for (const [k, body] of Object.entries(SHOTS)) { const f = path.join(shotsDir, `${k}-${size}.png`), r = g7(size, f, body); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `${size} shot ${k}`); }
  }
  if (!process.argv.includes('--no-shots')) for (const k of ['map-en', 'zone-crags']) { const f = path.join(shotsDir, `${k}-390x844.png`), r = g7('390x844', f, SHOTS[k]); ok(fs.existsSync(f) && /errors: none/.test(r.stdout), `390x844 (phone) shot ${k}`); }
  // P3: the journal's six tabs on a phone (390x844), EN and TH: every tab page keeps all six buttons whole (no clipped label, inside the card, >= 44 px tall,
  // clear of each other and of the close button) and nothing in the journal is wider than the screen
  for (const L of ['en', 'th']) {
    const r = g7('390x844', '-', PHONE_TABS.replace('__LANG__', L)), lines = r.stdout.trim().split('\n'); let T = null; try { T = JSON.parse(lines[0]); } catch { /* below */ }
    ok(!!T && T.length === 6 && T.every(p => !p.bad.length && p.doc <= 390 && !p.scrollers.length) && /errors: none/.test(r.stdout),
      `390x844 ${L}: the six journal tabs fit on every tab page (${T ? T.map(p => `${p.rows} rows${p.bad.length ? ' ' + p.bad.join('; ') : ''}${p.scrollers.length ? ' wide ' + p.scrollers.join('; ') : ''}`).join(' · ') : r.stdout.slice(0, 400)})`);
  }
  if (!process.argv.includes('--no-gi4')) { const r = run(['scripts/gi4Checks.mjs', '--no-shots'], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), 'gi4Checks: ' + (r.stdout.trim().split('\n').pop() || r.stderr).trim()); if (r.status) console.log(r.stdout.split('\n').filter(l => /FAIL/.test(l)).join('\n')); }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
