// M1b (play with a friend on another network, straight from browser to browser, two codes swapped by hand): node scripts/m1bChecks.mjs
// 1 the codes (node): round trip, 200+ bad ones never throw and are never taken
// 2 the build for the testers' link (vite build --mode share into .cache/m1b-share): JS at start, and the button shown when the browser can link
// 3 two tabs of one headless Edge pair by pasting the two codes through the panel, on the dev server and on that build; then everything m1 asks of two players is run again over that link
//   (150 ms + 5 % lost, a fall caught, lowered, the friend's page closed = Nok takes the rope, 200 bad messages)
// 4 pasting 200 wrong codes through the panel: no console error, nothing hangs; well-formed nonsense too
// 5 a link that cannot be made (no addresses in the codes): the message is up within 20 s and the game plays on
// 6 what STUN gives this machine, in the build's page: an address from outside (srflx) or not; and the pair made with only those addresses, and with the browser's default (names for addresses)
// 7 pictures of the panel (the codes hidden in them: they hold this machine's public address)
// Env: G7URL=http://localhost:<port>/?debug a dev server already running (else one on 5214) · M1B_SIZES=1180x820 (default) · M1B_ONLY=unit,build,dev,bad,fail,stun,share,panel (by name)
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { runNet, browser, until, pairP2p } from './m1Net.mjs';
import { encode, decode, P2P } from '../src/net/p2p.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; }, info = m => console.log('INFO ' + m);
const sizes = (process.env.M1B_SIZES || '1180x820').split(','), only = (process.env.M1B_ONLY || '').split(',').filter(Boolean), want = n => !only.length || only.includes(n);
const shotDir = path.join(root, 'docs', 'cards', 'shots-m1'), shareDir = path.join(root, '.cache', 'm1b-share'), f3 = x => (Number.isFinite(x) ? +x.toFixed(2) : x);
const RAW_IPS = ['--disable-features=WebRtcHideLocalIpsWithMdns'];   // (one machine: the addresses of this machine as they are, not as names only the browser can look up)

// ---- 1 the codes
if (want('unit')) {
  let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, pick = n => Math.floor(rnd() * n), bytes = n => Array.from({ length: n }, () => pick(256));
  const chars = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[pick(62)]).join('');
  const mk = kind => ({ ufrag: chars(4), pwd: chars(24), fp: bytes(32), addrs: [{ srflx: true, bytes: [203, 0, 113, 7], kind: 4, port: 40000 + pick(9000) }, { srflx: false, bytes: [192, 168, 1, 20], kind: 4, port: 51000 },
    { srflx: false, bytes: bytes(16), kind: 6, port: 52000 }, { srflx: false, bytes: bytes(16), kind: 'm', port: 53000 }] });
  let same = 0; const lens = [];
  for (const kind of [1, 2]) for (let i = 0; i < 20; i++) { const d = mk(kind), c = encode(kind, d), back = decode(c); lens.push(c.length); if (back && back.kind === kind && back.ufrag === d.ufrag && back.pwd === d.pwd && back.fp.join() === d.fp.join() && back.addrs.length === d.addrs.length && back.addrs.every((a, k) => a.port === d.addrs[k].port && a.kind === d.addrs[k].kind && a.srflx === d.addrs[k].srflx && a.bytes.join() === d.addrs[k].bytes.join())) same++; }
  ok(same === 40 && Math.max(...lens) <= 600, `codes: 40 of 40 survive the round trip (invite and reply, a name for an address, IPv4, IPv6); the longest with 4 addresses is ${Math.max(...lens)} characters (limit 600)`);
  const good = encode(1, mk(1)), bad = [undefined, null, 5, {}, [], '', ' ', '\n\t', 'abc', 'x'.repeat(10000), '<img src=x onerror=alert(1)>', good.slice(0, -1), good.slice(1), good + 'A', good.slice(0, 30), good.replace(/\w/, c => (c === 'A' ? 'B' : 'A')), good.slice(0, 20) + '!' + good.slice(21), `${good}\n${good}`];
  const other = c => { let x; do x = chars(1); while (x === c); return x; };
  for (let i = 0; i < 100; i++) { const a = good.split(''), j = pick(a.length); a[j] = other(a[j]); bad.push(a.join('')); bad.push(chars(40 + pick(300))); }
  for (let i = 0; i < 60; i++) { const b = bytes(60 + pick(100)); bad.push(Buffer.from(b).toString('base64url')); }   // (random bytes in the right alphabet: the check bytes rarely fit)
  const result = bad.map(x => { try { return decode(x); } catch { return 'threw'; } }), taken = result.filter(r => r !== null).length;
  ok(result.every(r => r !== 'threw') && taken <= 1, `codes: ${bad.length} wrong ones (empty, cut, extended, one character changed, random, markup, 10 000 characters, two in one) never throw, ${taken === 0 ? 'none' : taken} taken`);
  ok(decode(` ${good.slice(0, 40)}\n ${good.slice(40)}  `)?.ufrag !== undefined && decode(encode(2, mk(2))).kind === 2 && decode(good).kind === 1, 'codes: a code a chat has broken into lines or padded with spaces still reads; an invite and a reply know which they are');
}

