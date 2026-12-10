// N8 shots and layout probe: scripts/n8Checks.mjs prepends `const SHOT = '<name>', LANG = 'en' | 'th';` and runs this through g7Shot.mjs (FREEZE=1), which photographs the page after it returns.
// Each case puts the game in one state (every panel and HUD the new UI kit dresses), then the probe lists every HUD box on screen: its rectangle, whether it is a button and whether a tap at its
// centre reaches it (elementFromPoint). n8Checks.mjs fails on two boxes that overlap and on a button that cannot be hit.
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], step = (n, dt = 1 / 60) => g.step(n, dt);
const lang = await import('/src/data/lang.js'), D = (await import('/src/data/island.json')).default, phone = innerWidth < 600;
localStorage.clear(); lang.setLang(LANG === 'th' ? 'th' : 'en');
if (!phone) for (const ty of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(ty, { code: 'ShiftLeft', key: 'Shift', bubbles: true }));   // a keyboard player: the key caps show (a touch player never sees them)
const shown = e => { if (!e?.isConnected) return false; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
const face = (x, z, tx, tz, pitch = 0.12) => { const yaw = Math.atan2(tx - x, tz - z); g.teleport(x, z, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = pitch; };
const loadBook = async () => { g.journal.show(); for (let i = 0; i < 60 && !g.journal.open; i++) await w(50); await w(150); };
const out = { shot: SHOT, lang: LANG };

if (SHOT === 'walk' || SHOT === 'climb') {   // by the Easy boulder: its label, the Look pill, the corner pebbles, the place
  g.goto('woods'); step(5); const b = g.spots.find(q => q.id === 'easy'); g.teleport(b.marker.x + 0.8, b.marker.z + 0.5, 0); step(30); await w(150);
  if (SHOT === 'climb') { $$('.bub').find(shown)?.click(); step(40); await w(100); step(90); out.mode = g.modes.mode; }
}
if (SHOT === 'journal' || SHOT === 'map') { g.goto('coast'); step(10); await loadBook(); $(`.jr-back [data-k=tab-${SHOT === 'map' ? 0 : 1}]`)?.click(); await w(250); }
if (SHOT === 'gear') { g.goto('coast'); step(10); for (let i = 0; i < 80 && !g.n9; i++) { await w(100); step(2); } g.n9.toggle(); await w(250); }
if (SHOT === 'shop') {
  g.goto('camp'); step(60); for (let i = 0; i < 100 && !g.n9?.shop; i++) { await w(100); step(2); }
  const [px, pz] = g.n9.stall, f = Math.atan2(5 - px, 178 - pz); g.teleport(px + Math.sin(f) * 7.5, pz + Math.cos(f) * 7.5, f + Math.PI); step(30); g.n9.shop.open(); await w(250);
}
if (SHOT === 'toast') { g.goto('coast'); step(10); await loadBook(); g.journal.hide(); await w(100); dispatchEvent(new CustomEvent('perk:unlock', { detail: { key: 'silentFeet' } })); await w(300); }
if (SHOT === 'belay') { g.goto('crags'); step(5); const r = g.leads[0]; g.hero.teleport(r.marker.x + 1.2, r.marker.z + 1.2, 0); step(5); out.ok = g.belay.start(r.id); step(60 * 5); await w(100); out.mode = g.modes.mode; }
if (SHOT === 'camp' || SHOT === 'decorate') {
  const C = g.camp; g.goto('home'); step(20); await C.ready();
  if (SHOT === 'camp') { const [fx, fz] = C.L.fire; g.teleport(fx - 3.4, fz + 1.5, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; g.cam.st.pitch = 0.05; step(30); C.fire.build(); for (let i = 0; i < 200; i++) step(2); C.fire.addWood(); for (let i = 0; i < 40; i++) step(2); }
  else { g.teleport(-1, 204, Math.PI * 0.5); g.cam.st.yaw = Math.PI * 0.5; g.cam.st.pitch = 0.45; step(30); C.placer.enter(); C.placer.select('lantern'); C.placer.aimAt(3.5, 206); for (let i = 0; i < 20; i++) step(2); }
}
if (SHOT === 'boat') { const B = g.dws; g.goto('azure'); step(30); B.board(); for (let t = 0; t < 60 * 60 && B.mode !== 'out'; t++) step(1); step(30); out.mode = B.mode; }
if (SHOT === 'pitch') {   // the Monolith: leading pitch 2, the height chip and the pitch pills
  g.goto('wallbase'); step(2); await g.loadPitch(); step(10);
  const d = g.pitch.debug, C = () => g.climb; Object.assign(d.st, { joined: true, mode: 'ready', k: 1, next: 2 }); const r = d.byId.m2; g.teleport(r.marker.x, r.marker.z + 0.8, Math.PI); step(5); d.lead(2);
  for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
  const wl = C().walls.m2, i = Math.round(wl.holds.length * 0.45), y = wl.holds[i].pos.y, clips = g.climb.leadMode.walls.get('m2').bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i);
  window.__l1b.stance('m2', i, clips, 90); step(90); out.mode = g.modes.mode;
}
if (SHOT === 'trail' || SHOT === 'look') {   // the last cairn of the Shoreline Loop (its stamp, the progress note); the middle of the Look at the sea arch (its caption)
  const sv = await import('/src/core/save.js'), H = await g.loadHike(); step(2);
  if (SHOT === 'trail') {
    const t = H.trails.find(q => q.id === 'shore'), last = t.list.length - 1; sv.setHike(h => { h.trails.shore = { got: [...Array(last).keys()], done: null }; });
    const c = t.list[last], b = t.list[last - 1]; g.goto('coast'); face(b.x, b.z, c.x, c.z, 0.15); step(4); g.teleport(c.x, c.z, Math.atan2(c.x - b.x, c.z - b.z)); step(40);
  } else {
    const p = D.poi.find(q => q.id === 'sea-arch'); g.goto(p.zone); face(p.at[0], p.at[1], p.look[0], p.look[1]); step(8); await w(40); H.poi.look(p.id); for (let i = 0; i < 150; i++) step(1);
  }
}
if ($('#dbg')) $('#dbg').style.display = 'none';   // the debug line (fps, calls) is not part of the game's UI
step(2); g.draw(); await w(150);

// ---- the probe: every HUD box on screen
const PANEL = '.jr-back, .n9b', panelOpen = $$(PANEL).find(shown);
const pick = $$('#ui .inked, #ui button, body > .inked, body > button, #rope, .toast, #belayring, #placecard, #hikenote, [data-hud]').filter(e => !e.closest('#dbg, #load, #stick') && shown(e));
const top = pick.filter(e => !pick.some(o => o !== e && o.contains(e)));   // the outermost box of each piece of HUD
const name = e => (e.id ? '#' + e.id : '.' + [...e.classList].filter(c => c !== 'inked').join('.')) + (e.getAttribute('aria-label') ? ` "${e.getAttribute('aria-label').slice(0, 24)}"` : e.textContent.trim() ? ` "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 24)}"` : '');
const hit = b0 => { const b = b0.querySelector(':scope > .mlb') || b0, r = b.getBoundingClientRect(), x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), q = document.elementFromPoint(x, y); return !!q && (q === b0 || b0.contains(q)); };   // (a zone on the journal's map is tapped on its paper name tag)
out.items = top.map(e => { const r = e.getBoundingClientRect(); return { n: name(e), r: [r.left, r.top, r.right, r.bottom].map(Math.round), world: e.classList.contains('bub') || !!e.closest('[data-world]'), panel: !!e.matches(PANEL) }; });
// overlaps (1 px slack for the ink's own wobble); an open card covers the world on purpose, so with a card up only the card's own buttons are looked at
const ov = [], R = out.items.filter(i => !i.panel);
if (!panelOpen) for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) { const p = R[a].r, q = R[b].r; if (p[0] < q[2] - 1 && q[0] < p[2] - 1 && p[1] < q[3] - 1 && q[1] < p[3] - 1) ov.push(`${R[a].n} x ${R[b].n}`); }
out.overlaps = ov;
const btns = (panelOpen ? $$(PANEL).filter(shown).flatMap(p => [...p.querySelectorAll('button')]) : $$('button')).filter(b => shown(b) && !b.disabled && !b.closest('#dbg'));
const scrolled = $$('.jr-back *, .n9b *').map(e => [e, e.scrollTop]);
out.buttons = btns.map(b => { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return { n: name(b), hit: hit(b) }; });   // (a button below a card's fold is scrolled to first, as a player would)
for (const [e, y] of scrolled) e.scrollTop = y;   // and back to the top for the photo
out.offscreen = top.filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(name);
out.panels = $$(PANEL).filter(shown).length;
return out;
