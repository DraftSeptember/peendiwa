// CC1 criterion 3: two players (two pages of one headless Edge, each with its own save) through the dev server's relay (the m1 harness): the friend sees our figure (look and name), a change made in the creator
// reaches them while you play, and what a hostile other side puts in `look` is dropped and the game goes on. Used by scripts/cc1Checks.mjs: runFriend({url, size, ok, shotDir}).
import fs from 'node:fs';
import path from 'node:path';
import { browser, until } from './m1Net.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const KEY = 'peendiwa.v1';
const LOOK_A = { b: 2, sk: 6, hs: 3, hc: 5, ey: 2, br: 1, tp: 2, pn: 1, ht: 1, tc: '#c0392b', pc: '#3a4240', hk: '#f2b441' };
const LOOK_A2 = { ...LOOK_A, b: 1, tp: 3, ht: 3, sk: 1 };
export async function runFriend({ url, size, ok, shotDir }) {
  const dim = size.split('x').map(Number), br = await browser(dim);
  try {
    const A = await br.tab(url), B = await br.tab(url);
    const setLook = (t, look, name) => t.ev(`const s = JSON.parse(localStorage.getItem('${KEY}') || '{}'); s.look = ${JSON.stringify(look)}; s.lookDone = true; s.playerName = ${JSON.stringify(name)}; localStorage.setItem('${KEY}', JSON.stringify(s)); const o = window.__game.outfit; o.top = ${JSON.stringify(look.tc)}; o.pants = ${JSON.stringify(look.pc)}; o.hat = ${JSON.stringify(look.hk)}; 1`);
    await setLook(A, LOOK_A, 'Anchor'); await setLook(B, { ...LOOK_A, b: 0, tp: 0, ht: 2 }, 'Bolt');
    await A.ev(`window.__game.loadFriend().then(f => { f.open('create'); return 1; })`); await B.ev(`window.__game.loadFriend().then(() => 1)`);
    await until(A, `!!window.__game.net.code`, 5000); const code = await A.ev(`window.__game.net.code`);
    await B.ev(`window.__game.netApi.open('join', ${JSON.stringify(code)})`);
    const seenB = await until(B, `!!window.__game.net.pose && window.__game.net.name === 'Anchor'`, 8000, 50), seenA = await until(A, `!!window.__game.net.pose && window.__game.net.name === 'Bolt'`, 8000, 50);
    ok(seenA !== null && seenB !== null, `${size} paired by code ${code}: each sees the other's name (the name from the creator's save, not the old panel field)`);
    await sleep(300);
    const lk = await B.ev(`window.__game.net.look`), pa = await A.ev(`window.__game.net.look`);
    ok(lk && ['b', 'sk', 'hs', 'hc', 'ey', 'br', 'tp', 'pn', 'ht', 'tc', 'pc', 'hk'].every(k => lk[k] === LOOK_A[k]), `${size} B has A's whole look: ${JSON.stringify(lk)}`);
    ok(pa && pa.b === 0 && pa.tp === 0 && pa.ht === 2 && pa.hk === '#f2b441', `${size} A has B's look (body ${pa?.b}, top ${pa?.tp}, hat ${pa?.ht})`);
    const oB = await B.ev(`const o = window.__game.net.outfit; o && { lk: o.lk, skin: o.skin, hair: o.hair, top: o.top, hat: o.hat }`);
    ok(oB && oB.lk.b === 2 && oB.lk.tp === 2 && oB.skin === '#5e3b27' && oB.hair === '#b0432d' && oB.top === '#c0392b', `${size} the figure B draws for A is made from it: ${JSON.stringify(oB)}`);

    // both in the open, B looking at A (a shot of B's screen: A's figure, A's name over it)
    for (const t of [A, B]) await t.ev(`window.__game.goto('camp'); 1`);
    await sleep(700);
    await A.ev(`const g = window.__game; g.hero.teleport(g.hero.s.x, g.hero.s.z, 0); 1`);
    await B.ev(`const g = window.__game, a = g.net.pose; const p = g.hero.pose.hips; g.hero.teleport(a[9] - 0.1, a[11] + 3.2, Math.PI); g.cam.st.yaw = Math.PI; 1`);
    await sleep(1500);
    const shownName = await B.ev(`document.querySelector('.fr-name')?.textContent + '|' + document.querySelector('.fr-name')?.style.display`);
    ok(/^Anchor\|block$/.test(shownName), `${size} their name is on screen over their figure: ${shownName}`);
    const shotA = await A.shot(), shotB = await B.shot();
    fs.writeFileSync(path.join(shotDir, `friend-sees-${size}.png`), Buffer.from(shotB, 'base64'));

    // a change in the creator while you are together reaches them
    await setLook(A, LOOK_A2, 'Anchor 2'); await A.ev(`dispatchEvent(new CustomEvent('look:change')); 1`);
    const upd = await until(B, `window.__game.net.look && window.__game.net.look.b === 1 && window.__game.net.look.tp === 3 && window.__game.net.name === 'Anchor 2'`, 4000, 50);
    ok(upd !== null, `${size} a change made while you are together reaches them in ${upd ?? '>4'} s (body, top, hat and name)`);

    // the other side is hostile: what it puts in `look` never gets to the rig as it is
    const attacks = [{ b: 99, sk: -1, hs: 1e12, hc: 'x', ey: [], br: {}, tp: null, pn: NaN, ht: 1.5, tc: '<script>alert(1)</script>', pc: 'javascript:alert(1)', hk: 5, extra: 'x'.repeat(5000) }, '<img src=x onerror=alert(1)>', [1, 2, 3], 'x'.repeat(200000), { b: { toString: 1 } }];
    const e0 = B.errors.length;
    for (const [i, bad] of attacks.entries()) {
      await A.ev(`window.__game.net.send({ k: 'hi', name: 'Evil${i}', re: true, look: ${JSON.stringify(bad)} }); 1`); await sleep(250);
      const st = await B.ev(`const n = window.__game.net, l = n.look; JSON.stringify({ name: n.name, look: l, out: n.outfit && { b: n.outfit.lk.b, skin: n.outfit.skin, top: n.outfit.top } })`);
      const o = JSON.parse(st), good = o.look === null || (['b', 'sk', 'hs', 'hc', 'ey', 'br', 'tp', 'pn', 'ht'].every(k => Number.isInteger(o.look[k]) && o.look[k] >= 0 && o.look[k] < 12) && ['tc', 'pc', 'hk'].every(k => o.look[k] === '' || /^#[0-9a-f]{6}$/.test(o.look[k])) && !('extra' in o.look));
      ok(good, `${size} hostile look #${i} (${typeof bad === 'string' ? JSON.stringify(bad.slice(0, 18)) : JSON.stringify(bad).slice(0, 40)}): kept ${o.look === null ? 'nothing' : 'cleaned fields only'}, the name is "${o.name}"`);
    }
    const alive = await B.ev(`window.__game.step(5, 1 / 60); window.__game.draw(); 1`).then(() => true, () => false);
    ok(alive && B.errors.length === e0, `${size} B is still drawing after the hostile messages, ${B.errors.length - e0} new page errors`);
    const sheet = path.join(shotDir, `friend-sees-${size}.png`); ok(fs.existsSync(sheet), `${size} shot ${path.basename(sheet)}`);
    ok(A.errors.length === 0 && B.errors.length === 0, `${size} 0 page errors in both pages${A.errors.length + B.errors.length ? ': ' + [...A.errors, ...B.errors].join(' | ') : ''}`);
    void shotA;
  } finally { br.close(); }
}
