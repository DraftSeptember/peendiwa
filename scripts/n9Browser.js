// N9 browser checks: the body scripts/n9Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines.
// Gear: chalk coins earned by sends (+5 first, +1 after, Nok earns none), the camp shop (stall, pill, E, buy), the inventory (I, equip), the colours on the rig, each effect changing its number in the climb
// (friction, chalk life, crimp pump, smear, belay slack band, short-clip pump, crash pad), EN/TH, the budget.
const KEY = 'peendiwa.v1', r2 = v => (v == null ? v : +v.toFixed(3)), step = n => g.step(n, 1 / 60), drv = window.__climbDriver, sleep = ms => new Promise(r => setTimeout(r, ms));
// the modules the game itself loaded (the dev server may serve them as /src/x.js?t=<stamp>: a plain import would be a second copy)
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
const lang = await import(modUrl('data/lang.js')), { OUTFITS } = await import(modUrl('char/rig.js')), { C: CFG } = await import(modUrl('config.js')), GD = await import(modUrl('data/gear.js'));
for (let i = 0; i < 100 && !g.n9; i++) await sleep(100);   // the gear chunk is lazy: it loads a moment after the start
const gear = g.gear, R = {}, key = (code, up = false) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, bubbles: true }));
const st = () => JSON.parse(localStorage.getItem(KEY) || '{}');
const send = (id, nok = false) => dispatchEvent(new CustomEvent('climb:complete', { detail: { id, nok } }));
const panelOn = () => document.querySelector('.n9b')?.style.display === 'flex';
const q = k => document.querySelector(`.n9b [data-k="${k}"]`), txt = () => document.querySelector('.n9b')?.innerText ?? '';
const shot = () => { g.draw(0); return document.querySelector('canvas').toDataURL('image/png'); }, hash = s => { let h = 0; for (let i = 0; i < s.length; i += 7) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
const leave = () => { for (let k = 0; k < 6 && g.climb.phase !== 'idle'; k++) { key('Escape'); step(90); } step(30); };
// a fresh save: no gear, no sends (the ticks too, so a send is a first send)
{ const s = st(); delete s.gear; delete s.sends; s.ticks = {}; s.attempts = {}; localStorage.setItem(KEY, JSON.stringify(s)); }
lang.setLang('en'); gear.reset(); gear.dress(); g.goto('woods'); step(30); g.flushExtras(true); step(10);
const fxNow = rock => { const f = gear.fx(rock); return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, r2(v)])); };

// ---- 1 the start: nothing owned but the free item of each slot, no effects, no coins
R.start = { coins: gear.coins, worn: GD.SLOTS.map(s => gear.worn(s).id), fx: fxNow(), items: GD.ITEMS.length, slots: GD.SLOTS.length, effects: GD.ITEMS.filter(i => Object.keys(i.fx).some(k => k !== 'col')).length, cosmetic: GD.ITEMS.filter(i => i.fx.col).length };
R.rig0 = { top: OUTFITS.hero.top, pants: OUTFITS.hero.pants, hat: OUTFITS.hero.hat, shoes: CFG.shoes.upper };

// ---- 2 chalk coins: +5 for the first send of a problem, +1 for every send after, none for Nok; saved
{ const c0 = gear.coins; send('x-a'); const c1 = gear.coins; send('x-a'); const c2 = gear.coins; send('x-a', true); const c3 = gear.coins; send('x-b'); const c4 = gear.coins;
  R.coins = { first: c1 - c0, again: c2 - c1, nok: c3 - c2, other: c4 - c3, saved: st().gear.coins === c4, sends: st().sends };
  // a real send: the driver tops a boulder in the woods; the coins come from the game's own climb:complete
  const c5 = gear.coins; const o = await drv.run('woods-b3', { preset: 'practised' })   /* HM2: the model's arms are shorter and woods-b3's last move is at the edge of the reach: the quick pace missed it */; step(30); R.real = { done: !!o?.done, gave: gear.coins - c5, sends: st().sends?.['woods-b3'] }; leave(); if (g.journal.sent) g.journal.hideSent(); step(20); }

