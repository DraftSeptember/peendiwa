// Headless Edge launcher for the screenshot scripts (g7Shot, uiShots, uiReduced).
// Reuses a fixed set of profile folders under .cache/edge-profiles/ (on this drive, not %TEMP% on C:), so a run no longer leaves
// a fresh ~1.4 GB profile behind, and Edge's own temp files (scoped_dir*) go to a per-slot tmp folder that is emptied after each run.
// Each slot is locked while in use, so parallel runs get different slots. Cleanup runs on normal exit, crashes and Ctrl+C.
//   const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${port}`, ...]);  ...  edge.close();
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const ROOT = process.env.EDGE_PROFILE_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.cache', 'edge-profiles');
const SLOTS = 16, active = new Set();

const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const readNum = f => { try { return Number(fs.readFileSync(f, 'utf8')) || 0; } catch { return 0; } };
export const killTree = pid => { if (pid) try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } };
const emptyDir = d => { for (const n of fs.readdirSync(d)) try { fs.rmSync(path.join(d, n), { recursive: true, force: true }); } catch { /* still locked: next run retries */ } };

function takeSlot() {
  fs.mkdirSync(ROOT, { recursive: true });
  for (let i = 0; i < SLOTS; i++) {
    const dir = path.join(ROOT, `slot${i}`), lock = dir + '.lock';
    try { fs.mkdirSync(lock); } catch {
      const owner = readNum(path.join(lock, 'pid'));
      let age = 0; try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { /* lock just went away */ }
      if (owner ? alive(owner) : age < 10000) continue; // in use, or another run is taking it right now
      killTree(readNum(path.join(lock, 'edge'))); // stale lock from a run that was hard-killed: end its Edge first
      try { fs.rmSync(lock, { recursive: true, force: true }); fs.mkdirSync(lock); } catch { continue; }
    }
    fs.writeFileSync(path.join(lock, 'pid'), String(process.pid));
    fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(dir + '-tmp', { recursive: true }); emptyDir(dir + '-tmp'); // leftovers a locked file kept last time
    return { dir, lock, tmp: dir + '-tmp' };
  }
  throw new Error(`no free Edge profile slot in ${ROOT} (${SLOTS} in use)`);
}

let hooked = false;
const closeAll = () => { for (const c of [...active]) c(); };
function hook() {
  if (hooked) return; hooked = true;
  process.on('exit', closeAll); // also runs after an uncaught error
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => { closeAll(); process.exit(code); });
}

// Starts Edge with a reusable profile. Pass every flag except --user-data-dir and the start URL (about:blank is added).
export function launchEdge(exe, args) {
  const s = takeSlot();
  const br = spawn(exe, [...args, '--edge-skip-compat-layer-relaunch', ...(process.env.EDGE_EXTENSIONS ? [] : ['--disable-extensions']), `--user-data-dir=${s.dir}`, 'about:blank'], { stdio: 'ignore', env: { ...process.env, TEMP: s.tmp, TMP: s.tmp } });
  fs.writeFileSync(path.join(s.lock, 'edge'), String(br.pid ?? 0));
  let closed = false;
  const close = () => {
    if (closed) return; closed = true; active.delete(close);
    killTree(br.pid);
    try { emptyDir(s.tmp); } catch { /* ignore */ }
    try { fs.rmSync(s.lock, { recursive: true, force: true }); } catch { /* ignore */ }
  };
  active.add(close); hook();
  return { br, dir: s.dir, close };
}
