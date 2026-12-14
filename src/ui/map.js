// Journal "Map" page on the island (N4; the style of the old G6c page: hand-inked, paper tags, dashed trails, pebbles filled when sent).
// A hand-drawn SVG made only from the island data (data/island.json: outline, zones, Monolith, trails, links, boat stops, viewpoints, problems, cliffs, routes), never a fixed image.
// 1 SVG unit = 1 m, north (-Z) up, so a zone sits where it is on the island (docs/world/island_preview.svg). Read only: no fast travel.
// The old world's page (Camp Bay, sectors, forecast) is no longer drawn; it stays in git history.
import D from '../data/island.json';
import { C } from '../config.js';
import { rng } from '../world/noise.js';
import { inPolygon } from '../world/island.js';
import { findProblem } from '../world/gen/layout.js';
import { LEAD_GRADES } from '../world/gen/leadRoute.js';
import { ROUTES } from '../world/gen/names.js';
import { inkEl, INK } from './ink.js';
import { walkMapLines } from '../world/walkways.js';   // O6: the boardwalk and the ramps
import { t, lang } from '../data/lang.js';
import { getHike } from '../core/save.js';   // N10
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)
import { S as STR } from '../data/strings.js';
import { warp, WARP_ZONES } from './warp.js';   // O5: fast travel

Object.assign(STR.en, { warpGo: 'Go', warpTo: p => `Go to ${p}`, warpHint: 'Go: travel to a place you have been' });
Object.assign(STR.th, { warpGo: 'ไป', warpTo: p => `ไปที่ ${p}`, warpHint: 'ไป: เดินทางไปที่ที่เคยไปแล้ว' });

const th = () => (lang === 'th' ? 'th' : 'en');
export const PLACES = D.zones.map(z => z.id);
export const placeName = id => D.zones.find(z => z.id === id)?.name[th()] ?? id;
export const monoName = () => t('mono');

// ---- what is climbable where: boulders (island.json `problems`) and lead routes (`routes`, on the `cliffs`), in the order of the journal
const cliff = id => D.cliffs.find(c => c.id === id);
export const PROBS = [
  ...D.problems.map(p => ({ id: p.id, zone: p.zone, pos: p.pos, lead: !!C.leadWalls.find(w => w.id === p.id) })),
  ...C.karstWalls.filter(b => b.onRock).map(b => ({ id: b.id, zone: b.zone, pos: [b.pos[0], b.pos[1]], lead: false })),   // N2: the problems on the Blender rocks (woods-b3, coast-b1 ...): islandMain puts them in C.karstWalls before this page is loaded
  ...D.routes.map(r => { const c = cliff(r.cliff), a = (c.yaw || 0) * Math.PI / 180; return { id: r.id, zone: c.zone, pos: [c.pos[0] + Math.cos(a) * (r.u || 0), c.pos[1] + Math.sin(a) * (r.u || 0)], lead: true }; }),
];
// the problem as the game holds it (name, grade, holds); a route not built yet is described from the data so the page still reads
export function problemInfo(id) {
  const b = findProblem(id); if (b) return b;
  const r = D.routes.find(q => q.id === id), n = ROUTES[id]?.name;
  return { id, name: n?.[0] ?? id, nameTh: n?.[1], grade: r ? LEAD_GRADES[r.gi] ?? '' : '', lead: true };
}
export const problemsOf = zone => PROBS.filter(p => !zone || p.zone === zone).map(p => problemInfo(p.id));
export const sentIn = (zone, ticks) => PROBS.filter(p => (!zone || p.zone === zone) && ticks[p.id]).length;
export const routeZone = id => PROBS.find(p => p.id === id)?.zone;

