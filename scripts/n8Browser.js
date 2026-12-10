// N8 panels and button states, run by scripts/n8Checks.mjs through g7Shot.mjs (FREEZE=1) once per size. Returns { res: [[pass, message], ...] }.
// One panel at a time (J over Gear, I over the journal, the shop then J), Esc closes each, the open card's close button can be hit and nothing lies over it, focus goes back to the opener,
// the corner pebbles in order with their key caps (keyboard only), hover / press / focus styles on every button on screen, the place card in EN and TH.
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], step = (n, dt = 1 / 60) => g.step(n, dt);
const key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c === 'Escape' ? 'Escape' : c.replace(/^Key/, '').toLowerCase(), bubbles: true }));
const lang = await import('/src/data/lang.js'), phone = innerWidth < 600, res = [], ok = (c, m) => res.push([!!c, m]);
const shown = e => { if (!e?.isConnected) return false; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
const hit = b => { const r = b.getBoundingClientRect(), q = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!q && (q === b || b.contains(q)); };
const open = () => $$('.jr-back, .n9b').filter(shown), jOpen = () => !!g.journal.open, gOpen = () => $('.n9b')?.style.display === 'flex', cur = () => $('.jr-back [aria-current=true][data-k^=tab-]')?.dataset.k;
localStorage.clear(); lang.setLang('en'); if ($('#dbg')) $('#dbg').style.display = 'none';
g.goto('coast'); step(10); for (let i = 0; i < 80 && !g.n9; i++) { await w(100); step(2); } step(5); await w(100);
const peb = () => $$('#hud-tr > .wpeb').filter(shown).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top), lab = b => b.getAttribute('aria-label');

// the corner pebbles: journal, gear, map (and music when sound is on), top to bottom, 68 px apart, in the top-right corner; key caps only for a keyboard player
{ const p = peb(), ys = p.map(b => Math.round(b.getBoundingClientRect().top)), r = p[0]?.getBoundingClientRect();
  ok(p.length >= 3 && /journal/i.test(lab(p[0])) && /gear/i.test(lab(p[1])) && /map/i.test(lab(p[2])) && ys.every((y, i) => !i || Math.abs(y - ys[i - 1] - 68) <= 1) && Math.abs(innerWidth - r.right - 16) <= 1 && Math.abs(r.top - 16) <= 1,
    `top-right pebbles: ${p.map(lab).join(', ')} at y ${ys.join(', ')}, ${Math.round(innerWidth - r.right)} px from the right`);
  const caps = () => p.map(b => b.querySelector('.pk')).filter(shown).map(e => e.textContent).join('');
  ok(caps() === '', `no key caps before a key is pressed (${caps() || 'none'})`);
  if (!phone) { for (const ty of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(ty, { code: 'ShiftLeft', key: 'Shift', bubbles: true })); await w(50); ok(caps() === 'JIP', `after a key press the pebbles show their keys (N14: P is the camera): ${caps()}`); }
  const pc = $('#placecard'); ok(shown(pc) && pc.getBoundingClientRect().left <= 17 && pc.getBoundingClientRect().top <= 17 && /Sunlit Coast/.test(pc.textContent) && /of \d+ sent/.test(pc.textContent), `place card top left: "${pc?.textContent}"`); }

