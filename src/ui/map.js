// Journal "Map" page (G6c): a hand-drawn SVG made from the layout data (gen/layout.js, config.js), never a fixed image. A new seed moves pebbles, trails and rocks.
// Schematic: the hub is drawn at world scale; each sector is its own scene, so it is shrunk and turned until its gate faces the hub. Read only.
import { C } from '../config.js';
import { SECTOR_IDS, SECTORS, HUB_GAP_DEG, sectorLayout, hubGates } from '../world/gen/layout.js';
import { rng, fbm } from '../world/noise.js';
import { getSector } from '../core/save.js';
import { inkEl, INK } from './ink.js';
import { t, lang } from '../data/lang.js';
import { forecast, feelOf, SLOTS } from '../world/conditions.js';
import { leaf } from './leaf.js';

export const PLACES = ['hub', ...SECTOR_IDS];
export const placeName = id => SECTORS[id][lang === 'th' ? 1 : 0];
export const problemsOf = id => (id === 'hub' ? C.boulders : sectorLayout(id).boulders);
export const herePlace = () => (SECTOR_IDS.includes(getSector()) ? getSector() : 'hub');
export const sentIn = (id, ticks) => problemsOf(id).filter(b => ticks[b.id]).length;

// view boxes (x, z, width, height in map units): the portrait one has more sea and sky so the name tags can hang clear of the drawing
const WIDE = [-137, -139, 275, 189], TALL = [-137, -168, 275, 270];
const K = 0.9, AT = { garden: [102, -11], shell: [-102, 10], drip: [0, -108] };
const FILL = { hub: '#efdcb0', garden: '#c5d9a6', shell: '#f2d99f', drip: '#d3d3da' };
const SEA = '#b5ddd0';
const f = v => v.toFixed(1);