// ---- the drawing
const SEA = '#b5ddd0', SHALLOW = '#d5efe4', LAND = '#e3e0b6', MONO = '#cdb9ae';
export const HCOL = { shore: '#2f9c9a', ridge: '#a94722', approach: '#d9a43c' };   // N10: the trails' blaze colours (as world/trails.js HIKE_COL)
const FILL = { coast: '#f2d99f', camp: '#f0c48a', home: '#f4d9a6', woods: '#b9d49c', crags: '#d9d6c4', azure: '#a9d3e4', wallbase: '#d8bdb4', summit: '#ebcfc6' };
const f = v => v.toFixed(1);
const O = D.outline, PAD = 42;
const X0 = Math.min(...O.map(p => p[0]), 254) - PAD, Z0 = Math.min(...O.map(p => p[1])) - PAD, X1 = Math.max(...O.map(p => p[0]), 254) + PAD, Z1 = Math.max(...O.map(p => p[1])) + PAD;
export const VB = [X0, Z0, X1 - X0, Z1 - Z0];

// hand-drawn line: every segment cut into short pieces and nudged from a fixed seed
function wob(pts, seed, closed = false, amp = 0.9) {
  const r = rng(seed), out = [], n = pts.length - (closed ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7));
    for (let j = 0; j < m; j++) out.push([a[0] + (b[0] - a[0]) * j / m + (r() - 0.5) * amp * 2, a[1] + (b[1] - a[1]) * j / m + (r() - 0.5) * amp * 2]);
  }
  if (!closed) out.push(pts[n]);
  return 'M' + out.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + (closed ? 'Z' : '');
}
const squircle = (cx, cz, w, h, n = 28) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [cx + Math.sign(c) * Math.abs(c) ** 0.45 * w / 2, cz + Math.sign(s) * Math.abs(s) ** 0.45 * h / 2]; });
const path = (d, fill, stroke = INK, w = 2.2, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"${extra}/>`;
const STAR = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.4 : 8; return [Math.cos(a) * r, Math.sin(a) * r]; });
const BOAT = 'M-6 1h12l-3 4h-6zM0-7v8M0-7l5 7h-5';

// pebbles of one place are pushed apart so each can be seen (5 routes share one crag)
function spread(list, min = 18) {
  const q = list.map(p => ({ ...p, at: [...p.pos] }));
  for (let k = 0; k < 40; k++) for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
    const dx = q[j].at[0] - q[i].at[0], dz = q[j].at[1] - q[i].at[1], d = Math.hypot(dx, dz) || 0.01;
    if (d < min) { const m = (min - d) / 2 / d; q[i].at[0] -= dx * m; q[i].at[1] -= dz * m; q[j].at[0] += dx * m; q[j].at[1] += dz * m; }
  }
  return q;
}
const PEB = spread(PROBS);

