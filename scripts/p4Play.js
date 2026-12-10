// P4 playthrough QA (runs through scripts/g7Shot.mjs: the body is async and has `g = __game`; put `const CASE = {...};` in front of it, see docs/cards/P4.md "วิธีรัน").
// CASE: { name: 'ui', lang: 'en' | 'th', stop?: '<screen>' }  every screen a player reaches (the HUD pebbles, every journal tab, gear, shop, boards, training, massage, the plaza,
//         My Camp and Decorate, the scan, photo mode, wild camps, places to see, the boat, a belay, a boulder): on each, an audit of the page: buttons covered by something else
//         (a click would miss), buttons off the screen, buttons overlapping, text that overflows its button, English left in the Thai UI, console errors, calls and tris.
//         stop = end on that screen (for its screenshot).
//       { name: 'walk' }  real key input along every trail link and every hike, and a stroll in 8 directions from every zone spawn: stuck spots, falls, budget every 0.5 s,
//         and the time of each zone change.
const sleep = ms => new Promise(r => setTimeout(r, ms)), step = (n = 1, dt = 1 / 30) => g.step(n, dt), sim = s => step(Math.round(s * 30));
const settle = async () => { g.draw(); await sleep(120); g.draw(); await sleep(60); };
const D = await (await fetch('/src/data/island.json')).json(), lang = await import('/src/data/lang.js');
const errs = []; { const ce = console.error.bind(console); console.error = (...a) => { errs.push(a.map(x => (x && x.message) || String(x)).join(' ').slice(0, 240)); ce(...a); }; addEventListener('error', e => errs.push('error: ' + (e.message || e.error))); addEventListener('unhandledrejection', e => errs.push('rejection: ' + (e.reason?.message || e.reason))); }
const key = async (code, hold = 0) => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); if (hold) sim(hold); dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); await settle(); };

// ---------- the page audit
const shown = e => { const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return null; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return null; } return r; };
const name = e => { if (!e) return 'nothing'; const t = (e.getAttribute?.('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28); return `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.classList?.length ? '.' + [...e.classList].slice(0, 2).join('.') : ''}${t ? ` "${t}"` : ''}`; };
const clipBox = e => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (/(auto|scroll|hidden)/.test(cs.overflow + cs.overflowY + cs.overflowX)) return n.getBoundingClientRect(); } return null; };
const ALLOW = /^(PEENDIWA|OK|[A-Z]|Esc|Enter|Shift|WASD|[VvD]\d+\+?|5\.\d+[abcd]?\+?|\d+[a-z]?|f\/\d.*|\d+ ?mm|ISO.*|AUTO|PRO|EV.*|km|m|s|x\d+|#\w+)$/;
function audit(screen) {
  const W = innerWidth, H = innerHeight, out = [], btn = [...document.querySelectorAll('button, [role=button], a[href], input, select')].map(e => [e, shown(e)]).filter(([, r]) => r);
  for (const [e, r] of btn) {
    const cb = clipBox(e); if (cb && (r.bottom < cb.top + 2 || r.top > cb.bottom - 2 || r.right < cb.left + 2 || r.left > cb.right - 2)) continue;   // scrolled out of its list: fine
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push({ k: 'offscreen', what: name(e), box: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    const cx = Math.min(W - 1, Math.max(0, (r.left + r.right) / 2)), cy = Math.min(H - 1, Math.max(0, (r.top + r.bottom) / 2)), at = document.elementFromPoint(cx, cy);
    if (at && !e.contains(at) && !at.contains(e) && at.tagName !== 'CANVAS') out.push({ k: 'covered', what: name(e), by: name(at.closest('button, [class]') || at) });
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 3 && e.clientWidth > 0) out.push({ k: 'text-overflow', what: name(e), w: [e.clientWidth, e.scrollWidth] });
  }
  for (let i = 0; i < btn.length; i++) for (let j = i + 1; j < btn.length; j++) {
    const [a, ra] = btn[i], [b, rb] = btn[j]; if (a.contains(b) || b.contains(a)) continue; const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ix > 2 && iy > 2 && ix * iy > 0.2 * Math.min(ra.width * ra.height, rb.width * rb.height)) out.push({ k: 'overlap', what: name(a), with: name(b) });
  }
  // text that leaves the screen (any element with its own text)
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), en = new Set();
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const s = n.textContent.replace(/\s+/g, ' ').trim(); if (!s || !n.parentElement || n.parentElement.closest('script, style, #dbg')) continue; const r = shown(n.parentElement); if (!r) continue;
    if (lang.lang === 'th' && /[A-Za-z]{3,}/.test(s) && !/[฀-๿]/.test(s) && !s.split(/[\s·,:/()]+/).every(w => !w || ALLOW.test(w))) en.add(s.slice(0, 60));
    if ((r.right > W + 2 || r.left < -2 || r.bottom > H + 2) && !clipBox(n.parentElement)) out.push({ k: 'text-offscreen', what: name(n.parentElement), box: [r.left, r.top, r.right, r.bottom].map(Math.round) });
  }
  if (en.size) out.push({ k: 'english-in-thai', what: [...en].slice(0, 12) });
  if (errs.length) out.push({ k: 'console', what: errs.splice(0) });
  g.draw(); const st = { calls: g.stats.calls, tris: g.stats.tris }; if (st.calls > 100 || st.tris > 120000) out.push({ k: 'budget', what: st });
  return { screen, zone: g.here, ...st, pills: btn.filter(([e]) => !e.closest('#hud, .card, .jin') && !e.classList.contains('peb')).map(([e]) => name(e)).slice(0, 8), issues: out };
}