// ---- 3 the shop at the camp: the stall, the pill, E, the panel, buying (coins only), texts
{ const topUp = n => { for (let i = 0; i < 300 && gear.coins < n; i++) send('top-' + i + '-' + gear.coins); }; topUp(30); R.coinsBefore = gear.coins;
  g.goto('camp'); step(60); for (let i = 0; i < 100 && !g.n9.shop; i++) { await sleep(100); step(2); }
  const sh = g.n9.shop; R.shop = { built: !!sh, stall: g.n9.stall };
  if (sh) {
    const [px, pz] = g.n9.stall, face = Math.atan2(5 - px, 178 - pz); g.teleport(px + Math.sin(face) * 7.5, pz + Math.cos(face) * 7.5, face + Math.PI); step(30);
    R.shop.pill = sh.pill.visible; R.shop.pillText = sh.pill.el.textContent; R.shop.near = sh.near;
    g.teleport(px + Math.sin(face) * 16, pz + Math.cos(face) * 16, 0); step(20); R.shop.pillFar = sh.pill.visible; g.teleport(px + Math.sin(face) * 7.5, pz + Math.cos(face) * 7.5, face + Math.PI); step(30);
    key('KeyE'); step(5); R.shop.open = panelOn(); R.shop.uiOpen = g.modes.uiOpen; R.shop.title = q('coins')?.previousSibling?.textContent; R.shop.coinsLine = q('coins')?.textContent;
    R.shop.price = Object.fromEntries(['dune', 'haul', 'edge', 'foam'].map(id => [id, { has: !!q('buy-' + id), dis: !!q('buy-' + id)?.disabled }]));
    const c = gear.coins; q('buy-dune').click(); step(2); R.shop.bought = { owns: gear.owns('dune'), spent: c - gear.coins, gone: !q('buy-dune'), coinsLine: q('coins')?.textContent };
    const c2 = gear.coins; q('buy-edge')?.click(); R.shop.tooPoor = { dis: !!q('buy-edge')?.disabled, same: gear.coins === c2, owns: gear.owns('edge') };
    q('buy-haul').click(); step(2); R.shop.second = gear.owns('haul'); R.shop.saved = st().gear.own.includes('dune') && st().gear.own.includes('haul') && st().gear.coins === gear.coins;
    R.shop.worn = gear.worn('chalk').id; key('Escape'); step(5); R.shop.closed = !panelOn() && !g.modes.uiOpen;
  }
}

// ---- 4 the inventory: I opens it, eight slots, equip changes what you wear and the numbers
{ step(10); key('KeyI'); for (let i = 0; i < 40 && !panelOn(); i++) { await sleep(50); step(1); } R.inv = { open: panelOn(), rowsWant: CFG.creator ? 8 : 5 /* HM2b: no shirt / trousers / hat rows while the model wears its own */, rows: document.querySelectorAll('.n9b .n9s').length, uiOpen: g.modes.uiOpen };
  R.inv.chalkLine = document.querySelector('.n9b [data-slot="chalk"] small')?.textContent; R.inv.eq = ['dune', 'haul'].every(id => !!q('eq-' + id));
  q('eq-dune').click(); step(2); R.inv.afterDune = { worn: gear.worn('chalk').id, fric: fxNow().fric, line: document.querySelector('.n9b [data-slot="chalk"] small')?.textContent, saved: st().gear.worn.chalk };
  q('eq-ch0').click(); step(2); R.inv.back = gear.worn('chalk').id; key('Escape'); step(5); R.inv.closed = !panelOn() && !g.modes.uiOpen;
  R.inv.pebble = !!document.querySelector('#ui .wpeb:not(.closex)') && [...document.querySelectorAll('#ui .wpeb')].some(b => /Gear/.test(b.getAttribute('aria-label') || ''));
  [...document.querySelectorAll('#ui .wpeb')].find(b => /Gear/.test(b.getAttribute('aria-label') || '')).click(); for (let i = 0; i < 40 && !panelOn(); i++) { await sleep(50); step(1); } R.inv.byPebble = panelOn(); key('Escape'); step(3);
}

// ---- 5 the colours on the rig: top, trousers, hat and the shoe upper change; the picture of the hero changes
{ for (let i = 0; i < 400 && gear.coins < 60; i++) send('rich-' + i); g.goto('woods'); step(60); g.cam.st.pitch = 0.15; step(20);
  const hs = [hash(shot())], rows = [];
  for (const id of ['t1', 'p2', 'h1', 'edge']) { gear.buy(id); gear.equip(id); step(10); const h = hash(shot()); rows.push({ id, col: GD.byId[id].fx.col, top: OUTFITS.hero.top, pants: OUTFITS.hero.pants, hat: OUTFITS.hero.hat, shoes: CFG.shoes.upper, changed: h !== hs.at(-1) }); hs.push(h); }
  R.rig = rows;
  // the climb draws with its own copy: it follows too
  g.modes.enterClimb('woods-b3'); step(200); R.climbOut = { top: g.climb.outfit?.top, pants: g.climb.outfit?.pants, hat: g.climb.outfit?.hat }; leave();
}