// hand-drawn line: every segment cut into short pieces and nudged from a fixed seed
function wob(pts, seed, closed = false, amp = 0.9) {
  const r = rng(seed), out = [], n = pts.length - (closed ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
    for (let j = 0; j < m; j++) out.push([a[0] + (b[0] - a[0]) * j / m + (r() - 0.5) * amp * 2, a[1] + (b[1] - a[1]) * j / m + (r() - 0.5) * amp * 2]);
  }
  if (!closed) out.push(pts[n]);
  return 'M' + out.map(p => f(p[0]) + ' ' + f(p[1])).join('L') + (closed ? 'Z' : '');
}
const blob = (x, z, rad, seed, n = 9) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, q = rad * (0.85 + r() * 0.3); return [x + Math.cos(a) * q, z + Math.sin(a) * q]; }); };
const path = (d, fill, stroke = INK, w = 2.4, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"${extra}/>`;
const bump = (x, z, rad, seed) => path(wob(blob(x, z, rad, seed), seed + 1, true, 0.5), '#e9e2cf', INK, 1.8) + path(`M${f(x - rad * 0.4)} ${f(z + rad * 0.3)}q${f(rad * 0.1)} ${f(-rad * 0.7)} ${f(rad * 0.5)} ${f(-rad * 0.75)}`, 'none', '#8a6f55', 1.4);

// sector-local metres -> map units
function frame(id) {
  const c = AT[id], g = hubGates().find(q => q.to === id).pos, l = Math.hypot(g[0] - c[0], g[1] - c[1]), ux = (g[0] - c[0]) / l, uz = (g[1] - c[1]) / l;
  return p => [c[0] + K * (p[0] * uz + p[1] * ux), c[1] + K * (p[1] * uz - p[0] * ux)];
}
const hubBlob = () => blob(C.world.center[0], C.world.center[1], 34, 311, 18).map(p => [p[0], Math.min(p[1], 21)]);

function coast(sectors) {
  // hub shore as in world/terrain.js, then round the west past the sectors that touch the sea (their flat outline edge)
  const shore = []; for (let x = 150; x >= -76; x -= 9) shore.push([x, 27 + (fbm(x * 0.05, 5) - 0.5) * 8]);
  const edge = id => { const s = sectors.find(q => q.id === id), L = s.L; return L.outline.filter(p => Math.abs(p[L.sea.axis] - L.sea.limit) < 0.02).map(s.P).sort((a, b) => b[1] - a[1]); };
  return [...shore, [-92, 40], [-116, 38], ...edge('shell'), [-129, -24], [-110, -54], [-74, -76], [-46, -84], ...edge('drip'), [-36, -146], [-44, -178]];
}

function svg(ticks, VB) {
  const sectors = SECTOR_IDS.map(id => ({ id, L: sectorLayout(id), P: frame(id) })), line = coast(sectors);
  let s = `<rect x="${VB[0]}" y="${VB[1]}" width="${VB[2]}" height="${VB[3]}" rx="6" fill="#f3e8cb"/>`;
  s += path(wob(line, 17) + `L-160 -178L-160 120L150 120L150 ${f(line[0][1])}Z`, SEA, 'none', 0) + path(wob(line, 17), 'none', INK, 2.8);
  for (const [x, z] of [[-66, 40], [-20, 42], [38, 39], [92, 43], [-112, -80], [-84, -112], [-62, -128], [-120, -118], [-96, -154], [-108, 72], [-34, 84], [48, 70], [104, 90]]) s += path(`M${x - 8} ${z}q4-4 8 0t8 0`, 'none', '#2f9c9a', 1.8);
  // blobs
  s += path(wob(hubBlob(), 23, true), FILL.hub);
  for (const { id, L, P } of sectors) s += path(wob(L.outline.map(P), 29 + id.length, true, 0.7), FILL[id]);
  // karst: the hub ring (same pillar sequence as world/karst.js, gate gaps left open) and each sector's own arc
  const r = rng(7), [CX, CZ] = C.world.center;
  for (let deg = -22; deg <= 202; deg += 9) {
    const a = deg * Math.PI / 180, R = 51 + (r() - 0.5) * 5; r(); const rad = 7 + r() * 4; r();
    if (!HUB_GAP_DEG.includes(deg)) s += bump(CX + Math.cos(a) * R, CZ - Math.sin(a) * R, rad * 0.72, 100 + deg);
  }
  for (const { L, P } of sectors) L.arc.forEach((p, i) => { if (i % 2 === 0) { const [x, z] = P([p.x * 0.92, p.z * 0.92]); s += bump(x, z, p.r * 0.62, 400 + i); } });
  // trails
  const dash = (pts, seed) => path(wob(pts, seed, false, 0.35), 'none', '#8a5a3a', 2, ' stroke-dasharray="5 4"');
  const hg = hubGates();
  hg.forEach((g, i) => { s += dash(g.path, 51 + i); const sec = sectors.find(q => q.id === g.to); s += dash([g.pos, sec.P(sec.L.gate.pos)], 61 + i); });
  C.boulders.forEach((b, i) => { s += dash([C.world.camp, b.pos], 71 + i); });
  for (const { L, P } of sectors) L.trails.forEach((tr, i) => { s += dash(tr.map(P), 81 + i); });
  // one pebble per problem, filled when ticked
  const peb = (id, p, i) => path(wob(blob(p[0], p[1], 4.1, 200 + i * 7, 7), 9 + i, true, 0.15), ticks[id] ? '#a94722' : '#fffaec', INK, 2, ` data-peb="${id}" data-on="${ticks[id] ? 1 : 0}"`)
    + (ticks[id] ? path(`M${f(p[0] - 2)} ${f(p[1])}l1.6 1.8 2.8-3.6`, 'none', '#fff', 1.6) : '');
  C.boulders.forEach((b, i) => { s += peb(b.id, b.pos, i); });
  sectors.forEach(({ L, P }, n) => L.boulders.forEach((b, i) => { s += peb(b.id, P(b.pos), 10 * (n + 1) + i); }));
  const box = { hub: hubBlob(), ...Object.fromEntries(sectors.map(q => [q.id, q.L.outline.map(q.P)])) };
  return { markup: `<svg viewBox="${VB.join(' ')}" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`, box };
}

export const hat = (s = 30) => `<svg class="hat" viewBox="0 0 32 22" width="${s}" height="${s * 22 / 32}" aria-hidden="true" fill="#f2b441" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><path d="M7 15q0-13 9-13t9 13z"/><path d="M2 16q14-4 28 0-2 4-14 4T2 16z"/><path d="M8 11q8 2 16 0" fill="none" stroke="#a94722"/></svg>`;

// W1: hand-drawn weather: sun, or cloud over the sun on a humid slot; wind lines (an arrow in: from the sea, out: from the land)
const SUN = '<circle cx="12" cy="11" r="5.5" fill="#f2b441"/><path d="M12 1v2.500M3 11h2.500M21 11h-2.500M5 4l2 2M19 4l-2 2M5 18l1.500-1.500M19 18l-1.500-1.500"/>';
const CLOUD = '<circle cx="16" cy="8" r="4.5" fill="#f2b441"/><path d="M5 19q-4-1-2-5 1-3 4-2 1-5 7-4 4 1 4 5 4 0 3 4-1 2-4 2z" fill="#fffaec"/>';
const WIND = { onshore: '<path d="M30 7q7-3 9 0t-3 3M27 13h13M30 18q6 3 8 0M31 10l-4 3 4 3"/>', offshore: '<path d="M26 7q7-3 9 0t-3 3M27 13h13M26 18q6 3 8 0M36 10l4 3-4 3"/>', none: '' };
const sky = q => `<svg viewBox="0 0 42 22" width="42" height="22" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${q.hum >= C.cond.humid ? CLOUD : SUN}${WIND[q.wind]}</svg>`;
function forecastStrip() {
  const F = forecast(), el = document.createElement('div'); el.className = 'fcast'; el.setAttribute('role', 'list'); el.setAttribute('aria-label', t('fcT'));
  el.innerHTML = [F.now, ...F.next].map((q, i) => { const feel = feelOf(q.f), name = t('slot')[SLOTS[q.slot]], when = i === 0 ? t('fcNow') : q.day > F.now.day ? t('fcTmr') : '';
    return `<div role="listitem" class="${i ? '' : 'now'}${F.good && q.day === F.good.day && q.slot === F.good.slot ? ' pick' : ''}" data-slot="${q.slot}" data-feel="${feel}" data-wind="${q.wind}" aria-label="${when} ${name}: ${t('feel')[feel]}, ${t('wind')[q.wind]}"><small>${when || '&nbsp;'}</small><b>${name}</b>${sky(q)}<span>${leaf(feel, 15)} ${t('feel')[feel]}</span></div>`; }).join('');
  return el;
}

// fills `host` with the drawing and one real button per place (box = the blob; the paper name tag belongs to the button)
export function drawMap(host, { ticks, tall, onPick }) {
  const VB = tall ? TALL : WIDE, { markup, box } = svg(ticks, VB), here = herePlace(), pct = (v, i) => ((v - VB[i]) / VB[i + 2] * 100).toFixed(2) + '%';
  host.innerHTML = `<div class="mapw${tall ? ' tall' : ''}" style="aspect-ratio:${VB[2]}/${VB[3]}">${markup}</div>`;
  const wrap = host.firstElementChild;
  host.parentElement?.querySelector('.fcast')?.remove(); host.before(forecastStrip());
  PLACES.forEach((id, i) => {
    const xs = box[id].map(p => p[0]), zs = box[id].map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const b = document.createElement('button'), n = problemsOf(id).length, k = sentIn(id, ticks);
    b.className = 'mp mp-' + id; b.dataset.k = 'p-' + id;
    b.style.cssText = `left:${pct(x0, 0)};top:${pct(z0, 1)};width:${((x1 - x0) / VB[2] * 100).toFixed(2)}%;height:${((z1 - z0) / VB[3] * 100).toFixed(2)}%`;
    b.setAttribute('aria-label', `${placeName(id)}, ${t('tally', k, n)}${id === here ? ', ' + t('here') : ''}`);
    b.innerHTML = `<span class="inked mlb">${id === here ? hat() : ''}<b>${placeName(id)}</b><small>${k}/${n}</small></span>`;
    b.addEventListener('click', () => onPick(id)); wrap.append(b);
    inkEl(b.firstChild, { r: 10, seed: 91 + i, so: 0.3 });
  });
}

const css = document.createElement('style');
css.textContent = `.jin.mapv{overflow:auto;padding:16px}.jin.mapv.wide{flex-direction:column;padding:20px 28px}
.fcast{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:4px 0 0;max-width:520px;width:100%;flex:none}
.fcast>div{display:flex;flex-direction:column;align-items:center;padding:2px 1px 3px;border:2px dashed #26312f55;border-radius:10px 13px 9px 12px;line-height:1.2;text-align:center}
.fcast .now{border-style:solid;border-color:${INK};background:#fffaec}.fcast .pick{border-style:solid;border-color:#a94722;background:#f2b44155}
.fcast small{font-size:12px;font-weight:600}.fcast b{font-size:14px}.fcast span{font-size:13px;font-weight:700;white-space:nowrap}
.mapbox{flex:1 0 auto;display:flex;align-items:center;justify-content:center;margin:6px 0}.wide .mapbox{flex:1;min-height:0;container-type:size}
.mapw{position:relative;width:100%}.wide .mapw{width:min(100cqw,100cqh * ${(WIDE[2] / WIDE[3]).toFixed(4)})}
.mapw>svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:hidden;border:2.5px solid ${INK};border-radius:11px 14px 10px 13px}
.mp{position:absolute;min-width:44px;min-height:44px;padding:0;border:0;background:none;border-radius:40%;cursor:pointer;color:inherit;touch-action:manipulation}
.mlb.inked{display:flex;flex-direction:column;align-items:center;width:max-content;padding:2px 8px 3px;white-space:nowrap;line-height:1.25}
.mlb b{font-size:15px}.mlb small{font-size:15px}.mlb .hat{position:absolute;top:-13px;right:-9px;transform:rotate(9deg)}
.mp-hub .mlb{left:50%;top:67%;transform:translateX(-50%)}.mp-garden .mlb{right:0;bottom:100%}.mp-shell .mlb{left:0;bottom:100%}.mp-drip .mlb{left:calc(100% - 2px);top:8%}
.tall .mp-garden .mlb,.tall .mp-shell .mlb{top:100%;bottom:auto}.tall .mp-shell .mlb{left:-8px}.tall .mp-hub .mlb{left:56%}
.mp:active .mlb{margin-top:2px}
.mfoot{display:flex;flex-direction:column;align-items:flex-start}.wide .mfoot{flex-direction:row;align-items:center;justify-content:space-between;gap:20px}.wide .mfoot .qs{margin:4px 0}.wide .mfoot .set{margin:0;flex:none}.wide .mfoot:has([data-k=p]){flex-wrap:wrap;gap:4px 20px}.wide .mfoot:has([data-k=p]) .set{flex:1 1 100%}
.key2{display:flex;gap:4px 16px;flex-wrap:wrap;font-size:15px;align-items:center;margin-bottom:2px}.key2 span{display:flex;gap:6px;align-items:center}
.key2 i{width:14px;height:13px;border:2px solid ${INK};border-radius:48% 52% 45% 55%;background:#fffaec}.key2 i.on{background:#a94722}
.top{display:flex;align-items:center;gap:12px;margin-bottom:6px;padding-right:60px}.top h2{padding:0}.top button.sm{flex:none;display:flex;align-items:center;gap:4px;padding:6px 14px 6px 8px}.top .ic{width:22px;height:22px}
.jin.listv:not(.wide) .jt{width:180px;height:214px}
.jin.wide.listv .pg{overflow:auto;padding-right:2px}.jin.listv .row{flex:none}.jin.wide.listv .row{min-height:60px;padding:4px 10px}`;
document.head.append(css);
