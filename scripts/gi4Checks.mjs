// G-I4: the layout of src/data/island.json from the Blender markers (public/island/markers.json, the M_<id> empties of island_world.blend's 09_Markers).
// layoutFromMarkers(old island.json, markers.json) -> the new island.json object: every position, size and height that the markers give, the rest kept.
// node scripts/gi4Checks.mjs --write  applies it; the checks compare the file with it (the layout is measured in Blender, not typed in).
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
const P2 = p => [p[0], p[2]], r1 = x => Math.round(x * 10) / 10;

export function layoutFromMarkers(old, mk) {
  const M = mk.markers, D = structuredClone(old), at = k => { if (!M[k]) throw new Error('markers.json: no M_' + k); return P2(M[k].pos); }, has = k => !!M[k];
  D.outline = mk.outline;
  const mono = M.monolith, monoTop = Math.max(...Object.entries(mk.objects).filter(([k]) => k.startsWith('Monolith_')).map(([, o]) => o.max[1]));
  for (const f of D.landforms) if (f.kind === 'monolith') Object.assign(f, { center: P2(mono.pos), rx: mono.size[0] / 2, rz: mono.size[1] / 2, baseY: r1(mono.pos[1]), topY: r1(monoTop) });
  for (const z of D.zones) {
    if (z.own) continue;   // N6: My Camp is the player's own zone: its layout is in island.json, not in the Blender markers
    const zm = M['zone_' + z.id]; z.center = P2(zm.pos); z.size = zm.size;
    z.spawn.pos = at('spawn_' + z.id);
    if (!(z.water && z.groundY <= 0)) z.groundY = r1(M['spawn_' + z.id].pos[1]);
    if (z.rest && has('rest_' + z.id)) z.rest.pos = at('rest_' + z.id);
    if (z.rest?.board) { z.rest.board = at('rest_camp_board'); z.rest.shop = at('rest_camp_shop'); }
  }
  const zone = id => D.zones.find(z => z.id === id), wb = zone('wallbase').groundY, top = zone('summit').groundY;
  // three pitches (design 2): the wall foot -> the lower portaledge (Portaledges' lowest deck) -> 150 m -> the summit
  const ledge = r1(mk.objects.Portaledges.min[1]), cuts = [wb, ledge, 150, top], after = ['portaledge', 'ledge', 'summit'];
  D.pitches = after.map((a, i) => ({ id: 'pitch' + (i + 1), index: i + 1, base: cuts[i], length: r1(cuts[i + 1] - cuts[i]), after: a }));
  D.pitches.at(-1).length = +(top - D.pitches.at(-1).base).toFixed(6);
  for (let i = 1; i < D.pitches.length; i++) D.pitches[i].base = +(D.pitches[i - 1].base + D.pitches[i - 1].length).toFixed(6);
  D.pitches.at(-1).length = +(top - D.pitches.at(-1).base).toFixed(6);
  D.pitchFace = { center: P2(M.pitchface.pos), width: M.pitchface.size[0] };
  for (const c of D.cliffs) if (has('cliff_' + c.id)) { c.pos = at('cliff_' + c.id); c.yaw = M['cliff_' + c.id].yaw ?? 0; }   // (G-I3b2: the Azure cliffs azure-a..d are placed in island.json, not in Blender)
  D.problems = ['easy', 'mid', 'hard', 'lead1'].map(id => ({ id, zone: id === 'lead1' ? 'crags' : 'woods', pos: at('problem_' + id), ...(M['problem_' + id].yaw !== undefined && { yaw: +(M['problem_' + id].yaw * Math.PI / 180).toFixed(4) }) }));
  D.boatStops = D.boatStops.map(b => ({ ...b, id: b.id, pos: at('boat_' + b.id) }));
  const stop = zid => D.boatStops.find(b => b.zone === zid).pos;
  // links: trail and rappel ends from the markers, boats at the stops, the climb chain rebuilt for three pitches
  const keep = D.links.filter(l => l.kind !== 'climb');
  for (const l of keep) {
    if (l.own) continue;   // N6: the trail stub to My Camp
    if (l.kind === 'boat') { l.a.pos = stop(l.a.zone); l.b.pos = stop(l.b.zone); continue; }
    l.a.pos = at(`link_${l.id}_a`); l.b.pos = at(`link_${l.id}_b`);
  }
  const climb = [{ id: 'wallbase-pitch1', kind: 'climb', a: { zone: 'wallbase', pos: at('link_wallbase-pitch1_a') }, b: { zone: 'pitch1' }, oneWay: false, unlock: 'always' }];
  for (let i = 1; i < D.pitches.length; i++) climb.push({ id: `pitch${i}-pitch${i + 1}`, kind: 'climb', a: { zone: 'pitch' + i }, b: { zone: 'pitch' + (i + 1) }, oneWay: false, unlock: 'always' });
  climb.push({ id: `pitch${D.pitches.length}-summit`, kind: 'climb', a: { zone: 'pitch' + D.pitches.length }, b: { zone: 'summit', pos: at(`link_pitch${D.pitches.length}-summit_b`) }, oneWay: false, unlock: 'always' });
  D.links = [...keep, ...climb];
  D.shortcuts = [
    { id: 'rope-crags-top', top: { zone: 'crags', pos: at('short_rope-crags-top_top') }, bottom: { zone: 'crags', pos: at('short_rope-crags-top_bottom') }, unlock: 'reached:crags-top' },
    { id: 'rope-p1', top: { zone: 'pitch1' }, bottom: { zone: 'wallbase', pos: at('short_rope-p1_bottom') }, unlock: 'reached:pitch1' },
    { id: 'rope-summit', top: { zone: 'summit', pos: at('short_rope-summit_top') }, bottom: { zone: 'wallbase', pos: at('short_rope-summit_bottom') }, unlock: 'reached:summit' },
  ];
  D.viewpoints = [
    { id: 'coast-rock', zone: 'coast', pos: at('view_coast-rock'), reveals: ['coast', 'camp', 'woods'] },
    { id: 'crags-top', zone: 'crags', pos: at('view_crags-top'), reveals: ['crags', 'woods', 'wallbase'] },
    { id: 'portaledge-p1', zone: 'pitch1', reveals: ['coast', 'camp', 'woods', 'crags', 'wallbase'] },
    { id: 'summit', zone: 'summit', pos: at('view_summit'), reveals: ['*'] },
    { id: 'boat-east', zone: 'azure', pos: at('view_boat-east'), reveals: ['azure'] },
  ];
  // trails: link end, the trail_<id>_<n> markers in order, link end (the rappel is drawn straight)
  D.trails = D.links.filter(l => l.kind === 'trail' || l.kind === 'rappel').map(l => {
    const mid = Object.keys(M).filter(k => k.startsWith(`trail_${l.id}_`)).sort((a, b) => +a.split('_').pop() - +b.split('_').pop()).map(at);
    return { id: l.id, points: [l.a.pos, ...mid, l.b.pos] };
  });
  return D;
}