function svg(ticks) {
  const [x, z, w, h] = VB;
  let s = `<rect x="${x}" y="${z}" width="${w}" height="${h}" fill="${SEA}"/>`;
  // a few wave marks on the open sea (only where it is open: outside the island, away from its edge)
  const r = rng(5);
  for (let i = 0; i < 150; i++) { const px = x + r() * w, pz = z + r() * h; if (i % 7 === 0 && !inPolygon([px, pz], O) && ![[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]].some(([dx, dz]) => inPolygon([px + dx, pz + dz], O))) s += path(`M${f(px - 8)} ${f(pz)}q4-4 8 0t8 0`, 'none', '#2f9c9a', 1.6); }
  s += path(wob(O, 3, true, 1.6), 'none', SHALLOW, 16) + path(wob(O, 3, true, 1.6), LAND, INK, 2.8, ' data-coast="1"');
  // the Monolith: a hatched blob with the three pitches marked on its south face
  const m = D.landforms.find(l => l.kind === 'monolith'), [mx, mz] = m.center;
  s += path(wob(squircle(mx, mz, m.rx * 2, m.rz * 2, 22), 11, true, 1.2), MONO, INK, 2.6, ' data-monolith="1"');
  for (let i = 0; i < 9; i++) { const a = (i - 4) * 9, b = mz + 2 + Math.abs(i - 4) * -1.5; s += path(`M${f(mx + a)} ${f(b - 24)}l${f((i % 2 ? 2 : -2))} 13M${f(mx + a * 0.7 + 4)} ${f(b - 6)}l${f((i % 2 ? -2 : 3))} 10`, 'none', '#8a6f55', 1.3); }
  const pf = D.pitchFace; s += path(`M${pf.center[0] - pf.width / 2} ${pf.center[1]}H${pf.center[0] + pf.width / 2}`, 'none', '#a94722', 2.4, ' stroke-dasharray="4 4" data-pitches="1"');
  // zones
  D.zones.forEach((zz, i) => { s += path(wob(squircle(zz.center[0], zz.center[1], zz.size[0], zz.size[1]), 40 + i, true, 1), FILL[zz.id] ?? '#ddd', INK, 1.8, ` fill-opacity=".92" data-zone="${zz.id}"`); });
  // trails (dashed, brown), the rope shortcut (dotted), the boat lines (dotted, over the water)
  D.trails.forEach((tr, i) => { s += tr.id === 'crags-azure' ? path(wob(tr.points, 70 + i, false, 0.4), 'none', '#a94722', 2, ' stroke-dasharray="1 7" opacity=".8" data-rope="1"') : path(wob(tr.points, 60 + i, false, 0.5), 'none', '#8a5a3a', 2.2, ` stroke-dasharray="6 4" data-trail="${tr.id}"`); });
  // O6: the boardwalk to the Azure ledge and the wooden ramps (world/walkways.js): a plank band, dark edges, pale boards
  for (const w of walkMapLines()) { const d = 'M' + w.pts.map(p => p.join(' ')).join('L'); s += path(d, 'none', '#5c3f27', 5.2, ' stroke-linecap="round"') + path(d, 'none', '#e3c996', 3, ` stroke-dasharray="1.4 1" data-walkway="${w.id}"`); }
  for (const l of D.links) if (l.kind === 'boat') s += path(`M${l.a.pos.join(' ')}Q${f((l.a.pos[0] + l.b.pos[0]) / 2)} ${f(Math.max(l.a.pos[1], l.b.pos[1]) + 30)} ${l.b.pos.join(' ')}`, 'none', '#fffaec', 1.8, ' stroke-dasharray="2 6" opacity=".95"');
  // N10: the hiking trails (dashed in the trail's blaze colour, solid once walked), the wild camps (a tent, filled once pitched), the places to see (an eye, filled once seen;
  // a place that is a viewpoint is its star). H = save.js hike
  const H = getHike(), pv = new Map(D.poi.filter(p => p.view).map(p => [p.view, p]));
  D.hikes.forEach((h, i) => { const done = !!H.trails[h.id]?.done; s += path(wob(h.points, 80 + i, !!h.loop, 0.5), 'none', HCOL[h.id] ?? '#2f7a6a', done ? 3.2 : 2.6, `${done ? '' : ' stroke-dasharray="2 5"'} data-hike="${h.id}" data-done="${done ? 1 : 0}"`); });
  for (const c of D.wildCamps) { const on = !!H.camps[c.id]; s += `<g transform="translate(${c.tent})" data-wcamp="${c.id}" data-on="${on ? 1 : 0}">${path('M-7 5L0-6 7 5Z', on ? (HCOL[c.hike] ?? '#e2763a') : '#fffaec', INK, 1.8)}${path('M0-6v11', 'none', INK, 1.4)}</g>`; }
  for (const p of D.poi) if (!p.view) { const on = !!H.seen[p.id]; s += `<g transform="translate(${p.at})" data-poi="${p.id}" data-seen="${on ? 1 : 0}">${path('M-6 0q6-6.5 12 0q-6 6.5-12 0z', on ? '#f2b441' : '#fffaec', INK, 1.8)}${path('M-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', INK, INK, 1.2)}</g>`; }
  // viewpoints (star), boat stops (little boat), pebbles (round = boulder, square = lead route; red + tick when sent)
  for (const v of D.viewpoints) if (v.pos) { const p = pv.get(v.id), on = p && !!H.seen[p.id]; s += `<g transform="translate(${v.pos})" data-view="${v.id}"${p ? ` data-poi="${p.id}" data-seen="${on ? 1 : 0}"` : ''}>${path('M' + STAR.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z', on || !p ? '#f2b441' : '#fffaec', INK, 1.8)}</g>`; }
  for (const b of D.boatStops) s += `<g transform="translate(${b.pos})" data-stop="${b.id}">${path(BOAT, '#fffaec', INK, 1.8)}</g>`;
  for (const p of PEB) {
    const on = !!ticks[p.id], [px, pz] = p.at, tag = ` data-peb="${p.id}" data-on="${on ? 1 : 0}"`;
    s += p.lead ? path(`M${f(px - 6.5)} ${f(pz - 6.5)}h13v13h-13z`, on ? '#a94722' : '#fffaec', INK, 2, tag) : `<circle cx="${f(px)}" cy="${f(pz)}" r="7.5" fill="${on ? '#a94722' : '#fffaec'}" stroke="${INK}" stroke-width="2" vector-effect="non-scaling-stroke"${tag}/>`;
    if (on) s += path(`M${f(px - 3.6)} ${f(pz)}l2.4 2.8 4.2-5.4`, 'none', '#fff', 2);
  }
  return `<svg viewBox="${VB.join(' ')}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`;
}

