// CC1 browser case: the creator screen for a shot (scripts/cc1Checks.mjs, through g7Shot.mjs, FREEZE=1). Page parameters (in G7URL): tab=0..3, pick=b-1,hs-3,... (buttons to press first).
// Returns where the panel and the figure are on screen, so the checks can judge that the figure is in view and not under the panel, and that every button is big enough for a thumb.
const sleep = ms => new Promise(r => setTimeout(r, ms)), P = new URLSearchParams(location.search), q = s => document.querySelector(s);
if (!q('.cc')) await g.openCreator({ first: true }); for (let i = 0; i < 150 && !q('.cc'); i++) await sleep(100);
g.step(40, 1 / 60);   // the camera glides in (render/glide.js)
for (const k of (P.get('pick') || '').split(',').filter(Boolean)) q(`[data-k="${k}"]`)?.click();
q(`[data-k="tab-${P.get('tab') || 0}"]`)?.click();
g.step(60, 1 / 60); g.draw();
const p = g.hero.pose, xs = [], ys = []; for (const k of ['head', 'neck', 'lFoot', 'rFoot', 'lHand', 'rHand', 'hips']) { const s = g.worldToScreen(p[k], g.camera); xs.push(s.x); ys.push(s.y); }
const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, r = q('.cc').getBoundingClientRect();
const small = [...document.querySelectorAll('.cc button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && (r.width < 43 || r.height < 43); }).map(b => b.dataset.k);
const over = [...document.querySelectorAll('.cc-body')].map(b => b.scrollWidth > b.clientWidth + 1);
return { size: `${innerWidth}x${innerHeight}`, panel: { x: r.x, y: r.y, w: r.width, h: r.height }, box, W: innerWidth, H: innerHeight, small, hScroll: over.some(Boolean), tabs: document.querySelectorAll('.cc-tabs button').length, footBtns: [...document.querySelectorAll('.cc-foot button')].map(b => Math.round(b.getBoundingClientRect().bottom)), };
