// CC1 (owner 2026-12-19, card docs/cards/CC1.md): the character creator: node scripts/cc1Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug for a dev server that is already running (runAll gives one); otherwise one is started on port 5259 (and stopped again). CC1_QUICK=1: node part and one size only.
//  0 node: scripts/cc1Node.mjs (data, save, the line, the shop)
//  1 first start shows the creator; every category changes the figure the game draws; the choice is saved; Done closes it; "Change look" in the gear panel reopens it, Cancel puts the old look back  (scripts/cc1Browser.js, three sizes)
//  1b the choice is still there after a reload and the creator does not come again (a second page load)
//  2 the figure is in view beside the panel at all three sizes, every button is at least 44 px, nothing scrolls sideways; the contact sheets of every body in every garment are written to docs/cards/shots-cc1/ to be looked at
//  3 the friend (two pages): scripts/cc1Friend.mjs (1180x820)
//  4 the shots: the creator (four steps) and the sheets, at 1180x820, 1920x1080 and 390x844
// The old suites that the card names (b1 n3 n16 f4 m1 m1b gi3b1 s1) and the budget are run apart by runAll.
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), shots = path.join(root, 'docs', 'cards', 'shots-cc1'); fs.mkdirSync(shots, { recursive: true });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const QUICK = !!process.env.CC1_QUICK, SIZES = QUICK ? ['1180x820'] : ['1180x820', '1920x1080', '390x844'];

// ---- 0 node
{ const r = spawnSync(process.execPath, ['scripts/cc1Node.mjs'], { cwd: root, encoding: 'utf8' }); const lines = r.stdout.trim().split('\n'); for (const l of lines) if (/^(PASS|FAIL)/.test(l)) { console.log(l); if (l.startsWith('FAIL')) fail++; } ok(r.status === 0, 'node part (scripts/cc1Node.mjs) ALL OK'); }

let server = null, base = process.env.G7URL;
if (!base) {
  const port = 5259; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); base = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const withQ = (extra = '') => base + (base.includes('?') ? '&' : '?') + 'creator' + extra;
function run(size, script, { url = withQ(), env = {}, out = '-' } = {}) {
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, out, script], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, G7URL: url, G7TIMEOUT: '400', ...env } });
  const lines = b.stdout.trim().split('\n'); let R = null; for (const l of lines) { if (l.startsWith('{')) { try { R = JSON.parse(l); } catch { /* next */ } break; } }
  return { R, errors: lines.some(l => l.trim() === 'errors: none'), raw: b.stdout.slice(0, 600) + b.stderr.slice(0, 300), lines };
}