// ---- 2 the build for the testers' link
let share = null;
if (want('build') || want('share') || want('stun')) {
  const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'share', '--outDir', shareDir, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const dir = path.join(shareDir, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [], html = fs.existsSync(path.join(shareDir, 'index.html')) ? fs.readFileSync(path.join(shareDir, 'index.html'), 'utf8') : '';
  const startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gz = list => list.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const lazy = js.filter(f => !startJs.has(f)), kb = gz(js.filter(f => startJs.has(f)));
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip, lazy ${gz(lazy).toFixed(2)} KB in ${lazy.length} file(s) (limit 320), in the build for the testers' link${r.status ? '\n' + r.stderr : ''}`);
  share = r.status === 0;
}

let dev = null, preview = null, url = process.env.G7URL;
if (want('dev') || want('bad') || want('fail') || want('panel')) {
  if (!url) { const port = 5214; await guardPort(port); dev = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`; for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); } guardAlive(dev, port); }
}
let shareUrl = null;
if ((want('share') || want('stun')) && fs.existsSync(path.join(shareDir, 'index.html'))) {
  const port = 5215; await guardPort(port); preview = spawn(process.execPath, [vite, 'preview', '--mode', 'share', '--outDir', shareDir, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); shareUrl = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); } guardAlive(preview, port);
}

try {
  // ---- 3 the whole of M1's two players, over the direct link: on the dev server, then on the build
  for (const size of sizes) {
    if (want('dev') && url) await runNet({ url, size, ok, shotDir, via: 'p2p', tag: '-p2p', edgeArgs: RAW_IPS });
    if (want('share') && shareUrl) await runNet({ url: shareUrl, size, ok, shotDir, via: 'p2p', tag: '-p2p-build', edgeArgs: RAW_IPS });
  }

  // ---- 4 wrong codes pasted into the panel
  if (want('bad') && url) {
    const [W, H] = sizes[0].split('x').map(Number), br = await browser([W, H], RAW_IPS);
    try {
      const A = await br.tab(url), B = await br.tab(url);
      const open = t => t.ev(`window.__game.loadFriend().then(f => { f.openPanel(); const m = document.querySelector('.fr-mode'); if (m && m.style.display !== 'none' && /same Wi-Fi/.test(m.textContent)) m.click(); return 1; })`);
      await open(A); await open(B);
      await B.ev(`document.querySelector('.fr-create').click(); 1`); await until(B, `document.querySelector('.fr-out').value.length > 0`, 15000, 50);
      const invite = await B.ev(`document.querySelector('.fr-out').value`);
      let seed = 5; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, pick = n => Math.floor(rnd() * n), chars = n => Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'[pick(64)]).join('');
      const variants = ['', '   ', '\n', 'hello', '<img src=x onerror="window.__pwned=1">', 'x'.repeat(10000), invite.slice(0, 50), invite + invite, invite.slice(1), encode(2, { ufrag: 'abcd', pwd: 'p'.repeat(24), fp: Array(32).fill(1), addrs: [] })];
      while (variants.length < 200) { const k = variants.length % 4; variants.push(k === 0 ? chars(30 + pick(400)) : k === 1 ? invite.replace(/./, c => (c === 'A' ? 'B' : 'A')).slice(0, 20 + pick(invite.length)) : k === 2 ? invite.split('').map((c, j) => (j === 3 || rnd() < 0.03 ? (c === 'A' ? 'B' : 'A') : c)).join('') : invite.slice(1 + pick(19)) + chars(pick(10))); }
      let said = 0, still = 0;
      for (const v of variants) {
        await A.ev(`const i = document.querySelector('.fr-in'); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input')); document.querySelector('.fr-go').click(); 1`);
        const got = await until(A, `window.__game.net.status === 'badcode'`, 3000, 15); if (got !== null) said++;
        if (await A.ev(`window.__game.net.status === 'badcode' && !document.querySelector('.fr-leave').offsetParent`)) still++;
      }
      const frames = await A.ev('window.__game.stats.fps'), pwned = await A.ev('!!window.__pwned');
      ok(said === variants.length && still === said && !pwned && A.errors.length === 0 && B.errors.length === 0 && frames > 0, `${variants.length} wrong codes pasted into the panel: each one is answered "not a good code" (${said}), the panel is ready again each time (${still}), nothing as markup, ${A.errors.length + B.errors.length} console errors, game still draws`);
      // well-formed nonsense (the right shape and check bytes, but made up): no error either, and the line can be left
      let nonsense = 0;
      for (let i = 0; i < 8; i++) {
        const junk = encode(1, { ufrag: chars(4), pwd: chars(22), fp: Array.from({ length: 32 }, () => pick(256)), addrs: [{ srflx: true, bytes: [pick(256), pick(256), pick(256), 1], kind: 4, port: 1 + pick(60000) }, { srflx: false, bytes: Array.from({ length: 16 }, () => pick(256)), kind: 6, port: 1 + pick(60000) }] });
        await A.ev(`const i = document.querySelector('.fr-in'); i.value = ${JSON.stringify(junk)}; i.dispatchEvent(new Event('input')); document.querySelector('.fr-go').click(); 1`);
        await sleep(700); const answered = await A.ev(`window.__game.net.status === 'reply' || window.__game.net.status === 'nolink' || window.__game.net.status === 'badcode'`);
        await A.ev(`document.querySelector('.fr-leave').offsetParent ? document.querySelector('.fr-leave').click() : 0; 1`); if (answered) nonsense++;
      }
      ok(nonsense === 8 && A.errors.length === 0, `8 made-up codes of the right shape: the browser is not hurt, the line can be left, ${A.errors.length} console errors${A.errors.slice(0, 2).map(e => ' | ' + e).join('')}`);
    } finally { br.close(); }
  }

  // ---- 5 a link that cannot be made
  if (want('fail') && url) {
    const [W, H] = sizes[0].split('x').map(Number), br = await browser([W, H], RAW_IPS);
    try {
      const A = await br.tab(url), B = await br.tab(url);
      const r = await pairP2p(A, B, 'Ann', 'Bo', { pre: `window.__game.netApi.debug.p2p.keep = () => false`, wait: false }), t0 = Date.now();
      const a = await until(A, `window.__game.net.status === 'nolink'`, 40000, 100), took = (Date.now() - t0) / 1000;
      const b = await until(B, `window.__game.net.status === 'nolink'`, 40000, 100);
      const text = await A.ev(`[...document.querySelectorAll('.fr-note')].map(e => e.style.display !== 'none' ? e.textContent : '').join('')`), before = await A.ev('window.__game.stats.fps');
      await sleep(1500);
      const play = await A.ev(`({ paired: window.__game.netApi.paired, fps: window.__game.stats.fps, mode: window.__game.modes.mode })`);
      ok(r.gotInvite !== null && a !== null && took <= 20.5 && b !== null && /cannot connect straight/.test(text) && !play.paired && play.fps > 0 && play.mode === 'walk' && A.errors.length === 0 && B.errors.length === 0, `a link that cannot be made (no addresses in the codes): the message is up ${f3(took)} s after the second code is pasted (limit 20; the other side ${f3(b)} s after its reply), "${text.slice(0, 60)}…", the game plays on (${play.fps} fps), ${A.errors.length + B.errors.length} console errors`);
    } finally { br.close(); }
  }

  // ---- 7 pictures of the panel: making an invite, answering one, linked, and a link that cannot be made
  if (want('panel') && url) {
    const [W, H] = sizes[0].split('x').map(Number), br = await browser([W, H], RAW_IPS), save = async (t, name) => { await t.ev(`const o = document.querySelector('.fr-out'); if (o && o.value) o.value = '(the code is here: hidden in this picture)'; 1`); fs.writeFileSync(path.join(shotDir, `${name}-${sizes[0]}.png`), Buffer.from(await t.shot(), 'base64')); };
    try {
      const A = await br.tab(url), B = await br.tab(url), open = t => t.ev(`window.__game.loadFriend().then(f => { f.openPanel(); const m = document.querySelector('.fr-mode'); if (m && m.style.display !== 'none' && /same Wi-Fi/.test(m.textContent)) m.click(); return 1; })`);
      await A.ev(`localStorage.setItem('peendiwa.friendName', 'Ann'); 1`); await B.ev(`localStorage.setItem('peendiwa.friendName', 'Bo'); 1`);
      await open(A); await open(B); await sleep(400); await save(A, 'p2p-panel-start');
      await A.ev(`document.querySelector('.fr-create').click(); 1`); await until(A, `document.querySelector('.fr-out').value.length > 0`, 15000, 50);
      const invite = await A.ev(`document.querySelector('.fr-out').value`); await save(A, 'p2p-panel-invite');
      await B.ev(`const i = document.querySelector('.fr-in'); i.value = ${JSON.stringify(invite)}; document.querySelector('.fr-go').click(); 1`); await until(B, `document.querySelector('.fr-out').value.length > 0`, 15000, 50);
      const reply = await B.ev(`document.querySelector('.fr-out').value`); await save(B, 'p2p-panel-reply');
      await A.ev(`const i = document.querySelector('.fr-in'); i.value = ${JSON.stringify(reply)}; document.querySelector('.fr-go').click(); 1`);
      await until(A, `window.__game.net.there && window.__game.net.name === 'Bo'`, 25000, 50); await sleep(400); await save(A, 'p2p-panel-linked');
      ok(A.errors.length === 0 && B.errors.length === 0, `pictures of the panel (start, invite, reply, linked) in docs/cards/shots-m1/, ${A.errors.length + B.errors.length} console errors`);
    } finally { br.close(); }
  }

  // ---- 6 STUN, as the testers' page sees it; and what the pair does with only those addresses
  if (want('stun') && shareUrl) {
    const [W, H] = sizes[0].split('x').map(Number), br = await browser([W, H]);   // (the browser's default: addresses of this machine are names only the browser can look up)
    try {
      const A = await br.tab(shareUrl);
      const r = await A.ev(`(async () => { await window.__game.loadFriend(); const pc = new RTCPeerConnection({ iceServers: window.__game.netApi.debug.p2p.ice }); pc.createDataChannel('x'); await pc.setLocalDescription(await pc.createOffer());
        await new Promise(res => { pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && res(); setTimeout(res, 8000); }); const c = [...pc.localDescription.sdp.matchAll(/typ (host|srflx)/g)].map(m => m[1]); pc.close(); return { srflx: c.filter(x => x === 'srflx').length, host: c.filter(x => x === 'host').length, has: typeof RTCPeerConnection }; })()`);
      ok(r.has === 'function' && r.srflx >= 1, `in the build's page a connection can be made and STUN gives ${r.srflx} address(es) from outside (and ${r.host} of this machine's)`);
      const btn = await A.ev(`(async () => { window.__game.journal.show(); await new Promise(r => setTimeout(r, 600)); return [...document.querySelectorAll('button')].some(b => /Play with a friend/.test(b.textContent)); })()`);
      ok(btn === true, `in the build the "Play with a friend" button is there when the browser can link`);
    } finally { br.close(); }
    for (const [name, pre, args] of [['only the addresses from outside (STUN) in the codes', `window.__game.netApi.debug.p2p.keep = c => c.type === 'srflx'`, []], ["the browser's default (names for this machine's addresses)", '', []]]) {
      const b2 = await browser([W, H], args);
      try {
        const A = await b2.tab(shareUrl), B = await b2.tab(shareUrl), t0 = Date.now(); const r = await pairP2p(A, B, 'Ann', 'Bo', { pre });
        info(`two tabs of this machine linked with ${name}: ${r.seenA !== null && r.seenB !== null ? 'yes, in ' + f3((Date.now() - t0) / 1000) + ' s' : 'no (a router that will not send a message back to itself, or a browser that hides its addresses, does this: the same pair across two real networks is not tried here)'}`);
      } finally { b2.close(); }
    }
  }
} finally { dev?.kill(); preview?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
