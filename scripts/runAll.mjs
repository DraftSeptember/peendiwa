// P3: every check suite, one at a time, each against its own fresh dev server.
//   node scripts/runAll.mjs [--only gi4,n7] [--skip n8] [--timeout-min 60] [--keep-shots] [--no-retry]
// Why: run side by side, the suites broke each other (one build folder, the Edge profile slots, port 5197 without --strictPort), and a dev server left
// running through several merges served an old lang.js (false TH and Rest fails). So, for each suite in turn:
//   a free port (asked from the OS, then checked that nothing answers there) -> vite --port <it> --strictPort, from this folder -> one warm-up page load
//   -> the suite with G7URL=http://localhost:<port>/?debug -> the server is stopped. The next suite gets a new server.
// A suite is rerun once on its own when only gi4's load / move times failed (gi4, or n3 / n4 that run gi4Checks inside; the times depend on what else the machine is doing), unless --no-retry.
// At the end: the shots the suites rewrote (docs/cards/shots-*) are restored with git checkout (only files that had no change of yours before the run;
// --keep-shots leaves them), new untracked shots are listed, and the summary table is printed and written next to the logs (.cache/runAll/<time>/).
// Exit code 0 only when every suite printed ALL OK. One runAll per folder at a time (.cache/runAll.lock).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { portFree } from './viteGuard.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const SUITES = [
  ['gi1', 'gi1Check.mjs'], ['gi2', 'gi2Check.mjs'], ['gi3b1', 'gi3b1Checks.mjs'], ['gi3b2', 'gi3b2Checks.mjs'], ['gi3b3', 'gi3b3Checks.mjs'], ['gi4', 'gi4Checks.mjs'], ['d1', 'd1Checks.mjs'], ['boot', 'bootChecks.mjs'], ['b1', 'b1Checks.mjs'], ['b2', 'b2Checks.mjs'],
  ['n1', 'n1Checks.mjs'], ['n3', 'n3Checks.mjs'], ['n4', 'n4Checks.mjs'], ['n6', 'n6Checks.mjs'], ['n7', 'n7Checks.mjs'], ['n8', 'n8Checks.mjs'], ['n9', 'n9Checks.mjs'],
  ['n10', 'n10Checks.mjs'], ['n12', 'n12Checks.mjs'], ['n14', 'n14Checks.mjs'], ['n15', 'n15Checks.mjs'], ['n16', 'n16Checks.mjs'], ['n17', 'n17Checks.mjs'], ['n18', 'n18Checks.mjs'], ['n19', 'n19Checks.mjs'], ['b3', 'b3Checks.mjs'], ['f3', 'f3Checks.mjs'], ['f4', 'f4Checks.mjs'], ['m1', 'm1Checks.mjs'], ['m1b', 'm1bChecks.mjs'], ['c7', 'c7Checks.mjs'], ['a4', 'a4Checks.mjs'], ['cc1', 'cc1Checks.mjs'], ['hm2', 'hm2Checks.mjs'],
];
const NODE_ONLY = new Set(['gi1', 'gi2']);   // json / data checks: no browser, no server
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, list = k => (arg(k) || '').split(',').map(s => s.trim()).filter(Boolean);
const only = list('--only'), skip = list('--skip'), TIMEOUT = Number(arg('--timeout-min') || 60) * 60e3, KEEP = process.argv.includes('--keep-shots'), RETRY = !process.argv.includes('--no-retry');
const unknown = [...only, ...skip].filter(id => !SUITES.some(([s]) => s === id));
if (unknown.length) { console.log(`unknown suite(s): ${unknown.join(', ')} (known: ${SUITES.map(s => s[0]).join(' ')})`); process.exit(2); }
const run = SUITES.filter(([id]) => (!only.length || only.includes(id)) && !skip.includes(id));

// ---- one runAll per folder
const lock = path.join(root, '.cache', 'runAll.lock'); fs.mkdirSync(path.dirname(lock), { recursive: true });
try { const pid = Number(fs.readFileSync(lock, 'utf8')); if (pid && pid !== process.pid) { try { process.kill(pid, 0); console.log(`another runAll (pid ${pid}) is running in this folder: wait for it (suites side by side break each other)`); process.exit(2); } catch { /* stale */ } } } catch { /* none */ }
fs.writeFileSync(lock, String(process.pid));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), logDir = path.join(root, '.cache', 'runAll', stamp); fs.mkdirSync(logDir, { recursive: true });

