// M1 part 2: who carries the messages. A transport is {kind, open({op: 'create' | 'join', code, on}) -> link}, where on = {room(code), peer(there), data(d), error(why)} and
// link = {send(d), close()}. Rooms hold two. Two transports:
//   'vite'  the dev server's own WebSocket (scripts/netRelay.mjs): both players open the same dev server. No account, nothing leaves that machine's network.
//   'room'  the claude.ai artifact's room (the testers' link): not built yet, so there it says null and the "Play with a friend" button is not shown.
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
const roomTransport = () => null;   // (claude.use("room") comes with its own card)
export const openTransport = () => (import.meta.hot ? viteTransport(import.meta.hot) : roomTransport());
