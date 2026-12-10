// N8 the UI kit: one paper-and-ink look for every HUD and panel (docs/ui/UI.md v1 tokens), the four quiet corners, and the states every button has.
// Tokens become CSS variables on :root (index.html keeps the same values for the first paint). System fonts only: Thai uses Leelawadee UI / Thonburi / Noto Sans Thai, whichever the device has.
// Corners: top-left the place card (place name, trail or route progress), top-right the pebbles (journal, gear, map, music), bottom-centre one row of context pills (toasts and captions
// sit above it), bottom-left the climbing meters. A HUD goes into a corner with dock(el, corner, order); a bubble over the world keeps out of the corners with keepOut().
export const TOK = {
  paper: '#f8f0da', lime: '#e9e2cf', ink: '#26312f', mari: '#f2b441', stamp: '#a94722', stain: '#8a6f55',
  font: 'ui-rounded,"SF Pro Rounded","Segoe UI Variable Display","Leelawadee UI",Thonburi,"Noto Sans Thai",system-ui,sans-serif',
  size: { h: 20, b: 16, s: 15 },   // heading (pill titles, panel heads), body, small: three sizes and no others on the HUD
  radius: 14, shadow: 'rgba(38,49,47,.55)', icon: 2.1, edge: 16, gap: 12, peb: 56,
};
const VARS = { '--paper': TOK.paper, '--lime': TOK.lime, '--ink': TOK.ink, '--mari': TOK.mari, '--stamp': TOK.stamp, '--stain': TOK.stain, '--f': TOK.font, '--fs-h': TOK.size.h + 'px', '--fs-b': TOK.size.b + 'px',
  '--fs-s': TOK.size.s + 'px', '--r': TOK.radius + 'px', '--sh': TOK.shadow, '--icw': TOK.icon, '--edge': TOK.edge + 'px', '--gap': TOK.gap + 'px' };
const E = s => `calc(var(--edge) + env(safe-area-inset-${s}))`;

const CSS = `
/* type: every HUD in the kit's font, even the ones that still say system-ui inline */
.inked,#ui button,.toast,.hud{font-family:var(--f)!important}
.inked svg.ic{stroke-width:var(--icw)}
/* states: lift on hover, press down, an ink ring with a marigold halo for the keyboard focus */
button.inked{border-radius:var(--r);transition:translate .09s ease-out,filter .09s ease-out}
button.inked.peb,button.inked.closex{border-radius:50%}
@media (hover:hover){button.inked:not(:disabled):hover{translate:0 -2px;filter:brightness(1.05) saturate(1.05)}}
button.inked:not(:disabled):active{translate:0 2px;filter:brightness(.94)}
.peb:active{transform:none}
button.inked:focus-visible,#ui button:focus-visible{outline:3px solid var(--ink);outline-offset:3px;box-shadow:0 0 0 7px var(--mari)}
button.inked:disabled,button.inked[aria-disabled=true]{cursor:default;filter:grayscale(.4)}
/* key caps: by the pills, and on the pebbles for a keyboard player only */
.key{font-family:var(--f);font-weight:800;line-height:1}.key[data-key]::before{content:attr(data-key)}
.dwspill{min-width:76px;min-height:48px;padding:10px 16px;font-weight:800;font-size:var(--fs-b);white-space:nowrap;position:absolute}
.peb .pk{position:absolute;left:-7px;bottom:-7px;display:none;place-items:center;min-width:22px;height:22px;padding:0 4px;border:2px solid var(--ink);border-radius:6px;background:var(--paper);font-size:13px;font-weight:800;line-height:1;pointer-events:none}
html[data-kb] .peb .pk{display:grid}
/* the corners */
.dock{position:fixed;z-index:8;display:flex;pointer-events:none;gap:var(--gap)}
.dock>*{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;margin:0!important;flex:none}
#hud-tl{left:${E('left')};top:${E('top')};flex-direction:column;align-items:flex-start;max-width:min(330px,calc(100vw - 120px))}
#hud-tr{right:${E('right')};top:${E('top')};flex-direction:column;align-items:flex-end}
#hud-bc{left:50%;translate:-50% 0;bottom:calc(18px + env(safe-area-inset-bottom));flex-direction:column-reverse;align-items:center;max-width:calc(100vw - 24px)}
#hud-bl{left:${E('left')};bottom:${E('bottom')};flex-direction:column-reverse;align-items:flex-start}
#ui.card #hud-tl,#ui.card #hud-bc>.ctx{visibility:hidden}
/* the place card */
#placecard{padding:6px 14px 7px;line-height:1.3;text-align:left;pointer-events:none;max-width:100%}
#placecard b{display:block;font-size:var(--fs-h);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#placecard small{display:block;font-size:var(--fs-s);font-weight:700;color:#4a443a}
#placecard small:empty{display:none}
#placecard .kh{display:none;font-weight:600}#placecard .kh .key{margin:0 6px 0 0;min-width:22px;height:22px;font-size:13px;vertical-align:1px}html[data-kb] #placecard .kh{display:block}
:lang(th) #placecard{line-height:1.45}
#hud-bc #belayhint{white-space:normal;max-width:min(600px,calc(100vw - 32px));text-align:center;line-height:1.35}
#hud-tl #monoheight{font-size:var(--fs-s)!important}
#hud-tl #hikenote{font-size:var(--fs-s)!important;white-space:normal!important;max-width:100%}
`;