// island.json as text: one line per zone, link, cliff, route ... (the file stays readable and diffs stay small)
export function formatIsland(D) {
  const one = o => JSON.stringify(o).replace(/,(?=["{[\-\d])/g, ', ').replace(/":/g, '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
  const out = [];
  for (const [k, v] of Object.entries(D)) {
    if (v === undefined) continue;
    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && !Array.isArray(v[0])) out.push(`  "${k}": [\n${v.map(x => '    ' + one(x)).join(',\n')}\n  ]`);
    else out.push(`  "${k}": ${typeof v === 'object' && v && !Array.isArray(v) ? one(v) : JSON.stringify(v).replace(/,(?=["{[\-\d])/g, ', ')}`);
  }
  return '{\n' + out.join(',\n') + '\n}\n';
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
import fs from 'node:fs';
const ROOT = new URL('..', import.meta.url), read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');
if (process.argv.includes('--write')) {
  const D = layoutFromMarkers(JSON.parse(read('src/data/island.json')), JSON.parse(read('public/island/markers.json')));
  fs.writeFileSync(new URL('src/data/island.json', ROOT), formatIsland(D)); console.log('island.json written from markers.json'); process.exit(0);
}

// ---- the checks: node scripts/gi4Checks.mjs [--no-shots]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5199 (and stopped again).
// 1 data: public/island <= 2 MB, height <= 250 KB, backdrop <= 10k tris, props <= 8000 tris, every near tree kit <= 300 tris; island.json = layoutFromMarkers(markers.json)
// 2 gi1Check, gi2Check ALL OK · 3 JS <= 320 KB gzip · 4 in headless Edge at 1180x820 and 1920x1080: first load <= 3 s, zone move <= 1 s, every zone <= 100 calls and
//   <= 120k tris (shadows included) at its spawn, centre and 4 corners x 8 headings, every trail walked both ways, 0 page errors; the shots (each spawn, heroView,
//   and heroView next to blender/island_world_hero.png) go to docs/cards/shots-gi4/.
const { spawn, spawnSync } = await import('node:child_process'), { createRequire } = await import('node:module'), os = await import('node:os'), path = await import('node:path'), zlib = await import('node:zlib');
const { readBackdrop, readKits, readProps, readTrees } = await import('../src/world/island.js');
const root = path.resolve(new URL('.', ROOT).pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);

// 1 data
{
  const dir = path.join(root, 'public', 'island'), files = fs.readdirSync(dir), size = f => fs.statSync(path.join(dir, f)).size, bin = f => ab(fs.readFileSync(path.join(dir, f + '.bin')));
  const total = files.reduce((a, f) => a + size(f), 0);
  ok(total <= 2 * 1024 * 1024 && size('height.bin') <= 250 * 1024, `public/island ${(total / 1024).toFixed(0)} KB (max 2048): ${files.map(f => `${f} ${(size(f) / 1024).toFixed(0)}`).join(', ')} · height ${(size('height.bin') / 1024).toFixed(0)} KB (max 250)`);
  const { setIslandData, buildBackdropGeometry } = await import('../src/world/islandBackdrop.js');
  setIslandData({ height: bin('height'), backdrop: bin('backdrop') });
  const BK = readBackdrop(bin('backdrop')), st = buildBackdropGeometry(JSON.parse(read('src/data/island.json'))).stats;
  ok(st.backdrop <= 10000, `backdrop.bin ${st.backdrop} tris (terrain ${st.terrain}, Monolith ${st.monolith}, rocks ${st.rocks}; max 10000), ${BK.feet.length} rock feet`);
  const props = readProps(bin('props')), det = p => p.name.startsWith('Det_'), pt = props.filter(p => !det(p)).reduce((a, p) => a + p.block.tris, 0), dt = props.filter(det).reduce((a, p) => a + p.block.tris, 0);
  ok(pt <= 8000 && dt <= 4000, `props.bin ${props.length} groups, ${pt} tris drawn from afar (max 8000) + ${dt} tris of near-only Det_ details (max 4000)`);
  const kits = readKits(bin('kits')), trees = readTrees(bin('trees')), big = kits.filter(k => k.near.tris > 300);
  ok(big.length === 0, `kits.bin ${kits.length} kinds, near ${Math.min(...kits.map(k => k.near.tris))}..${Math.max(...kits.map(k => k.near.tris))} tris (max 300), far ${Math.max(...kits.map(k => k.far.tris))}; trees.bin ${trees.length} trees`);
  const D = read('src/data/island.json'), L = formatIsland(layoutFromMarkers(JSON.parse(D), JSON.parse(read('public/island/markers.json'))));
  ok(D === L, `island.json is the layout of markers.json (${Object.keys(JSON.parse(read('public/island/markers.json')).markers).length} markers)${D === L ? '' : ': run node scripts/gi4Checks.mjs --write'}`);
  const { createHash } = await import('node:crypto');
  console.log('     sha1 ' + files.map(f => `${f} ${createHash('sha1').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 12)}`).join(' · '));
}

// 2 + 3 the old checks and the bundle
for (const f of ['gi1Check.mjs', 'gi2Check.mjs']) { const r = run([`scripts/${f}`]); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim()}`); }
{
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'gi4-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  // N1: the journal and the map are a lazy chunk: the limit is for the JS loaded at start (index.html's script and its static imports); the lazy chunks are printed beside it
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazyKb = gzk(js.filter(f => !startJs.has(f))), lazyN = js.filter(f => !startJs.has(f)).length;
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazyN} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazyN} (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 4 the game in headless Edge. The body returns the numbers and the shots as PNG data URLs (the canvas right after a draw: the world, not the HTML HUD).
const BODY = `
const step = n => g.step(n, 1 / 60), R = { firstLoadMs: g.firstLoadMs, dataMs: g.dataMs, zones: {}, trails: [], shots: {} }, cv = g.renderer.domElement;
const shot = () => { const r = g.renderer; r.info.reset(); r.render(g.scene, g.camera); return [r.info.render.triangles, r.info.render.calls]; };
const ids = [...g.zones.keys()];
for (const id of ids) {
  const t0 = performance.now(); g.goto(id); g.draw(); const ms = Math.round(performance.now() - t0);
  const Z = g.zones.get(id), r = Z.z.rect; let tris = 0, calls = 0, at = null;
  const pts = [Z.z.spawn.pos, [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], [r[0] + 3, r[1] + 3], [r[2] - 3, r[3] - 3], [r[0] + 3, r[3] - 3], [r[2] - 3, r[1] + 3]];
  for (const [x, z] of pts) for (let k = 0; k < 8; k++) { g.teleport(x, z, 0); g.cam.st.yaw = k / 8 * Math.PI * 2; step(15); const [t, c] = shot(); if (t > tris) { tris = t; at = [x, z, k]; } calls = Math.max(calls, c); }
  R.zones[id] = { ms, tris, calls, at, trees: Z.trees.count, treeTris: Z.trees.tris };
  g.goto(id); step(90); g.draw(); R.shots['spawn-' + id] = cv.toDataURL('image/png');
}
const isl = (await import('/src/data/island.json')).default;
// N1: the island is open, there is no gate: a trail is walked on foot along its markers from one link end to the other, and the hero ends up in the other zone with no fade
const veil = document.getElementById('gatefade'), cross = (from, pos, to, pts) => { g.goto(from); step(5); g.teleport(pos[0], pos[1], 0); g.stream(); let fade = 0, stuck = false; const mv = { x: 0, y: 0, mag: 1, run: true }; for (const [tx, tz] of pts) { let f = 0; for (; f < 60 * 60; f++) { const s = g.hero.s, dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz); if (d < 1) break; mv.y = dz / d; mv.x = -dx / d; g.hero.update(1 / 60, mv, 0); g.stream(); if (veil) fade = Math.max(fade, +veil.style.opacity || 0); } if (f >= 60 * 60) { stuck = true; break; } } step(5); return !stuck && fade === 0 && g.here === to && g.trip.phase === 'idle'; };
for (const L of isl.links.filter(l => l.kind === 'trail')) { const T = isl.trails.find(t => t.id === L.id).points; R.trails.push({ id: L.id, ab: cross(L.a.zone, L.a.pos, L.b.zone, [...T, L.b.pos]), ba: cross(L.b.zone, L.b.pos, L.a.zone, [...T].reverse().concat([L.a.pos])) }); }
g.heroView(true); step(5); g.draw(); const hero = cv.toDataURL('image/png'); R.shots.heroView = hero;
if (HERO) {
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const [a, b] = await Promise.all([load(HERO), load(hero)]), W = 960, H = Math.round(W * a.height / a.width), c = document.createElement('canvas'); c.width = W * 2 + 8; c.height = H + 34;
  const x = c.getContext('2d'); x.fillStyle = '#1b1f24'; x.fillRect(0, 0, c.width, c.height); x.drawImage(a, 0, 0, W, H); x.drawImage(b, W + 8, 0, W, Math.round(W * b.height / b.width));
  x.fillStyle = '#e8e8e8'; x.font = '16px sans-serif'; x.fillText('Blender: blender/island_world_hero.png (Cam_Hero)', 10, H + 23); x.fillText('Game: __game.heroView()', W + 18, H + 23);
  R.shots['heroView-side-by-side'] = c.toDataURL('image/png');
}
g.heroView(false);
return R;`;
let server = null, url = process.env.G7URL;
if (!url) {
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), port = 5199;
  await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
  await sleep(500);
}
const heroPng = ['blender/island_world_hero.png', '../../../blender/island_world_hero.png'].map(p => path.join(root, p)).find(p => fs.existsSync(p));   // the owner's render (a worktree has it in the main checkout)
const shotsDir = path.join(root, 'docs', 'cards', 'shots-gi4'); fs.mkdirSync(shotsDir, { recursive: true });
try {
  for (const size of ['1180x820', '1920x1080']) {
    const tmp = path.join(os.tmpdir(), `gi4-body-${process.pid}.js`), side = size === '1920x1080' && heroPng && !process.argv.includes('--no-shots');
    fs.writeFileSync(tmp, `const HERO = ${side ? JSON.stringify('data:image/png;base64,' + fs.readFileSync(heroPng).toString('base64')) : 'null'};\n` + BODY);
    const b = run(['scripts/g7Shot.mjs', size, '-', tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '400' } }); fs.rmSync(tmp, { force: true });
    const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 600) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
    if (!R) continue;
    ok(R.firstLoadMs <= 3000, `${size} first load ${R.firstLoadMs} ms (island files ready at ${R.dataMs} ms; max 3000)`);
    for (const [id, z] of Object.entries(R.zones)) ok(z.ms <= 1000 && z.calls <= 100 && z.tris <= 120000, `${size} ${id}: move ${z.ms} ms (max 1000), ${z.calls} calls (max 100), ${(z.tris / 1000).toFixed(1)}k tris (max 120k, at ${z.at.slice(0, 2).map(Math.round)} heading ${z.at[2]}/8), ${z.trees} near trees ${(z.treeTris / 1000).toFixed(1)}k`);
    ok(R.trails.length > 0 && R.trails.every(t => t.ab && t.ba), `${size} every trail walked both ways: ${R.trails.map(t => `${t.id} ${t.ab && t.ba ? 'ok' : 'FAIL'}`).join(', ')}`);
    if (!process.argv.includes('--no-shots')) for (const [k, d] of Object.entries(R.shots)) fs.writeFileSync(path.join(shotsDir, `${k}-${size}.png`.replace('-side-by-side-1920x1080', '-side-by-side')), Buffer.from(d.split(',')[1], 'base64'));
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
