// M1b: a link straight from one browser to the other (a WebRTC data channel), with no server of ours in between. The two players swap two short codes by hand, in any chat:
//   create -> an invite code, which the friend pastes (join) -> a reply code, which the creator pastes back (link.accept). Then the browsers find each other (a public STUN server tells each
//   its own address from outside: nothing is stored there, no account) and every message goes straight across.
// The codes are not the browsers' SDP text but what the connection needs of it (the two secrets of the address check, the fingerprint, up to 6 addresses), as bytes in base64url: about 150
// characters. The other side builds the SDP again from them. A pasted code is a stranger's text: it is length-checked and decoded in a try, and what is wrong with it is only "not a good code".
// Two channels, both agreed beforehand (no negotiation): 0 loses what is late (snapshots, pings, as UDP does), 1 is reliable (hi, bye).
export const P2P = {
  ice: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }],   // (public, no sign-up. No TURN: that is a server with an account)
  gather: 5000,     // ms to wait for the addresses to be found before the code is made with those there are
  giveUp: 15000,    // ms after both codes are in, until we say these networks cannot link (the card: told within 20 s)
  maxCode: 1500,    // a pasted code longer than this is not ours
  keep: () => true, // (checks) which found addresses go in the code: keep(candidate) -> bool
};

const VERSION = 1, INVITE = 1, REPLY = 2, MAX_ADDR = 6;
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = text => { const s = atob(text.replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const hexBytes = (hex, n) => { if (!new RegExp(`^[0-9a-fA-F]{${n * 2}}$`).test(hex)) return null; const o = []; for (let i = 0; i < n; i++) o.push(parseInt(hex.substr(i * 2, 2), 16)); return o; };
const toHex = bytes => bytes.map(b => b.toString(16).padStart(2, '0')).join('');
const sum = bytes => { let a = 1, b = 0; for (const x of bytes) { a = (a + x) % 251; b = (b + a) % 251; } return [a, b]; };   // (a typo or a cut-off code is caught here, not deep in the browser)

function ip6(text) {   // "2001:db8::1" -> 16 bytes, or null
  const parts = text.split('::'); if (parts.length > 2) return null;
  const side = s => (s ? s.split(':') : []), a = side(parts[0]), b = parts.length === 2 ? side(parts[1]) : [];
  if (parts.length === 1 && a.length !== 8) return null; if (a.length + b.length > (parts.length === 2 ? 7 : 8)) return null;
  const groups = [...a, ...Array(8 - a.length - b.length).fill('0'), ...b], out = [];
  for (const g of groups) { if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null; const v = parseInt(g, 16); out.push(v >> 8, v & 255); }
  return out.length === 16 ? out : null;
}
const ip6Text = bytes => { const g = []; for (let i = 0; i < 16; i += 2) g.push(((bytes[i] << 8) | bytes[i + 1]).toString(16)); return g.join(':'); };
const ip4 = text => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text); if (!m) return null; const o = m.slice(1).map(Number); return o.every(x => x < 256) ? o : null; };