// ---- the shots that already had changes of yours (left alone at the end)
const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
const shotStatus = () => git('status', '--porcelain', '--untracked-files=all', '--', 'docs/cards').stdout.split('\n').filter(l => /docs\/cards\/shots-/.test(l)).map(l => [l.slice(0, 2), l.slice(3).replace(/^"|"$/g, '')]);
const dirtyBefore = new Set(shotStatus().map(([, p]) => p));

// ---- a fresh dev server on a free port
const osPort = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
let server = null;
const killServer = async () => { if (!server) return; const s = server; server = null; if (s.exitCode === null) { s.kill(); for (let i = 0; i < 50 && s.exitCode === null && !s.signalCode; i++) await sleep(100); if (s.exitCode === null && process.platform === 'win32') spawnSync('taskkill', ['/PID', String(s.pid), '/T', '/F'], { stdio: 'ignore' }); } };
async function startServer(log) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const port = await osPort(); if (!(await portFree(port))) continue;
    const s = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
    s.stdout.on('data', d => { out += d; }); s.stderr.on('data', d => { out += d; });
    let ok = false; for (let i = 0; i < 300 && s.exitCode === null; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) { ok = true; break; } } catch { /* starting */ } await sleep(100); }
    if (ok && s.exitCode === null) { server = s; fs.appendFileSync(log, `[runAll] vite ${port} (pid ${s.pid})\n${out}\n`); return port; }
    fs.appendFileSync(log, `[runAll] vite on ${port} did not start (exit ${s.exitCode}):\n${out}\n`); if (s.exitCode === null) s.kill();
  }
  throw new Error('no dev server after 5 tries');
}
function warm(url, log) {   // one page load: vite's first transform of every module happens here, not inside a suite's timed first load
  const body = path.join(logDir, 'warm.js'); fs.writeFileSync(body, 'return 1;\n');
  const r = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1180x820', '-', body], { cwd: root, encoding: 'utf8', env: { ...process.env, G7URL: url, G7TIMEOUT: '120' }, timeout: 180e3 });
  fs.appendFileSync(log, `[runAll] warm-up: ${(r.stdout || '').trim().split('\n').slice(-2).join(' | ')}\n`);
}
function runSuite(file, env, log) {
  return new Promise(res => {
    const t0 = Date.now(), p = spawn(process.execPath, [`scripts/${file}`], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = '';
    p.stdout.on('data', d => { out += d; fs.appendFileSync(log, d); }); p.stderr.on('data', d => { err += d; fs.appendFileSync(log, d); });
    const tm = setTimeout(() => { fs.appendFileSync(log, `\n[runAll] TIMEOUT after ${TIMEOUT / 60e3} min\n`); if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else p.kill('SIGKILL'); }, TIMEOUT);
    p.on('close', code => { clearTimeout(tm); res({ code, out, err, s: (Date.now() - t0) / 1000 }); });
  });
}
const verdict = r => {
  const lines = r.out.split('\n').map(l => l.trimEnd()), last = lines.filter(Boolean).pop() || '', fails = lines.filter(l => /^\s*FAIL\b/.test(l));
  const ok = r.code === 0 && /ALL OK\s*$/.test(last);
  return { ok, pass: lines.filter(l => /^\s*PASS\b/.test(l)).length, fails, last: last.slice(0, 160) || (r.err.trim().split('\n').pop() || '').slice(0, 160) };
};
const onlyTiming = v => v.fails.length > 0 && v.fails.every(l => {   // gi4: a first load over 3 s, or a zone move over 1 s with its calls and tris in budget
  if (/^\s*FAIL gi4Checks(\.mjs)?: \d+ FAILED\s*$/.test(l)) return true;   // n3 / n4 run gi4Checks inside: its summary line (its own FAIL lines follow and are judged here)
  const n = l.match(/^\s*FAIL gi4Checks\.mjs: (.*)$/); if (n) return n[1].split(' | ').every(p => onlyTiming({ fails: [p.replace(/,\s*$/, '')] }));
  if (/first load \d+ ms/.test(l) || /^\s*\d+ FAILED\s*$/.test(l)) return true;
  const m = l.match(/move (\d+) ms \(max 1000\), (\d+) calls \(max 100\), ([\d.]+)k tris/); return !!m && Number(m[2]) <= 100 && Number(m[3]) <= 120;
});

// ---- the run
process.on('SIGINT', async () => { await killServer(); try { fs.rmSync(lock); } catch { /* gone */ } process.exit(130); });
const rows = [], T0 = Date.now();
console.log(`runAll: ${run.map(s => s[0]).join(' ')} · logs in ${path.relative(root, logDir)}`);
for (const [id, file] of run) {
  let tries = 0, res, v, port = '-';
  while (true) {
    tries++; const log = path.join(logDir, `${id}${tries > 1 ? '-rerun' : ''}.log`); fs.writeFileSync(log, '');
    const env = { ...process.env };
    try {
      if (!NODE_ONLY.has(id)) { port = await startServer(log); env.G7URL = `http://localhost:${port}/?debug`; warm(env.G7URL, log); }
      res = await runSuite(file, env, log);
    } catch (e) { res = { code: 1, out: `FAIL runAll: ${e.message}\n`, err: '', s: 0 }; }
    await killServer(); v = verdict(res);
    if (!v.ok && RETRY && tries === 1 && onlyTiming(v)) { console.log(`  ${id}: only gi4's load / move times failed (${v.fails.length}): rerun once on its own`); continue; }
    break;
  }
  rows.push({ id, port, tries, ...v, s: res.s });
  console.log(`${v.ok ? 'OK  ' : 'FAIL'} ${id.padEnd(6)} ${String(Math.round(res.s)).padStart(5)} s  port ${port}  ${v.pass} pass, ${v.fails.length} fail${tries > 1 ? ' (rerun)' : ''}  ${v.ok ? '' : '· ' + (v.fails[0] || v.last).trim().slice(0, 200)}`);
}

// ---- the shots back, the summary
const changed = shotStatus(), restore = changed.filter(([st, p]) => st.trim() === 'M' && !dirtyBefore.has(p)).map(([, p]) => p), fresh = changed.filter(([st, p]) => st === '??' && !dirtyBefore.has(p)).map(([, p]) => p);
if (!KEEP && restore.length) for (let i = 0; i < restore.length; i += 100) git('checkout', '--', ...restore.slice(i, i + 100));
const all = rows.every(r => r.ok) && rows.length === run.length;
const md = [`# runAll ${stamp}`, '', `Folder: ${root} · ${git('rev-parse', '--short', 'HEAD').stdout.trim()} on ${git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim()} · ${Math.round((Date.now() - T0) / 60e3)} min`, '',
  '| suite | result | pass | fail | time | port | first fail / last line |', '|---|---|---|---|---|---|---|',
  ...rows.map(r => `| ${r.id} | ${r.ok ? 'ALL OK' : 'FAIL'}${r.tries > 1 ? ' (rerun)' : ''} | ${r.pass} | ${r.fails.length} | ${Math.round(r.s)} s | ${r.port} | ${(r.ok ? r.last : (r.fails[0] || r.last)).trim().replace(/\|/g, '/').slice(0, 220)} |`),
  '', `Shots: ${KEEP ? `kept (${restore.length} changed)` : `${restore.length} restored with git checkout`}${dirtyBefore.size ? `, ${dirtyBefore.size} that had your changes left alone` : ''}${fresh.length ? `; new untracked (not removed): ${fresh.slice(0, 20).join(', ')}${fresh.length > 20 ? ' ...' : ''}` : ''}`,
  '', all ? 'ALL OK' : `FAILED: ${rows.filter(r => !r.ok).map(r => r.id).join(', ')}`].join('\n');
fs.writeFileSync(path.join(logDir, 'summary.md'), md + '\n');
console.log('\n' + md);
try { fs.rmSync(lock); } catch { /* gone */ }
process.exit(all ? 0 : 1);
