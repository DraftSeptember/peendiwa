// B2: after a reload on the broken old save b2Browser.js leaves behind: the game starts, you are where you were, in Thai, the book opens on every page and you can walk.
const sleep = ms => new Promise(r => setTimeout(r, ms)), step = n => g.step(n, 1 / 60);
await sleep(600); step(20);
const at = [g.hero.s.x, g.hero.s.z], out = { here: g.here, lang: document.documentElement.lang, pages: [] };
for (const p of [null, 'routes', '@me', '@hike', '@event', '@photos', 'camp']) { g.journal.hide(); g.journal.show(p); for (let i = 0; i < 50 && !g.journal.open; i++) await sleep(100); await sleep(150); if (g.journal.open && g.journal.el.querySelector('.jin h2')) out.pages.push(p ?? 'map'); }
g.journal.hide(); step(5); g.input.keys.add('KeyW'); step(60); g.input.keys.delete('KeyW'); step(2);
out.walked = +Math.hypot(g.hero.s.x - at[0], g.hero.s.z - at[1]).toFixed(2);
return out;