const docks = {};
export function applyTheme() {
  if (document.getElementById('kitcss')) return;
  for (const k in VARS) document.documentElement.style.setProperty(k, VARS[k]);
  const st = document.createElement('style'); st.id = 'kitcss'; st.textContent = CSS; document.head.appendChild(st);
  const ui = document.getElementById('ui');
  for (const id of ['tr', 'tl', 'bc', 'bl']) { const d = document.createElement('div'); d.id = 'hud-' + id; d.className = 'dock'; ui.appendChild(d); docks[id] = d; }
  addEventListener('keydown', () => { document.documentElement.dataset.kb = '1'; }, { once: true });   // the key caps show after the first key press, never on touch alone
}
// put a HUD element in a corner; `order` sorts it among the others there (smaller = nearer the corner)
export function dock(el, corner, order = 0) { applyTheme(); el.style.order = order; docks[corner].appendChild(el); return el; }
// the corners' boxes, for a bubble over the world to keep out of (read at most once a frame)
let rects = [], stamp = -1;
export function cornerRects() {
  const now = performance.now(); if (now - stamp < 12) return rects; stamp = now; rects = [];
  for (const k in docks) for (const e of docks[k].children) { if (e.style.display === 'none') continue; const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden') rects.push(r); }
  return rects;
}
// move a box [x0, y0, x1, y1] (its tail tip at the bottom) out of the corners: sideways off the pebbles and the place card, up off the bottom row. Returns [dx, dy].
export function keepOut(x0, y0, x1, y1, W, H) {
  let dx = 0, dy = 0;
  for (const r of cornerRects()) {
    if (!(x0 + dx < r.right + 6 && x1 + dx > r.left - 6 && y0 + dy < r.bottom + 6 && y1 + dy > r.top - 6)) continue;
    if (r.bottom > H - 160 && r.top > H * 0.45) dy = Math.min(dy, r.top - 8 - y1);   // the bottom row: up
    else if (r.left > W / 2 && r.left - 8 - (x1 - x0) >= 16) dx = Math.min(dx, r.left - 8 - x1);   // the pebbles: to the left, if it fits there
    else if (r.left <= W / 2 && r.right + 8 + (x1 - x0) <= W - 16) dx = Math.max(dx, r.right + 8 - x0);   // the place card: to the right, if it fits
    else dy = Math.max(dy, r.bottom + 8 - y0);   // too wide for the side (a phone): below the corner
  }
  // P4: on a phone a wide pill went left off the pebbles, then back right off the place card, onto a pebble again: then left of the pebbles and below the card,
  // else down below the top corners it still sits on
  const R = cornerRects(), hit = (ax, ay) => R.filter(r => x0 + ax < r.right + 6 && x1 + ax > r.left - 6 && y0 + ay < r.bottom + 6 && y1 + ay > r.top - 6), up = r => r.top < H * 0.45;
  if (!hit(dx, dy).length) return [dx, dy];
  const peb = R.filter(r => up(r) && r.left > W / 2), ax = peb.length ? Math.min(0, Math.min(...peb.map(r => r.left)) - 8 - x1) : dx;
  if (x0 + ax >= 16) { let ay = dy; for (let i = 0; i < 6; i++) { const h = hit(ax, ay).filter(up); if (!h.length) break; ay = Math.max(ay, ...h.map(r => r.bottom + 8 - y0)); } if (!hit(ax, ay).length) return [ax, ay]; }
  for (let i = 0; i < 8; i++) { const h = hit(dx, dy).filter(up); if (!h.length) break; dy = Math.max(dy, ...h.map(r => r.bottom + 8 - y0)); }
  return [dx, dy];
}
