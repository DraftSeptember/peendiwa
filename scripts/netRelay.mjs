// M1: the dev relay for two players, a vite plugin on the dev server's own WebSocket (no new package). It only makes rooms of two and passes messages across; it keeps and reads none
// (the other side checks every field, src/net/protocol.js). Messages in: {op: 'create' | 'join' | 'data' | 'leave', code, d}. Out: {ev: 'room' | 'peer' | 'data' | 'error', ...}.
import { randomInt } from 'node:crypto';
import { CODE_ABC, CODE_LEN, cleanCode } from '../src/net/protocol.js';

export const LIMIT = { bytes: 6000, perSec: 90, rooms: 200 };

export function createRooms(send, now = Date.now) {
  const rooms = new Map(), of = new Map();   // code -> [client, client?]; client -> {code, n, t}
  const other = client => rooms.get(of.get(client)?.code)?.find(c => c !== client);
  function leave(client) {
    const me = of.get(client), code = me?.code; if (!code) return;
    const list = rooms.get(code).filter(c => c !== client); me.code = '';
    if (list.length) { rooms.set(code, list); send(list[0], { ev: 'peer', there: false }); } else rooms.delete(code);
  }
  function freshCode() { for (;;) { const c = Array.from({ length: CODE_LEN }, () => CODE_ABC[randomInt(CODE_ABC.length)]).join(''); if (!rooms.has(c)) return c; } }
  function handle(client, m) {
    if (!m || typeof m !== 'object') return;
    const me = of.get(client) || of.set(client, { code: '', n: 0, t: now() }).get(client), t = now();
    if (t - me.t >= 1000) { me.t = t; me.n = 0; }
    if (++me.n > LIMIT.perSec) return;
    let size = 0; try { size = JSON.stringify(m).length; } catch { return; }
    if (size > LIMIT.bytes) return;
    if (m.op === 'data') { const peer = other(client); if (peer) send(peer, { ev: 'data', d: m.d }); }
    else if (m.op === 'leave') leave(client);
    else if (m.op === 'create') {
      leave(client); if (rooms.size >= LIMIT.rooms) { send(client, { ev: 'error', why: 'full' }); return; }
      me.code = freshCode(); rooms.set(me.code, [client]); send(client, { ev: 'room', code: me.code });
    } else if (m.op === 'join') {
      leave(client); const code = cleanCode(m.code), list = rooms.get(code);
      if (!list) { send(client, { ev: 'error', why: 'nocode' }); return; }
      if (list.length >= 2) { send(client, { ev: 'error', why: 'full' }); return; }
      me.code = code; list.push(client); send(client, { ev: 'room', code }); for (const c of list) send(c, { ev: 'peer', there: true });
    }
  }
  return { handle, drop(client) { leave(client); of.delete(client); }, get size() { return rooms.size; } };
}

export function netRelay() {
  return {
    name: 'pd-net-relay', apply: 'serve',
    configureServer(server) {
      const rooms = createRooms((client, m) => { try { client.send('pd:net', m); } catch { /* gone */ } });
      server.ws.on('pd:net', (m, client) => rooms.handle(client, m));
      server.ws.on('vite:client:disconnect', (_, client) => rooms.drop(client));
    },
  };
}