// an SDP of the browser's -> {ufrag, pwd, fp: 32 bytes, addrs: [{srflx, bytes, kind: 4 | 6 | 'm', port}]}, or null
function readSdp(sdp) {
  const ufrag = /^a=ice-ufrag:(\S+)/m.exec(sdp)?.[1], pwd = /^a=ice-pwd:(\S+)/m.exec(sdp)?.[1], fp = /^a=fingerprint:sha-256 ([0-9A-Fa-f:]+)/m.exec(sdp)?.[1];
  if (!ufrag || !pwd || !fp || ufrag.length > 64 || pwd.length > 128) return null;
  const f = hexBytes(fp.replace(/:/g, ''), 32); if (!f) return null;
  const addrs = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gm)) {
    const [, ip, port, type] = m; if (!P2P.keep({ ip, port: +port, type })) continue;
    let kind = 4, bytes = ip4(ip);
    if (!bytes) { const u = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i.exec(ip); if (u) { kind = 'm'; bytes = hexBytes(u.slice(1).join(''), 16); } else { kind = 6; bytes = ip6(ip); } }
    if (!bytes || +port < 1 || +port > 65535) continue;
    addrs.push({ srflx: type === 'srflx', bytes, kind, port: +port });
  }
  addrs.sort((x, y) => (y.srflx - x.srflx) || ((x.kind === 'm') - (y.kind === 'm')));   // the ones that reach across networks first, a name only this network knows last
  return { ufrag, pwd, fp: f, addrs: addrs.slice(0, MAX_ADDR) };
}
export function encode(kind, d) {
  const out = [(VERSION << 4) | kind, d.ufrag.length, ...[...d.ufrag].map(c => c.charCodeAt(0)), d.pwd.length, ...[...d.pwd].map(c => c.charCodeAt(0)), ...d.fp, d.addrs.length];
  for (const a of d.addrs) out.push((a.srflx ? 1 : 0) | (a.kind === 6 ? 2 : 0) | (a.kind === 'm' ? 4 : 0), ...a.bytes, a.port >> 8, a.port & 255);
  return b64([...out, ...sum(out)]);
}
// a pasted code -> {kind, ufrag, pwd, fp, addrs}, or null for anything that is not a good one of ours (never throws)
export function decode(text) {
  try {
    if (typeof text !== 'string') return null;
    const clean = text.replace(/\s+/g, ''); if (clean.length < 40 || clean.length > P2P.maxCode || !/^[A-Za-z0-9_-]+$/.test(clean)) return null;
    const bin = unb64(clean); if (b64(bin) !== clean) return null;   // (the one way to write it: a changed last character, with nothing under it, is not ours)
    const b = [...bin], body = b.slice(0, -2), check = b.slice(-2), want = sum(body);
    if (check[0] !== want[0] || check[1] !== want[1] || b[0] >> 4 !== VERSION) return null;
    const kind = b[0] & 15; if (kind !== INVITE && kind !== REPLY) return null;
    let i = 1; const text8 = n => { if (i + n > body.length) throw 0; const s = String.fromCharCode(...body.slice(i, i + n)); i += n; return s; };
    const ul = body[i++], ufrag = text8(ul), pl = body[i++], pwd = text8(pl);
    if (!/^[\x21-\x7e]+$/.test(ufrag) || !/^[\x21-\x7e]+$/.test(pwd) || i + 33 > body.length) return null;
    const fp = body.slice(i, i + 32); i += 32; const n = body[i++]; if (n > MAX_ADDR) return null;
    const addrs = [];
    for (let k = 0; k < n; k++) {
      const flags = body[i++], kind6 = flags & 2, m = flags & 4, len = m || kind6 ? 16 : 4; if (flags > 7 || i + len + 2 > body.length) return null;
      const bytes = body.slice(i, i + len); i += len; const port = (body[i] << 8) | body[i + 1]; i += 2; if (!port) return null;
      addrs.push({ srflx: !!(flags & 1), bytes, kind: m ? 'm' : kind6 ? 6 : 4, port });
    }
    return i === body.length ? { kind, ufrag, pwd, fp, addrs } : null;
  } catch { return null; }
}
const ipText = a => (a.kind === 6 ? ip6Text(a.bytes) : a.kind === 'm' ? (h => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`)(toHex(a.bytes)) : a.bytes.join('.'));
const sdpFrom = (d, setup) => [
  'v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
  `a=ice-ufrag:${d.ufrag}`, `a=ice-pwd:${d.pwd}`, `a=fingerprint:sha-256 ${d.fp.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(':')}`, `a=setup:${setup}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
  ...d.addrs.map((a, i) => `a=candidate:${i + 1} 1 udp ${(a.srflx ? 1685987071 : 2122194687) - i} ${ipText(a)} ${a.port} typ ${a.srflx ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`), 'a=end-of-candidates', '',
].join('\r\n');

const FAST = new Set(['s', 'ping', 'pong']);   // what may be lost on the way
export const p2pAvailable = () => typeof RTCPeerConnection === 'function';

// the transport (net/transport.js): open({op: 'create' | 'join', code: the invite pasted, on}) -> link {send, close, accept(reply text) -> bool}
//   on.signal(text) the code to give the friend (the invite when creating, the reply when joining) · on.peer(true) the channels are open · on.error('badcode' | 'nolink' | 'lost')
export const p2pTransport = {
  kind: 'p2p',
  open({ op, code = '', on }) {
    let pc = null, fast = null, safe = null, closed = false, ready = false, timer = 0, remote = null;
    const fail = why => { if (closed) return; const was = ready; end(); on.error(was && why === 'nolink' ? 'lost' : why); };
    function end() { closed = true; clearTimeout(timer); try { fast?.close(); safe?.close(); pc?.close(); } catch { /* already gone */ } }
    const link = {
      send(d) {
        let s; try { s = JSON.stringify(d); } catch { return; }
        const ch = d && FAST.has(d.k) ? fast : safe; if (s === undefined || !ch || ch.readyState !== 'open') return;
        try { ch.send(s); } catch { /* the channel closed under us */ }
      },
      close() { end(); },
      accept(text) {   // the creator: the friend's reply
        const d = decode(text); if (!d || d.kind !== REPLY || remote || closed) return false;
        remote = d; pc.setRemoteDescription({ type: 'answer', sdp: sdpFrom(d, 'active') }).then(start, () => fail('nolink')); return true;
      },
    };
    const gathered = () => new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const done = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', ch); res(); }, ch = () => { if (pc.iceGatheringState === 'complete') done(); }, t = setTimeout(done, P2P.gather);
      pc.addEventListener('icegatheringstatechange', ch);
    });
    function start() { clearTimeout(timer); timer = setTimeout(() => fail('nolink'), P2P.giveUp); }   // (the clock for "these networks cannot link" runs from when both codes are in)
    const channel = (c, label, id, opts) => {
      const ch = c.createDataChannel(label, { negotiated: true, id, ...opts });
      ch.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 20000 || closed) return; let m; try { m = JSON.parse(e.data); } catch { return; } on.data(m); };
      ch.onopen = () => { if (!ready && !closed && fast?.readyState === 'open' && safe?.readyState === 'open') { ready = true; clearTimeout(timer); on.peer(true); } };
      ch.onclose = () => { if (ready) fail('lost'); };
      return ch;
    };
    (async () => {
      try {
        await null;   // (an error answers after open() has returned the link)
        if (!p2pAvailable()) return fail('nolink');
        const mine = op === 'create' ? null : decode(code);
        if (op !== 'create' && (!mine || mine.kind !== INVITE)) return fail('badcode');
        pc = new RTCPeerConnection({ iceServers: P2P.ice });
        fast = channel(pc, 'fast', 0, { ordered: false, maxRetransmits: 0 }); safe = channel(pc, 'safe', 1, { ordered: true });
        pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') fail('nolink'); else if (pc.connectionState === 'closed' && ready) fail('lost'); };
        if (op === 'create') await pc.setLocalDescription(await pc.createOffer());
        else { await pc.setRemoteDescription({ type: 'offer', sdp: sdpFrom(mine, 'actpass') }); const a = await pc.createAnswer(); await pc.setLocalDescription({ type: 'answer', sdp: a.sdp.replace(/a=setup:\w+/, 'a=setup:active') }); }
        await gathered(); if (closed) return;
        const d = readSdp(pc.localDescription.sdp); if (!d) return fail('nolink');
        if (op !== 'create') start();
        on.signal(encode(op === 'create' ? INVITE : REPLY, d));
      } catch { fail('nolink'); }
    })();
    return link;
  },
};