// ---------- the screens
const R = [], STOP = CASE.stop, S0 = () => g.state;
let stopped = false;
async function visit(screen, go, close) {
  if (stopped) return;
  try { await go(); await settle(); R.push(audit(screen)); } catch (e) { R.push({ screen, issues: [{ k: 'exception', what: String(e?.stack || e).slice(0, 400) }] }); }
  if (STOP === screen) { stopped = true; return; }
  try { if (close) await close(); await settle(); } catch (e) { R.push({ screen: screen + ' (close)', issues: [{ k: 'exception', what: String(e?.stack || e).slice(0, 300) }] }); }
}
const pills = () => [...document.querySelectorAll('button')].filter(b => shown(b) && !b.closest('.card, .jin, #placecard') && !b.classList.contains('peb') && !b.classList.contains('wpeb'));
const clickPill = async (re) => { const p = pills(), b = re ? p.find(x => re.test(x.textContent + ' ' + (x.className || ''))) : p[0]; if (!b) throw new Error('no pill' + (re ? ' ' + re : '') + '; visible: ' + p.map(name).join(', ')); b.click(); step(3); await settle(); return name(b); };
const near = async (zone, x, z, yaw = 0) => { if (g.here !== zone) { g.goto(zone); sim(0.5); await settle(); } g.teleport(x, z, yaw); g.cam.st.yaw = yaw; sim(0.8); await settle(); };
const peb = re => [...document.querySelectorAll('.wpeb, .peb')].find(b => shown(b) && re.test((b.className || '') + ' ' + b.textContent + ' ' + (b.getAttribute('aria-label') || '')));
const esc = () => key('Escape');
const toWalk = async () => { for (let k = 0; k < 3 && g.modes.mode !== 'walk'; k++) { if (k) document.getElementById('climbback')?.click(); else await esc(); for (let i = 0; i < 40 && g.modes.mode !== 'walk'; i++) sim(0.25); } await settle(); };   // let go (Esc): a fall, a landing, a walk; else the back pebble