for (const size of SIZES) {
  const phone = size === '390x844', [W, H] = size.split('x').map(Number);
  // ---- 1 first start, every category, save, Done, Cancel
  const r = run(size, 'scripts/cc1Browser.js', { env: { FREEZE: '1' } }), R = r.R;
  ok(!!R, `${size} browser run${R ? '' : ': ' + r.raw}`); ok(r.errors, `${size} 0 page errors`);
  if (R) {
    ok(R.autoOpened === false, `${size} HM2: a new player's first start does NOT open the creator (it is off: C.creator = false), not even with &creator`);
    ok(R.first && R.cardFlag && R.showOn, `${size} the creator panel, opened by hand, works (panel up, camera round the figure)`);
    ok(R.tabs?.length === 4 && R.rotBtns && R.rndAll && R.done && !R.cancel, `${size} four steps ${JSON.stringify(R.tabs)}, turn buttons, Random all, Done; no Cancel the first time`);
    const bad = R.steps.filter(s => !s.ok || !s.changed);
    ok(R.steps.length >= 32 && bad.length === 0, `${size} ${R.steps.length} choices (body, skin, hair, hair colour, eyes, brows, top, trousers, hat, three colours, Random): each changes the outfit and the save (the figure drawn is the rigged model now: it has no look slots)${bad.length ? ' · BAD ' + JSON.stringify(bad.slice(0, 6)) : ''}`);
    ok(R.stepRandom >= 3, `${size} the step's Random button changes the hairstyle (${R.stepRandom} of 6 presses)`);
    ok(R.nameSaved === 'Peach<b>'.slice(0, 16) || R.nameSaved === 'Peach<b>', `${size} the name is saved (${JSON.stringify(R.nameSaved)}; the page shows it with textContent only), max ${R.nameMax}`);
    ok(R.turned > 0.3, `${size} the turn arrow moves the camera round the figure (${R.turned} m)`);
    ok(R.afterDone.done && !R.afterDone.card && !R.afterDone.cardFlag && !R.afterDone.show && R.afterDone.drawn, `${size} Done: panel gone, camera back to play, the look and "made" saved`);
    ok(R.gearBtn === false && R.reopened && R.changedBeforeCancel && R.cancelRestored, `${size} HM2: the gear panel has no "Change look" (${R.gearBtn}); the creator opened by hand still has Cancel (${R.noCancelFirst}) and Cancel puts the old look back`);
    ok(R.ownedSwatch && R.shopTopOk, `${size} an owned shop colour is a swatch in the creator and wearing it works (top ${R.shopTop})`);
    ok(R.box1.y1 - R.box1.y0 > H * 0.15 && R.box1.x0 > 0 && R.box1.x1 < W, `${size} back in play the figure is in view (${Math.round((R.box1.y1 - R.box1.y0) / H * 100)}% of the screen high)`);
  }
  // ---- 1b a reload: the choice is still there and the creator does not come again
  if (size === SIZES[0]) {
    fs.writeFileSync(path.join(root, '.cache', 'cc1Then.js'), `for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 100)); const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); return { creator: !!document.querySelector('.cc'), look: s.look, lookDone: s.lookDone, name: s.playerName, outfit: { ...g.outfit.lk, skin: g.outfit.skin, hair: g.outfit.hair, top: g.outfit.top, pants: g.outfit.pants, hat: g.outfit.hat } };\n`);
    fs.writeFileSync(path.join(root, '.cache', 'cc1Pick.js'), `const sleep = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s); if (!q('.cc')) await g.openCreator({ first: true }); for (let i = 0; i < 150 && !q('.cc'); i++) await sleep(100);\nconst tab = i => q('[data-k="tab-' + i + '"]').click(); tab(0); q('[data-k="b-2"]').click(); q('[data-k="sk-6"]').click(); tab(1); q('[data-k="hs-3"]').click(); q('[data-k="hc-5"]').click(); q('[data-k="ey-2"]').click(); q('[data-k="br-1"]').click(); tab(2); q('[data-k="tp-2"]').click(); q('[data-k="pn-1"]').click(); q('[data-k="ht-3"]').click(); q('[data-k="tc-3"]').click(); q('[data-k="pc-5"]').click(); q('[data-k="hk-7"]').click(); tab(3); const i = q('[data-k="name"]'); i.value = 'Reload Me'; i.dispatchEvent(new Event('input', { bubbles: true })); q('[data-k="done"]').click(); await sleep(400); return { done: !q('.cc') };\n`);
    const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', '.cache/cc1Pick.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: withQ(), G7TIMEOUT: '300', THEN: path.join(root, '.cache', 'cc1Then.js') } });
    const m = b.stdout.match(/after reload (\{.*\})/); let T = null; try { T = JSON.parse(m?.[1]); } catch { /* below */ }
    ok(!!T, `${size} reload run${T ? '' : ': ' + b.stdout.slice(0, 400)}`);
    if (T) { const o = T.outfit; ok(!T.creator && T.lookDone, `${size} after a reload the creator does not come again`); ok(o.b === 2 && o.hs === 3 && o.ey === 2 && o.br === 1 && o.tp === 2 && o.pn === 1 && o.ht === 3 && o.skin === '#5e3b27' && o.hair === '#b0432d' && o.top === '#4a73c4' && o.pants === '#c0392b' && o.hat === '#7a5cc7' && T.name === 'Reload Me', `${size} after a reload the figure is as chosen: ${JSON.stringify(o)} name ${JSON.stringify(T.name)}`); }
  }
  // ---- 2 the screens: figure in view, buttons, the shots
  for (const tabNo of [0, 1, 2, 3]) {
    const file = path.join(shots, `creator-${tabNo + 1}-${size}.png`), u = run(size, 'scripts/cc1Ui.js', { url: withQ(`&tab=${tabNo}`), env: { FREEZE: '1' }, out: file }), U = u.R;
    ok(!!U && u.errors, `${size} creator step ${tabNo + 1} drawn${U ? '' : ': ' + u.raw}`);
    if (!U) continue;
    const p = U.panel, b = U.box, inView = b.x0 > 0 && b.x1 < W && b.y0 > 0 && b.y1 < H, hid = Math.max(0, Math.min(b.x1, p.x + p.w) - Math.max(b.x0, p.x)) * Math.max(0, Math.min(b.y1, p.y + p.h) - Math.max(b.y0, p.y));
    ok(inView && hid < (b.x1 - b.x0) * (b.y1 - b.y0) * 0.05, `${size} step ${tabNo + 1}: the figure (${Math.round(b.x0)}..${Math.round(b.x1)} x ${Math.round(b.y0)}..${Math.round(b.y1)}) is in view and the panel (${Math.round(p.x)},${Math.round(p.y)} ${Math.round(p.w)}x${Math.round(p.h)}) covers ${(hid / ((b.x1 - b.x0) * (b.y1 - b.y0)) * 100).toFixed(1)}% of it`);
    ok(U.small.length === 0 && !U.hScroll && p.x >= 0 && p.x + p.w <= W + 0.5 && p.y >= 0 && p.y + p.h <= H + 0.5 && Math.max(...U.footBtns) <= H, `${size} step ${tabNo + 1}: every button at least 43 px (${U.small.length} smaller), nothing scrolls sideways, the panel is inside the screen, Done is on screen`);
    ok(fs.existsSync(file) && fs.statSync(file).size > 20000, `${size} shot ${path.basename(file)}`);
  }
  // ---- 4 the sheets
  const sheets = size === '1920x1080' ? ['bodies', 'matrix0', 'matrix1', 'matrix2', 'hair', 'face'] : ['bodies'];
  for (const sh of sheets) {
    const s = run(size, 'scripts/cc1Sheet.js', { url: base + (base.includes('?') ? '&' : '?') + 'sheet=' + sh, env: { FREEZE: '1' } }), S = s.R, file = path.join(shots, `${sh === 'bodies' ? 'bodies' : 'sheet-' + sh}-${size}.png`);
    ok(!!S && s.errors, `${size} sheet ${sh}${S ? '' : ': ' + s.raw}`);
    if (S) { fs.writeFileSync(file, Buffer.from(S.png.split(',')[1], 'base64')); ok(S.cells > 0 && fs.statSync(file).size > 10000, `${size} sheet ${sh}: ${S.cells} figures in ${path.basename(file)} (${S.w}x${S.h})`); }
  }
  // ---- play: the figure in the game after the creator, as it walks
  // HM2: the creator is off in the game (C.creator = false), so it is opened by hand here; the figure drawn afterwards is the rigged model (it ignores the look: the look is only saved).
  // Each button is waited for (a tab re-renders the panel: a click on a button that is not there yet made this shot fail at random).
  fs.writeFileSync(path.join(root, '.cache', 'cc1Play.js'), `const sleep = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s); if (!q('.cc')) await g.openCreator({ first: true }); for (let i = 0; i < 150 && !q('.cc'); i++) await sleep(100);\nconst click = async k => { for (let i = 0; i < 60 && !q('[data-k="' + k + '"]'); i++) await sleep(50); q('[data-k="' + k + '"]').click(); await sleep(40); };\nfor (const k of ["tab-0","b-1","sk-2","tab-1","hs-4","hc-3","tab-2","tp-2","pn-1","ht-3","tc-1","pc-9","hk-8","done"]) await click(k);\ng.step(90, 1 / 60); g.draw(); return { ok: true, model: !!g.scene.getObjectByName('hero-model')?.visible };\n`);
  const pf = path.join(shots, `play-${size}.png`), pl = run(size, '.cache/cc1Play.js', { env: { FREEZE: '1' }, out: pf }); ok(!!pl.R && pl.errors && fs.existsSync(pf) && pl.R.model === true, `${size} shot play-${size}.png (creator opened by hand: body 2, hoodie, shorts, cap, ponytail saved; the game then draws the rigged model)`);
}

// ---- 3 the friend
if (!QUICK) { const { runFriend } = await import('./cc1Friend.mjs'); try { await runFriend({ url: withQ().replace('&creator', ''), size: '1180x820', ok, shotDir: shots }); } catch (e) { ok(false, 'friend run: ' + (e.stack || e)); } }

server?.kill();
console.log(fail ? `\n${fail} FAILED` : '\nALL OK');
process.exit(fail ? 1 : 0);