export const hat = (s = 30) => `<svg class="hat" viewBox="0 0 32 22" width="${s}" height="${s * 22 / 32}" aria-hidden="true" fill="#f2b441" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><path d="M7 15q0-13 9-13t9 13z"/><path d="M2 16q14-4 28 0-2 4-14 4T2 16z"/><path d="M8 11q8 2 16 0" fill="none" stroke="#a94722"/></svg>`;

// where each paper tag hangs from its zone: [dx, dz in metres from the zone's centre, side]  (c: centred below, u: centred above, l: tag to the right, r: tag to the left)
const TAG = { coast: [0, 28, 'c'], camp: [0, 26, 'c'], home: [0, 24, 'c'], woods: [48, -10, 'l'], crags: [0, 42, 'c'], azure: [-16, 58, 'r'], wallbase: [34, 4, 'l'], summit: [16, -2, 'l'] };
const pct = (v, i) => ((v - VB[i]) / VB[i + 2] * 100).toFixed(2) + '%';

// fills `host` with the drawing, one real button per zone (its patch; the paper name tag belongs to it), the Monolith's name and the hat. `here`: { id, pos } or null
export function drawMap(host, { ticks, tall, onPick, here }) {
  host.innerHTML = `<div class="mapw${tall ? ' tall' : ''}" style="aspect-ratio:${VB[2].toFixed(1)}/${VB[3].toFixed(1)}">${svg(ticks)}</div>`;
  const wrap = host.firstElementChild;
  const m = D.landforms.find(l => l.kind === 'monolith'), tg = document.createElement('span');
  tg.className = 'mname'; tg.textContent = monoName(); tg.style.cssText = `left:${pct(m.center[0], 0)};top:${pct(m.center[1] + 17, 1)}`; wrap.append(tg);
  D.zones.forEach((z, i) => {
    const b = document.createElement('button'), n = PROBS.filter(p => p.zone === z.id).length, k = sentIn(z.id, ticks), [dx, dz, side] = TAG[z.id] ?? [0, 30, 'c'];
    b.className = 'mp mp-' + z.id; b.dataset.k = 'p-' + z.id; b.dataset.zone = z.id;
    b.style.cssText = `left:${pct(z.center[0], 0)};top:${pct(z.center[1], 1)};width:max(${(z.size[0] / VB[2] * 100).toFixed(2)}%,44px);height:max(${(z.size[1] / VB[3] * 100).toFixed(2)}%,44px)`;
    b.setAttribute('aria-label', `${placeName(z.id)}${n ? ', ' + t('tally', k, n) : ''}${here?.id === z.id ? ', ' + t('here') : ''}`);
    b.innerHTML = `<span class="inked mlb ${side}" style="left:calc(50% + ${(dx / VB[2] * 100).toFixed(2)}cqw);top:calc(50% + ${(dz / VB[3] * 100).toFixed(2)}cqh)"><b>${placeName(z.id)}</b>${n ? `<small>${k}/${n}</small>` : ''}</span>`;
    b.addEventListener('click', () => onPick(z.id)); wrap.append(b);
    inkEl(b.firstChild, { r: 10, seed: 91 + i, so: 0.3 });
    // O5: a place you have reached (and are not at) gets a "Go" tag beside its name: it warps you to the place's spawn
    if (WARP_ZONES.includes(z.id) && warp.can() && warp.seen(z.id) && here?.id !== z.id) {
      const g = document.createElement('button'); g.className = 'inked mwarp'; g.dataset.warp = z.id; g.dataset.k = 'w-' + z.id; g.innerHTML = `${t('warpGo')}<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><path d="M-3-4l6 4-6 4z" fill="${INK}"/></svg>`;
      g.setAttribute('aria-label', t('warpTo', placeName(z.id))); g.tag = b.firstChild; g.addEventListener('click', e => { e.stopPropagation(); warp.go(z.id); }); wrap.append(g);
      inkEl(g, { r: 12, fill: "#f2b441", seed: 141 + i, so: 0.3 }, true);
    }
  });
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => (wrap.isConnected ? unclutter(wrap) : ro.disconnect())); ro.observe(wrap); }   // F2: whenever the map gets its size (shown, turned, resized)
  if (here?.pos) { const h = document.createElement('span'); h.className = 'youhere'; h.innerHTML = hat(34); h.style.cssText = `left:${pct(here.pos[0], 0)};top:${pct(here.pos[1], 1)}`; h.dataset.at = here.pos.map(Math.round).join(','); wrap.append(h); }
}