// ---- 6 each effect changes its number in the climb: friction, chalk life, crimp pump, smear, belay slack band, short clip, crash pad
{ const enter = async (id, zone) => { g.goto(zone); step(30); g.flushExtras(true); step(10); g.modes.enterClimb(id); step(240); const w = g.climb.walls[id];
    const o = { id, rock: g.spots.find(b => b.id === id)?.zone, friction: r2(g.climb.S.f), chalk: r2(g.climb.chalkDur), crimp: r2(g.climb.fingerF('crimp')), jug: r2(g.climb.fingerF('jug')), smear: r2(CFG.climb.feet.smearDeg * g.climb.S.f * (1 + g.climb.S.gx.smear)), pad: r2(w.pad.hw), padBox: [r2(w.pad.hw), r2(w.pad.hd)], gx: { ...g.climb.S.gx } };
    // a floor check on the bigger pad: a point 1.3 m from the centre of the pad is on it only when it is bigger
    leave(); return o; };
  const allOff = () => { for (const s of GD.SLOTS) gear.equip(GD.ITEMS.find(i => i.slot === s).id); };
  // the numbers at the belay (the module's own functions)
  const bel = () => ({ band: g.belay.band().map(r2), short: r2(g.belay.shortPump()) });
  for (let i = 0; i < 400 && gear.coins < 200; i++) send('rich2-' + i);
  for (const id of ['cord', 'brk', 'foam', 'haul', 'soft']) gear.buy(id);
  allOff(); step(5); R.base = { woods: await enter('woods-b3', 'woods'), coast: null, belay: bel() };
  const coastId = (() => { g.goto('coast'); step(30); g.flushExtras(true); step(10); return g.spots.find(b => b.id.startsWith('coast-'))?.id; })(); R.coastId = coastId; R.base.coast = await enter(coastId, 'coast');
  // everything that is not shoes, then Edgeline (granite) in the woods and on limestone, then Softpaw
  for (const id of ['dune', 'haul', 'cord', 'brk', 'foam', 'edge']) gear.equip(id); step(5);
  R.gear = { woods: await enter('woods-b3', 'woods'), coast: await enter(coastId, 'coast'), belay: bel(), fx: fxNow('granite') };
  gear.equip('dune'); step(5); R.dune = { woods: await enter('woods-b3', 'woods') };
  gear.equip('soft'); step(5); R.soft = { coast: await enter(coastId, 'coast'), woods: await enter('woods-b3', 'woods') };
  allOff(); step(5);
}

// ---- 7 EN / TH: the pebble, the pill, the panel
{ const out = {};
  for (const L of ['en', 'th']) {
    lang.setLang(L); g.goto('camp'); step(30); const [px, pz] = g.n9.stall, face = Math.atan2(5 - px, 178 - pz); g.teleport(px + Math.sin(face) * 7.5, pz + Math.cos(face) * 7.5, face + Math.PI); step(40);
    const o = { pill: g.n9.shop.pill.el.textContent.trim(), peb: [...document.querySelectorAll('#ui .wpeb')].map(b => b.getAttribute('aria-label')).join('|') };
    key('KeyE'); step(5); o.shop = txt().replace(/\s+/g, ' ').slice(0, 260); key('Escape'); step(5);
    key('KeyI'); for (let i = 0; i < 40 && !panelOn(); i++) { await sleep(50); step(1); } o.inv = txt().replace(/\s+/g, ' ').slice(0, 420); o.chalk = document.querySelector('.n9b [data-slot="chalk"]')?.innerText.replace(/\s+/g, ' '); key('Escape'); step(5);
    out[L] = o;
  }
  lang.setLang('en'); R.lang = out; }

// ---- 8 the budget at the camp (the stall in view), with the panel open, in the woods
R.budget = []; const spot = (name, f) => { f(); step(20); g.draw(); R.budget.push({ name, calls: g.stats.calls, tris: g.stats.tris }); };
{ g.goto('camp'); step(30); const [px, pz] = g.n9.stall, face = Math.atan2(5 - px, 178 - pz);
  spot('camp, at the stall', () => { g.teleport(px + Math.sin(face) * 8, pz + Math.cos(face) * 8, face + Math.PI); g.cam.st.yaw = face + Math.PI; });
  spot('camp, shop open', () => { key('KeyE'); }); key('Escape'); step(5);
  spot('camp, gear open', () => { key('KeyI'); }); key('Escape'); step(5);
  spot('woods', () => { g.goto('woods'); }); }
R.budgetOk = R.budget.every(b => b.calls <= 100 && b.tris <= 120000);
R.final = { mode: g.modes.mode, uiOpen: g.modes.uiOpen, phase: g.climb.phase };
return R;
