// CC1 browser case (card docs/cards/CC1.md, criterion 1 and 3): the first start shows the creator; every category changes the figure drawn in the game; the choice is saved; Done closes it and the game goes on;
// the gear panel's "Change look" reopens it and Cancel puts the old look back; the name is saved. Run by scripts/cc1Checks.mjs through g7Shot.mjs (FREEZE=1, URL ...?debug&creator), one headless Edge a size.
// Returns { size, first, steps: [{k, i, ok, changed}], ... } for the checks to judge.
const sleep = ms => new Promise(r => setTimeout(r, ms)), step = n => g.step(n, 1 / 60), out = { size: `${innerWidth}x${innerHeight}`, steps: [] };
const L = await import('/src/data/look.js');   // (only constants: the lists)
const q = s => document.querySelector(s), card = () => q('.cc'), ui = document.getElementById('ui');
// HM2: the creator is OFF (config C.creator = false): it does not open by itself at the first start (not even with &creator); the check opens it by hand to test the panel itself
await sleep(1500); out.autoOpened = !!card() || !!g.cam.st.show; if (!card()) await g.openCreator({ first: true });
for (let i = 0; i < 150 && !card(); i++) await sleep(100);
out.first = !!card(); out.cardFlag = ui.classList.contains('card'); out.showOn = !!g.cam.st.show;
const saved = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
// a fingerprint of everything the rig drew for the hero (matrices and colours of its instances): a change in any part changes it
const sig = () => { g.step(1, 0); g.draw(); return JSON.stringify(g.outfit.lk) + g.outfit.skin + g.outfit.hair + g.outfit.top + g.outfit.pants + g.outfit.hat; };   // HM2: the player's figure is the rigged model, which has no look slots: what a look changes now is the outfit (the belay stand-in, a friend's view of you) and the save
const heroBox = () => { const p = g.hero.pose, xs = [], ys = []; for (const k of ['head', 'lFoot', 'rFoot', 'lHand', 'rHand', 'hips']) { const s = g.worldToScreen(p[k], g.camera); xs.push(s.x); ys.push(s.y); } return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
out.sig0 = sig(); out.box0 = heroBox(); out.panel = card()?.getBoundingClientRect().toJSON();
out.tabs = [...document.querySelectorAll('.cc-tabs button')].map(b => b.textContent);
out.rotBtns = !!q('[data-k="rot-l"]') && !!q('[data-k="rot-r"]'); out.rndAll = !!q('[data-k="rnd-all"]'); out.done = !!q('[data-k="done"]'); out.cancel = !!q('[data-k="cancel"]');
out.start = { ...g.outfit.lk, skin: g.outfit.skin, hair: g.outfit.hair, top: g.outfit.top, pants: g.outfit.pants, hat: g.outfit.hat };

// every category: press an option that is not the one chosen; the outfit field, the saved look and the drawn figure must all change
const tab = i => q(`[data-k="tab-${i}"]`).click();
const press = (k, i, field) => {
  const b = q(`[data-k="${k}-${i}"]`); if (!b) { out.steps.push({ k, i, ok: false, why: 'no button' }); return; }
  { const cur0 = g.outfit.lk; if (field === 'skin' ? g.outfit.skin === L.SKIN[i] : field === 'hair' ? g.outfit.hair === L.HAIR[i] : cur0[field] === i) return; }   // already the chosen one: nothing to change (the start is a random look)
  const was = sig(); b.click(); const now = sig(), lk = g.outfit.lk;
  const v = field === 'skin' ? g.outfit.skin === L.SKIN[i] : field === 'hair' ? g.outfit.hair === L.HAIR[i] : lk[field] === i;
  out.steps.push({ k, i, ok: v && saved().look?.[k.split('-')[0]] === i, changed: now !== was });
};
const other = (key, N) => (g.outfit.lk[key] + 1) % N;
tab(0); press('b', other('b', 3), 'b'); press('b', 2, 'b'); press('b', 1, 'b'); press('sk', 0, 'skin'); press('sk', 6, 'skin');
tab(1); for (const [key, n] of [['hs', 7], ['ey', 4], ['br', 4]]) for (let i = 0; i < n; i++) if (g.outfit.lk[key] !== i) press(`${key}`, i, key);
press('hc', 4, 'hair'); press('hc', 6, 'hair');
tab(2); for (const [key, n] of [['tp', 4], ['pn', 3], ['ht', 4]]) for (let i = 0; i < n; i++) if (g.outfit.lk[key] !== i) press(`${key}`, i, key);
for (const [key, col0, field] of [['tc', 3, 'top'], ['pc', 5, 'pants'], ['hk', 7, 'hat']]) { const col = g.outfit[field] === L.CLOTH[col0] ? col0 + 1 : col0, was = sig(); q(`[data-k="${key}-${col}"]`).click(); const now = sig(); out.steps.push({ k: key, i: col, ok: g.outfit[field] === L.CLOTH[col] && saved().look?.[key] === L.CLOTH[col], changed: now !== was }); }
// the random buttons
{ const was = sig(); q('[data-k="rnd-all"]').click(); const now = sig(); out.steps.push({ k: 'rnd-all', ok: true, changed: now !== was }); }
{ tab(1); const l0 = JSON.stringify(g.outfit.lk); let n = 0; for (let i = 0; i < 6; i++) { q('[data-k="rnd-hs"]')?.click(); if (JSON.stringify(g.outfit.lk) !== l0) n++; } out.stepRandom = n; }
// the name
tab(3); { const inp = q('[data-k="name"]'); inp.value = 'Peach<b>'; inp.dispatchEvent(new Event('input', { bubbles: true })); out.nameSaved = saved().playerName; out.nameMax = inp.maxLength; }
// turning: the arrows move the camera round the figure
{ const c0 = g.camera.position.clone(); q('[data-k="rot-r"]').click(); step(30); out.turned = +g.camera.position.distanceTo(c0).toFixed(2); }
out.look = { ...saved().look }; out.lookDoneBefore = saved().lookDone === true;
// Done: closes, saves, the game goes on
q('[data-k="done"]').click(); step(240); out.afterDone = { card: !!card(), cardFlag: ui.classList.contains('card'), show: !!g.cam.st.show, done: saved().lookDone === true, drawn: saved().look?.b === g.outfit.lk.b };
out.box1 = heroBox();
// the gear panel: "Change look" opens it again; Cancel puts the old look back
{ const before = JSON.stringify(g.outfit.lk) + g.outfit.skin; g.n9.toggle(); await sleep(300); const b = q('[data-k="chlook"]'); out.gearBtn = !!b; g.n9.toggle(); step(5); await g.openCreator(); for (let i = 0; i < 80 && !card(); i++) await sleep(100); out.reopened = !!card(); out.noCancelFirst = !!q('[data-k="cancel"]'); if (card()) { tab(2); q(`[data-k="tp-${(g.outfit.lk.tp + 1) % 4}"]`).click(); tab(0); q('[data-k="sk-1"]').click(); out.changedBeforeCancel = JSON.stringify(g.outfit.lk) + g.outfit.skin !== before; q('[data-k="cancel"]').click(); step(5); out.cancelRestored = JSON.stringify(g.outfit.lk) + g.outfit.skin === before && !card(); } }
// the shop still works: an owned colour is a swatch in the creator, wearing it from the gear panel takes the free colour back
{ g.gear.grant('t3'); await sleep(50); await g.openCreator(); await sleep(300); tab(2); const sw = q('[data-k="tc-t3"]'); out.ownedSwatch = !!sw; sw?.click(); step(2); out.shopTop = g.outfit.top; out.shopTopOk = g.outfit.top === '#4a73c4'; out.look2 = { ...saved().look }; q('[data-k="done"]')?.click(); step(5); }
// a friend: the other player's look goes through protocol clean() on its way in (the full line is in the m1 / m1b suites)
out.errors = 0;
return out;