// F2: on a small (phone) map the paper tags of neighbouring zones ran into each other (Sunlit Coast, Basecamp, My Camp): a tag that hits one placed before it
// steps the shortest way off it (right, left, down or up, staying on the map). Nothing moves on a map where they are clear.
function unclutter(wrap) {
  const tags = [...wrap.querySelectorAll('.mlb')]; for (const e of tags) e.style.translate = '';
  const W = wrap.getBoundingClientRect(); if (W.width < 2) return; const done = [];
  // O6: on the tall (phone) map a name with a "Go" keeps the room under it for its Go (laid out as one block, the Go is put there below)
  const tall = wrap.classList.contains('tall'), goOf = new Map([...wrap.querySelectorAll('.mwarp')].map(g => [g.tag, g]));
  const boxOf = (e, r) => { const g = tall && goOf.get(e); if (!g) return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; const w = g.offsetWidth || 44, h = g.offsetHeight || 30, cx = (r.left + r.right) / 2; return { left: Math.min(r.left, cx - w / 2), right: Math.max(r.right, cx + w / 2), top: r.top, bottom: r.bottom + 3 + h }; };
  for (const e of tags) {
    const r0 = boxOf(e, e.getBoundingClientRect()), hang = tall && goOf.has(e) ? -2 : 26; let dx = 0, dy = Math.min(0, W.bottom + hang - r0.bottom);   // (a name with its Go stays inside the map)
    for (let it = 0; it < 10; it++) {
      const l = r0.left + dx, r = r0.right + dx, t = r0.top + dy, b = r0.bottom + dy, hit = done.find(o => l < o.right + 3 && r > o.left - 3 && t < o.bottom + 2 && b > o.top - 2); if (!hit) break;
      const opts = [[hit.right + 3 - l, 0], [hit.left - 3 - r, 0], [0, hit.bottom + 2 - t], [0, hit.top - 2 - b]].filter(([x, y]) => l + x >= W.left + 2 && r + x <= W.right - 2 && t + y >= W.top + 2 && b + y <= W.bottom + hang);   // (a tag may hang over the map's bottom edge, as the coast's does)
      if (!opts.length) break; const [mx, my] = opts.reduce((m, o) => (Math.hypot(...o) < Math.hypot(...m) ? o : m)); dx += mx; dy += my;
    }
    if (dx || dy) e.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    done.push(boxOf(e, e.getBoundingClientRect()));
  }
  // O5: each "Go" tag sits just right of its name tag (or left of it near the map's right edge)
  // (right, left, below or above it: the first place that covers no other name tag, no other Go and no place's middle (where its patch is tapped), inside the map)
  const placed = [...wrap.querySelectorAll('.mp')].map(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { left: x - 12, right: x + 12, top: y - 12, bottom: y + 12 }; }), hits = (a, b) => a.l < b.right + 2 && a.r > b.left - 2 && a.t < b.bottom + 2 && a.b > b.top - 2;
  for (const g of wrap.querySelectorAll('.mwarp')) {
    const q = g.tag.getBoundingClientRect(), w = g.offsetWidth || 44, h = g.offsetHeight || 30, cy = q.top + q.height / 2, cx = q.left + q.width / 2;
    const side = [[q.right + 4, cy - h / 2], [q.left - 4 - w, cy - h / 2]], under = [[cx - w / 2, q.bottom + 3], [cx - w / 2, q.top - 3 - h]];
    const opts = (wrap.classList.contains('tall') ? [under[0], ...side, under[1]] : [...side, ...under]).map(([l, t]) => ({ l, t, r: l + w, b: t + h }));   // (the phone's narrow map: under the name first)
    const inside = o => o.l >= W.left + 2 && o.r <= W.right - 2 && o.t >= W.top + 2 && o.b <= W.bottom + 26, others = [...done.filter(o => !(o.left <= q.left + 0.5 && o.right >= q.right - 0.5 && o.top === q.top)), ...placed];
    const o = tall ? opts[0] : opts.find(c => inside(c) && !others.some(b => hits(c, b))) ?? opts.find(inside) ?? opts[0];   // (O6: the phone's: always under its name, kept free above)
    g.style.left = `${o.l - W.left}px`; g.style.top = `${o.t + h / 2 - W.top}px`; placed.push({ left: o.l, right: o.r, top: o.t, bottom: o.b });
  }
}

