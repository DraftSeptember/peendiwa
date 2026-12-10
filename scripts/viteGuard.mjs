// P3: a check that starts its own dev server tests that server and no other.
// Before: `vite --port 5197` with stdio ignored; when another server already held the port, vite moved to the next port and the check's wait loop got its
// answer from the OTHER server (an old copy of lang.js gave false TH and Rest fails). Now each check, before it spawns vite (with --strictPort):
//   await guardPort(port)            stops with a FAIL line when anything listens or answers on the port
//   guardAlive(server, port)          after the wait loop: stops with a FAIL line when its own vite has exited (port lost in a race, a config error)
// With G7URL set (scripts/runAll.mjs starts a fresh server on a free port and passes it) neither runs.
import net from 'node:net';

const listenFree = (port, host) => new Promise(r => { const s = net.createServer(); s.once('error', () => r(false)); s.once('listening', () => s.close(() => r(true))); s.listen(port, host); });
async function answers(port) { try { await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; } }

export async function portFree(port) {
  if (await answers(port)) return false;
  for (const host of ['127.0.0.1', '::1']) if (!(await listenFree(port, host).catch(() => true))) return false;
  return true;
}

export async function guardPort(port) {
  if (await portFree(port)) return;
  console.log(`FAIL port ${port} is taken: another server listens there, so this check would test it instead of the files here. Stop that server, or run through scripts/runAll.mjs (its own fresh server on a free port), or pass G7URL.`);
  console.log('FAILED (port taken)');
  process.exit(1);
}

export function guardAlive(server, port) {
  if (server.exitCode === null && !server.signalCode) return;
  console.log(`FAIL the dev server this check started on port ${port} has exited (code ${server.exitCode}): port taken in a race, or vite failed to start.`);
  console.log('FAILED (no dev server)');
  process.exit(1);
}