// the journal pebble opens the journal where it was left (the map the first time), the map pebble always the map; Esc closes; focus goes back to the pebble
for (const [i, want, name, go] of [[0, 'tab-0', 'journal (first time)', 'tab-1'], [0, 'tab-1', 'journal (again: where it was left)'], [2, 'tab-0', 'map']]) {
  const b = peb()[i]; b.focus(); b.click(); await w(250);
  ok(jOpen() && cur() === want && open().length === 1, `${name} pebble: the journal opens on ${cur()} (want ${want}), ${open().length} panel open`);
  const x = $('.jr-back .closex'); ok(hit(x), `${name}: its close button can be hit`);
  if (go) { $(`.jr-back [data-k=${go}]`).click(); await w(150); ok(cur() === go, `${name}: turned to ${go}`); }
  key('Escape'); await w(150); ok(!jOpen() && !g.modes.uiOpen && document.activeElement === b, `${name}: Esc closes it, walking again, focus back on the pebble (${document.activeElement?.getAttribute('aria-label')})`);
}
// one panel at a time: Gear, then J; the journal, then I; then the shop and J
{ g.n9.toggle(); await w(200); ok(gOpen() && open().length === 1 && hit($('.n9b .closex')), 'I: the gear panel opens, its close button can be hit');
  key('KeyJ'); await w(250); ok(jOpen() && !gOpen() && open().length === 1, `J while Gear is open: the journal replaces it (journal ${jOpen()}, gear ${gOpen()})`);
  const x = $('.jr-back .closex'); ok(hit(x), 'the journal\'s close button can be hit (nothing lies over it)');
  key('KeyI'); await w(250); ok(gOpen() && !jOpen() && open().length === 1, `I while the journal is open: the gear panel replaces it (gear ${gOpen()}, journal ${jOpen()})`);
  key('Escape'); await w(150); ok(!gOpen() && !jOpen() && !g.modes.uiOpen, 'Esc closes the gear panel, walking again'); }
{ g.goto('camp'); step(60); for (let i = 0; i < 100 && !g.n9?.shop; i++) { await w(100); step(2); }
  const [px, pz] = g.n9.stall, f = Math.atan2(5 - px, 178 - pz); g.teleport(px + Math.sin(f) * 7.5, pz + Math.cos(f) * 7.5, f + Math.PI); step(30);
  g.n9.shop.open(); await w(200); ok(gOpen() && open().length === 1, 'the shop opens');
  key('KeyJ'); await w(250); ok(jOpen() && !gOpen() && open().length === 1 && hit($('.jr-back .closex')), 'J in the shop: the journal replaces it, its close button can be hit');
  key('Escape'); await w(150); g.n9.shop.open(); await w(200); key('Escape'); await w(150); ok(!gOpen() && !jOpen() && !g.modes.uiOpen, 'Esc closes the shop'); }
{ g.journal.showSent('easy'); await w(200); ok(g.journal.sent && open().length === 1, 'the Sent card'); key('Escape'); await w(150); ok(!g.journal.sent && !g.modes.uiOpen, 'Esc closes the Sent card'); }

// every button on screen: hover lifts, press sinks, keyboard focus draws the ink ring and marigold halo (the kit's rules match it)
{ g.goto('woods'); step(5); const bo = g.spots.find(q => q.id === 'easy'); g.teleport(bo.marker.x + 0.8, bo.marker.z + 0.5, 0); step(30); await w(150);
  const rules = []; for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) if (r.selectorText) rules.push(r); else if (r.cssRules) for (const q of r.cssRules) if (q.selectorText) rules.push(q); } catch { /* other origin */ } }
  const has = (b, pseudo, prop) => rules.some(r => r.selectorText.split(',').some(sel => sel.includes(pseudo) && (() => { try { return b.matches(sel.replace(/:not\([^)]*\)/g, '').replace(/::?(hover|active|focus-visible)/g, '')); } catch { return false; } })()) && r.style.getPropertyValue(prop));
  const bs = $$('button').filter(b => shown(b) && !b.closest('#dbg')), miss = [];
  for (const b of bs) for (const [ps, pr] of [[':hover', 'translate'], [':active', 'translate'], [':focus-visible', 'outline']]) if (!has(b, ps, pr)) miss.push(`${b.id || b.className} ${ps}`);
  ok(bs.length >= 4 && !miss.length, `hover, press and focus styles on all ${bs.length} buttons on screen (walk)${miss.length ? ': MISSING ' + miss.join(', ') : ''}`);
  const fr = rules.find(r => /button\.inked:focus-visible/.test(r.selectorText)); ok(fr && /solid/.test(fr.style.outline) && /242|--mari/.test(fr.style.boxShadow), `the focus ring: ${fr?.style.outline} + halo ${fr?.style.boxShadow}`); }   // (a script's key press does not count as a keyboard for :focus-visible, so the rule itself is read)

// TH: the place card and the pebbles' names in Thai, the card's name not cut off
{ lang.setLang('th'); g.goto('coast'); step(40); await w(150); const pc = $('#placecard'), b = pc.querySelector('b');
  ok(/[฀-๿]/.test(pc.textContent) && b.scrollWidth <= b.clientWidth + 1 && /[฀-๿]/.test(lab(peb()[2])), `TH: place card "${pc.textContent}", map pebble "${lab(peb()[2])}"`);
  peb()[0].click(); await w(250); ok(jOpen() && hit($('.jr-back .closex')), 'TH: the journal opens, its close button can be hit'); key('Escape'); await w(150); lang.setLang('en'); }
localStorage.clear(); return { res };