if (CASE.name === 'ui') {
  lang.setLang(CASE.lang); await Promise.all([g.loadTrain?.(), g.loadBoards?.(), g.loadSocial?.(), g.loadHike?.(), g.loadScan?.(), g.loadNature?.()].filter(Boolean));
  await visit('start', async () => { sim(1); });
  await visit('coast-walk', async () => { g.goto('coast'); sim(1.5); });
  // the walk pebbles, each opened and closed
  for (const [nm, sel] of [['journal', '[aria-keyshortcuts=J]'], ['map', null], ['gear', '[aria-keyshortcuts=I]']]) await visit('peb-' + nm, async () => { step(2); const b = sel ? document.querySelector('.wpeb' + sel) : [...document.querySelectorAll('.wpeb')].find(e => e.getAttribute('aria-label') === lang.t('openMap')); if (!b || !shown(b)) throw new Error('no pebble ' + nm); b.click(); step(3); }, esc);
  // every journal tab
  for (let i = 0; i < 6; i++) await visit('journal-tab' + i, async () => { g.journal.show(); await g.journal.load?.(); await settle(); const tabs = [...(g.journal.el?.querySelectorAll('.tabs button') || [])]; if (!tabs[i]) throw new Error('no tab ' + i + ' of ' + tabs.length); tabs[i].click(); step(2); }, async () => g.journal.hide());
  await visit('photo', async () => { step(2); const b = peb(/campeb/); if (!b) throw new Error('no camera pebble'); b.click(); await sleep(600); step(3); }, async () => { g.photo?.close?.(); });
  await visit('scan', async () => { await key('KeyQ'); step(10); }, async () => { await key('KeyQ'); if (g.scan?.on) g.scan.stop?.(); });
  // Basecamp: the shop, the boards, the training corner and the massage hut, the plaza, the boat at the dock
  await visit('shop-pill', async () => { const [x, z] = g.n9.stall; await near('camp', x, z + 2.2, Math.PI); });
  await visit('shop', async () => { await clickPill(); }, esc);
  for (const s of (g.boards?.spots || []).slice(0, 3)) {
    await visit('board-pill ' + s.id, async () => { const yaw = s.yaw ?? 0; await near(s.zone || 'camp', s.pos[0] + Math.sin(yaw) * 2, s.pos[1] + Math.cos(yaw) * 2, yaw + Math.PI); });
    await visit('board ' + s.id, async () => { await clickPill(/board|บอร์ด|note|ดู/i); }, esc);
  }
  for (const k of Object.keys(g.train?.pills || {})) {
    await visit('train-pill ' + k, async () => { const s = g.train.stand(k); await near('camp', s.x, s.z, s.yaw); });
    await visit('train ' + k, async () => { await clickPill(); step(20); }, async () => { await esc(); await esc(); g.setMode('walk'); });
  }
  await visit('plaza', async () => { await near('camp', D.plaza.at[0] + 2, D.plaza.at[1] + 3, Math.PI); });
  await visit('plaza-pill', async () => { const p = g.social.bumpables().filter(o => o.kind === 'plaza')[0]; if (!p) throw new Error('nobody to bump'); const a = Math.atan2(S0().x - p.x, S0().z - p.z); g.teleport(p.x + Math.sin(a) * 1.6, p.z + Math.cos(a) * 1.6, a + Math.PI); g.cam.st.yaw = a + Math.PI; sim(0.6); await settle(); await clickPill(/bump|ชน|กำปั้น/i); step(10); }, async () => { sim(3); });
  // My Camp: the tent, the fire, Decorate
  await visit('home', async () => { g.goto('home'); sim(1); await g.camp.ready(); g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; sim(1); });
  await visit('decorate', async () => { g.camp.placer.enter(); step(5); }, async () => { await esc(); g.camp.placer.exit?.(); g.setMode('walk'); });
  await visit('home-pills', async () => { for (const [x, z] of [[-1, 200], [2, 203], [-3, 206]]) { g.teleport(x, z, Math.PI); sim(0.6); if (pills().length) break; } });
  // the hiking: a wild camp, a place to see
  for (const c of D.wildCamps.slice(0, 1)) await visit('wildcamp ' + c.id, async () => { await near(c.zone, c.at[0], c.at[1], 0); });
  for (const p of D.poi.slice(0, 2)) {
    await visit('poi-pill ' + p.id, async () => { await near(p.zone, p.at[0], p.at[1], 0); });
    await visit('poi ' + p.id, async () => { await clickPill(); sim(2); }, async () => { await esc(); sim(3); });
  }
  // climbing: a boulder in the woods (walk up to its marker), a lead route with Nok's belay at the crags
  const front = w => Math.atan2(-w.front.x, -w.front.z);
  await visit('boulder-pill', async () => { const w = g.zones.get('woods').walls[0]; await near('woods', w.marker.x, w.marker.z, w.front ? front(w) : Math.PI); });
  await visit('boulder', async () => { await key('KeyE'); sim(3); }, toWalk);
  await visit('lead-pill', async () => { const w = g.crag.routes[0]; await near('crags', w.marker.x, w.marker.z, front(w)); });
  await visit('lead', async () => { await key('KeyE'); sim(3); }, toWalk);
  await visit('azure', async () => { g.goto('azure'); sim(1.5); });
  await visit('dws-boat', async () => { await clickPill(/boat|เรือ/i); for (let i = 0; i < 120 && !pills().length; i++) sim(0.25); }, async () => { for (let i = 0; i < 160 && g.dws.on; i++) { if (i % 20 === 0) (pills().find(x => /Row back|พาย/.test(x.textContent)) || { click: () => g.dws.rowBack() }).click(); sim(0.25); } await settle(); });
  await visit('wallbase', async () => { g.goto('wallbase'); sim(1.5); });
  await visit('summit', async () => { g.goto('summit'); sim(1.5); });
  await visit('home-first', async () => { g.goto('home'); sim(1.5); g.teleport(...D.zones.find(z => z.id === 'home').spawn.pos, 0); sim(1); });   // My Camp straight from the summit: the spawn's view
  return { lang: lang.lang, size: [innerWidth, innerHeight], screens: R };
}

