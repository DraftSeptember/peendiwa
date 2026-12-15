// M1 part 2: who carries the messages. A transport is {kind, open({op: 'create' | 'join', code, on}) -> link}, where on = {room(code), peer(there), data(d), error(why)} and
// link = {send(d), close()}. Rooms hold two. Two transports:
//   'vite'  the dev server's own WebSocket (scripts/netRelay.mjs): both players open the same dev server. No account, nothing leaves that machine's network.
//   'p2p'   a direct link between the two browsers (M1b), for anyone, anywhere: the players swap two codes by hand.
import { p2pTransport, p2pAvailable } from './p2p.js';
function viteTransport(hot) {
  return {
    kind: 'vite',
    open({ op, code = '', on }) {
      const get = m => {
        if (!m || typeof m !== 'object') return;
        if (m.ev === 'room') on.room(m.code); else if (m.ev === 'peer') on.peer(m.there === true); else if (m.ev === 'data') on.data(m.d); else if (m.ev === 'error') on.error(m.why);
      };
      const lost = () => on.error('lost');
      hot.on('pd:net', get); hot.on('vite:ws:disconnect', lost);
      hot.send('pd:net', { op, code });
      return { send: d => hot.send('pd:net', { op: 'data', d }), close() { hot.send('pd:net', { op: 'leave' }); hot.off?.('pd:net', get); hot.off?.('vite:ws:disconnect', lost); } };
    },
  };
}
// M1b 'p2p': a link straight between the two browsers, the codes swapped by hand in a chat (net/p2p.js). This is the one that works from the testers' link, and across two networks.
// (The claude.ai artifact room is not used: someone who opens the public link cannot join one.)
export const kinds = () => [...(import.meta.hot ? ['vite'] : []), ...(p2pAvailable() ? ['p2p'] : [])];
export const openTransport = kind => (kind === 'vite' ? (import.meta.hot ? viteTransport(import.meta.hot) : null) : kind === 'p2p' ? (p2pAvailable() ? p2pTransport : null) : null);