const css = document.createElement('style');
css.textContent = `.jc.wide{width:min(1000px,100%);height:min(780px,100%)}.jin.mapv{overflow:auto;padding:16px}.jin.mapv.wide{padding:20px 28px}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 6px;padding-right:0}.tabs button.sm{min-height:44px;padding:6px 16px}
.jin.v2,.jin.v2.wide{flex-direction:column}.jin.v2.wide{padding:20px 28px}.jin.v2.wide .mbody>.pg{overflow:auto;padding-right:2px}.mbody{display:flex;flex-direction:column;flex:1 0 auto;min-height:0}.wide .mbody{flex-direction:row;flex:1;gap:14px}.mapv.wide .mbody{gap:26px}
.mcol{flex:1;min-width:0;display:flex;flex-direction:column}.wide .mcol.mapc{flex:none;width:min(58%,calc(100vh - 215px))}.wide .mcol.side{overflow:auto;padding:4px 2px 4px 0}
.mapbox{display:flex;align-items:center;justify-content:center;margin:4px 0}.wide .mapbox{flex:1;min-height:0;align-items:flex-start}
.mapw{position:relative;width:100%;container-type:size}
.mapw>svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:hidden;border:2.5px solid ${INK};border-radius:11px 14px 10px 13px}
.mp{position:absolute;padding:0;border:0;background:none;border-radius:40%;cursor:pointer;color:inherit;touch-action:manipulation;transform:translate(-50%,-50%)}
/* N8: on the tall (phone) map the 44 px tap boxes of Basecamp and My Camp overlap: there the paper tags are what you tap */.mapw.tall .mp{pointer-events:none}.mapw.tall .mp .mlb{pointer-events:auto}
.mp:focus-visible{outline:3px solid #a94722;outline-offset:2px}
.mwarp{position:absolute;transform:translate(0,-50%);display:flex;align-items:center;gap:3px;min-height:30px;padding:2px 9px 2px 10px;border:0;background:none;font:inherit;font-size:14px;font-weight:800;color:inherit;cursor:pointer;touch-action:manipulation;white-space:nowrap;z-index:2}
.mwarp::before{content:'';position:absolute;inset:-7px -4px}.mwarp:focus-visible{outline:3px solid #a94722;outline-offset:2px}
.mlb.inked{display:flex;flex-direction:column;align-items:center;width:max-content;padding:1px 7px 2px;white-space:nowrap;line-height:1.2;transform:translate(-50%,0)}
.mlb.l{transform:translate(0,-50%)}.mlb.r{transform:translate(-100%,-50%)}.mlb.u{transform:translate(-50%,-100%)}
.mlb b{font-size:14px}.mlb small{font-size:13px}
.mname{position:absolute;transform:translate(-50%,-50%);font-size:12px;font-weight:800;letter-spacing:.04em;color:#5a4538;pointer-events:none;white-space:nowrap;text-shadow:0 0 3px #f3e8cb,0 0 3px #f3e8cb}
.youhere{position:absolute;transform:translate(-50%,-92%);pointer-events:none;filter:drop-shadow(1px 2px 0 #26312f88)}.youhere .hat{display:block}
.key2{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:14px;align-items:center;margin:2px 0 4px}.key2 span{display:flex;gap:6px;align-items:center}
.key2 i{width:14px;height:13px;border:2px solid ${INK};border-radius:48% 52% 45% 55%;background:#fffaec;flex:none}.key2 i.on{background:#a94722}.key2 i.sq{border-radius:3px}.key2 svg{flex:none}
.zrows{display:flex;flex-direction:column;margin:2px 0 6px}.zrows .row{min-height:44px;padding:3px 10px;gap:8px}.zrows .row b{font-size:16px}.zrows .row small{font-size:14px;margin-left:auto}
.mfoot{display:flex;flex-direction:column;align-items:flex-start;margin-top:auto}
.top{display:flex;align-items:center;gap:12px;margin-bottom:6px;padding-right:60px}.top h2{padding:0}.top button.sm{flex:none;display:flex;align-items:center;gap:4px;padding:6px 14px 6px 8px}.top .ic{width:22px;height:22px}
.jin.listv:not(.wide) .jt{width:180px;height:214px}
.jin.wide.listv .pg{overflow:auto;padding-right:2px}.jin.listv .row{flex:none}.jin.wide.listv .row{min-height:60px;padding:4px 10px}
.znote{margin:6px 0 10px;font-size:16px;line-height:1.45}.zl{list-style:none;margin:0;padding:0}.zl li{padding:7px 0;border-bottom:2px dashed #26312f55;display:flex;justify-content:space-between;gap:10px;font-size:16px}.zl li small{font-size:14px;opacity:.8}
.rz{font-size:13px;font-weight:700;color:#5a4538}
/* B2: a phone on its side: the map sized by the screen's height was 175 px, its names and "Go" tags piled on each other; it keeps a usable size and the page scrolls */
@media (max-height:520px){.wide .mcol.mapc{width:min(55%,380px)}.wide .mapbox{flex:none}.jin.mapv.wide .mbody{flex:none}}`;
document.head.append(css);