if (CASE.name === 'walk') {
  await Promise.all([g.loadNature?.(), g.loadHike?.()].filter(Boolean));
  const out = { zoneMs: {}, stuck: [], falls: [], over: [], samples: 0, worst: { calls: 0, tris: 0 }, legs: [] }, K = g.input.keys, S = g.state;
  for (const id of ['coast', 'camp', 'home', 'woods', 'crags', 'wallbase', 'azure', 'coast']) { const t0 = performance.now(); g.goto(id); g.draw(); out.zoneMs[id] = Math.round(performance.now() - t0); sim(0.5); }
  const sample = tag => { g.draw(); out.samples++; const c = g.stats.calls, t = g.stats.tris; if (c > out.worst.calls) out.worst.calls = c; if (t > out.worst.tris) out.worst.tris = t; if (c > 100 || t > 120000) out.over.push({ tag, at: [S.x, S.z].map(Math.round), zone: g.here, calls: c, tris: t }); };
  // walk a polyline with real input (W held, Shift = run); stuck = less than 0.4 m in 2.5 s while held; a fall = the hero below the ground or NaN
  async function walk(tag, pts, run = true) {
    const [x0, z0] = pts[0]; g.teleport(x0, z0, 0); sim(0.3); let i = 1, still = 0, last = [S.x, S.z], f = 0, stuckHere = 0;
    K.add('KeyW'); if (run) K.add('ShiftLeft');
    while (i < pts.length && f < 30 * 400) {
      const [tx, tz] = pts[i]; if (Math.hypot(tx - S.x, tz - S.z) < 1.2) { i++; continue; }
      g.cam.st.yaw = Math.atan2(tx - S.x, tz - S.z); step(1); f++;
      if (!Number.isFinite(S.x + S.y + S.z) || S.y < g.ground(S.x, S.z) - 0.5) { out.falls.push({ tag, at: [S.x, S.y, S.z].map(v => +(+v).toFixed(1)), ground: +g.ground(S.x, S.z).toFixed(1) }); break; }
      if (f % 15 === 0) sample(tag);
      if (f % 75 === 0) { const d = Math.hypot(S.x - last[0], S.z - last[1]); last = [S.x, S.z]; if (d < 0.4 && g.setMode && !g.modes.uiOpen) { out.stuck.push({ tag, at: [S.x, S.z].map(v => +v.toFixed(1)), to: [tx, tz], zone: g.here, slope: +g.slopeAt(S.x, S.z).toFixed(2) }); g.teleport(tx, tz, 0); i++; if (++stuckHere > 6) break; } }
    }
    K.delete('KeyW'); K.delete('ShiftLeft'); out.legs.push({ tag, frames: f, done: i >= pts.length });
  }
  for (const t of D.trails) { await walk('trail ' + t.id, t.points); await walk('trail ' + t.id + ' back', [...t.points].reverse()); }
  for (const h of D.hikes) await walk('hike ' + h.id, h.points);
  for (const Z of g.zones.values()) { const [sx, sz] = Z.z.spawn.pos; for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; await walk(`stroll ${Z.z.id} ${a}`, [[sx, sz], [sx + Math.sin(ang) * 25, sz + Math.cos(ang) * 25]], false); } }
  out.firstLoadMs = g.firstLoadMs; out.errors = errs.splice(0);
  return out;
}
