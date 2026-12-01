// Browser-side check (dev server, ?debug): const m = await import('/scripts/uiZones.js'); m.run() / await m.drag(x, y, dx, dy).
// Zones per UI.md: bottom corners, 260x300 (width >= 768) or 150x230. A tappable element is one with pointer-events != none that is hit by
// elementsFromPoint on an 8 px grid inside a zone, or whose bounding rect overlaps a zone. canvas, html, body and #ui are the game surface.
export function run() {
  const W = innerWidth, H = innerHeight, [zw, zh] = W >= 768 ? [260, 300] : [150, 230];
  const zones = { left: [0, H - zh, zw, H], right: [W - zw, H - zh, W, H] };
  const surface = new Set([document.documentElement, document.body, document.getElementById('c'), document.getElementById('ui')]);
  const name = e => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') || e.tagName.toLowerCase();
  const tappable = e => { if (surface.has(e) || e.closest('svg')) return false; const s = getComputedStyle(e); return s.pointerEvents !== 'none' && s.display !== 'none' && s.visibility !== 'hidden'; };
  const box = e => { const r = e.getBoundingClientRect(); return `${name(e)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`; };
  const cands = [...document.querySelectorAll('#ui *, body > *')].filter(e => tappable(e) && e.getBoundingClientRect().width > 0);
  const hits = new Map();
  for (const [side, [x0, y0, x1, y1]] of Object.entries(zones)) {
    for (let x = x0 + 1; x < x1; x += 8) for (let y = y0 + 1; y < y1; y += 8) for (const e of document.elementsFromPoint(x, y)) if (tappable(e)) hits.set(e, side);
    for (const e of cands) { const r = e.getBoundingClientRect(); if (r.left < x1 && r.right > x0 && r.top < y1 && r.bottom > y0) hits.set(e, side); }
  }
  return { size: `${W}x${H}`, zones, tappable: cands.map(box), inZone: [...hits].map(([e, side]) => `${side}: ${box(e)}`) };
}
// Touch drag from (x,y) at the real hit target; reports the element hit and whether the walk stick became active (needs ?debug).
export async function drag(x, y, dx, dy, steps = 8) {
  const t = document.elementFromPoint(x, y), id = 900 + Math.floor(Math.random() * 90);
  const ev = (type, px, py) => t.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: px, clientY: py, bubbles: true, cancelable: true, button: 0 }));
  ev('pointerdown', x, y);
  for (let i = 1; i <= steps; i++) { ev('pointermove', x + dx * i / steps, y + dy * i / steps); await new Promise(r => setTimeout(r, 16)); }
  const g = window.__game, mid = { stick: !!g?.input.stick.active, orbit: g ? +g.input.orbit.dx.toFixed(1) : null, handsDrag: g?.climb?.hands ? Object.fromEntries(Object.entries(g.climb.hands).map(([k, h]) => [k, h.state])) : null };
  ev('pointerup', x + dx, y + dy); return { target: name(t), ...mid };
}
