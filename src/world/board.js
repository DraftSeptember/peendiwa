// N15 the camp boards. Owner: "an announcement board at the camps: climb plans, groups, events".
// A wooden notice board at Basecamp (the Blender island's own Camp_NoticeBoard at island.json camp.rest.board: no second one is built there), at My Camp and at each wild camp. Pill "Read board" (E) opens the pinned notes (ui/boardPanel.js, the N8 panel):
// today's climb plans of the camp's people (Nok and Pim on the Monolith: Join from the board takes you to the wall foot and starts the group's multi-pitch), the open groups,
// this week's event with its progress (data/events.js), tips, and your own plan: pin a route and a time, Fah answers "I'll come!" and at that time she is at the route's foot.
// A lazy chunk loaded when the game is idle (JS at start <= 320 KB gzip); the board's mesh is one draw call, made once and shared, on the zone's own group (streamed with it).
import * as THREE from 'three';
import { part, solid, propMat } from './campProps.js';
import { settleMesh } from './footing.js';
import { makeBubble } from '../ui/bubble.js';
import { t, onLang, pname } from '../data/lang.js';
import { getBoard, setBoard } from '../core/save.js';
import { clock } from './conditions.js';
import { L as HOME_L } from './campLayout.js';
import { createEvents, eventOf } from '../data/events.js';
import { openBoard, boardApi } from '../ui/boardPanel.js';
import { dock } from '../ui/theme.js';
import { inkEl } from '../ui/ink.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const BOARD = { reach: 3.2, pill: 2.5, fahNear: 26 };   // (no hiding by distance: G-I3b1 keeps a zone's meshes the same from every spot; a board is 240 triangles, 1 call)
// the board, front to +z: two posts, the cork panel in a frame, a little roof, the notes (the top one in the colour of the week's event)
function boardParts(evCol) {
  const P = [], wood = '#8a6f55', dark = '#6e5440';
  for (const s of [-1, 1]) P.push(part(new THREE.CylinderGeometry(0.07, 0.085, 2.05, 6), wood, s * 0.78, 1.02, 0));
  P.push(part(new THREE.BoxGeometry(1.62, 1.04, 0.07), '#b98f5e', 0, 1.36, 0.02), part(new THREE.BoxGeometry(1.74, 0.07, 0.1), dark, 0, 1.9, 0.03), part(new THREE.BoxGeometry(1.74, 0.07, 0.1), dark, 0, 0.82, 0.03));
  for (const s of [-1, 1]) P.push(part(new THREE.BoxGeometry(1.0, 0.05, 0.5), '#a94722', s * 0.42, 2.12, 0.02, 0, 0, -s * 0.42));
  P.push(part(new THREE.BoxGeometry(1.3, 0.2, 0.02), evCol, 0, 1.73, 0.065));   // the event's banner
  const notes = [[-0.5, 1.4, 0.38, 0.3, '#f8f0da', 0.06], [-0.05, 1.42, 0.34, 0.36, '#f2b441', -0.05], [0.42, 1.38, 0.4, 0.32, '#f8f0da', 0.04], [-0.32, 1.04, 0.44, 0.26, '#e9e2cf', -0.03], [0.3, 1.04, 0.36, 0.26, '#f8f0da', 0.08]];
  for (const [x, y, w, h, c, r] of notes) P.push(part(new THREE.BoxGeometry(w, h, 0.012), c, x, y, 0.07, 0, 0, r), part(new THREE.BoxGeometry(0.045, 0.045, 0.03), '#c0392b', x, y + h / 2 - 0.04, 0.085));
  return P;
}
// where the boards stand: Basecamp's from island.json, My Camp's beside its sign, a wild camp's on the side away from its fire and tent
export function boardSpots(D) {
  const camp = D.zones.find(z => z.id === 'camp'), out = [{ id: 'camp', zone: 'camp', pos: camp.rest.board, face: camp.center, island: true, r: 0.73 }];
  out.push({ id: 'home', zone: 'home', pos: [HOME_L.sign[0] + 3.6, HOME_L.sign[1] + 1.2], face: HOME_L.fire });
  for (const c of D.wildCamps) {
    const vx = c.fire[0] - c.at[0], vz = c.fire[1] - c.at[1], d = Math.hypot(vx, vz) || 1, px = -vz / d, pz = vx / d;
    out.push({ id: c.id, zone: c.zone, pos: [c.at[0] + px * 4.6 - vx / d * 1.2, c.at[1] + pz * 4.6 - vz / d * 1.2], face: c.at, wild: true, keep: [c.at, c.fire, c.tent] });
  }
  return out;
}

// env: { D, zones, live, hero, camera, input, modes, colliders, groundHeight, walls: () => [every wall with a marker], kindOf(id), watched(), join() -> Promise<bool>, can(), createFriend (world/npcs.js) }
// (npcs.js comes in from islandMain: imported here it splits the start chunk, +0.3 KB)
export function createBoards(env) {
  const { D, zones, live, hero, camera, input, modes, colliders, groundHeight } = env;
  // a note at the bottom centre (the event's reward, Fah's answer)
  const note = document.createElement('div'); note.id = 'n15note'; note.className = 'inked toast'; note.setAttribute('role', 'status');
  note.style.cssText = 'display:none;padding:7px 16px 9px;pointer-events:none;font-weight:700;font-size:var(--fs-b);max-width:min(560px,calc(100vw - 32px));text-align:center';
  dock(note, 'bc', 6); let noteT = 0;
  const say = (txt, sec = 4) => { note.textContent = txt; note.style.display = 'block'; noteT = sec; inkEl(note, { r: 12, fill: '#f8f0da', seed: 177 }); };
  const events = createEvents({ kindOf: env.kindOf, watched: env.watched, say });
  const ev = eventOf(), geo = solid(boardParts(ev.col)).geometry;
  // a board of ours stands clear of the trees and rocks (0.9 m) and of a wild camp's pitch, fire and tent (3.6 m): the first clear spot round the planned one
  const clearOf = (x, z, keep = []) => Math.min(...colliders.map(c => Math.hypot(c.x - x, c.z - z) - c.r - 0.9), ...keep.map(k => Math.hypot(k[0] - x, k[1] - z) - 3.6));
  function placeOf(s) {
    for (const r of [0, 1, 2, 3]) for (let a = 0; a < (r ? 8 : 1); a++) { const x = s.pos[0] + r * Math.cos(a * Math.PI / 4), z = s.pos[1] + r * Math.sin(a * Math.PI / 4); if (clearOf(x, z, s.keep) >= 0) return [x, z]; }
    return s.pos;
  }
  const spots = boardSpots(D).map(s => {
    if (!s.island) s.pos = placeOf(s);
    const Z = zones.get(s.zone), y = groundHeight(s.pos[0], s.pos[1]), yaw = Math.atan2(s.face[0] - s.pos[0], s.face[1] - s.pos[1]);
    let m = null;
    if (!s.island) {
      m = new THREE.Mesh(geo, propMat()); m.castShadow = m.receiveShadow = true; m.name = 'board-' + s.id; m.position.set(s.pos[0], y, s.pos[1]); m.rotation.y = yaw; settleMesh(m, groundHeight); Z?.group.add(m);   // O1b: both legs in the ground (was: at the ground under its middle)
      const c = { x: s.pos[0], z: s.pos[1], r: 0.45, h: 2.2, board: s.id }; colliders.push(c); Z?.colliders?.push(c);
    }
    // the reading spot: in front of the board
    const out = (s.r ?? 0.45) + 1.1; return { ...s, Z, y, yaw, mesh: m, front: [s.pos[0] + Math.sin(yaw) * out, s.pos[1] + Math.cos(yaw) * out] };
  });
  const pill = makeBubble('', { fill: '#f2b441', onClick: () => B.open(B.near), seed: 179 }); pill.el.classList.add('boardpill');
  const setPill = () => pill.set(`<div class="t1">${t('readBoard')}${document.documentElement.dataset.kb ? '<span class="key" data-key="E"></span>' : ''}</div>`);
  onLang(setPill); setPill();
  const V = new THREE.Vector3();
  const nearest = () => { if (modes.mode !== 'walk' || modes.uiOpen || hero.s.busy || !env.can()) return null; for (const s of spots) if (s.Z && live.has(s.Z) && Math.hypot(hero.s.x - s.pos[0], hero.s.z - s.pos[1]) < BOARD.reach + (s.r ?? 0.45)) return s; return null; };
  input.on('key', c => { if (c === 'KeyE' && B.near && pill.visible) B.open(B.near); });

  // ---- your plan and Fah
  const fah = env.createFriend(camera, hero);
  const wallOf = id => env.walls().find(w => w.id === id);
  const zoneOfWall = w => { for (const [id, Z] of zones) if (Z.walls.includes(w)) return id; return w.zone ?? null; };   // (the hub's first three problems have no zone of their own: the zone that holds them)
  // a route's foot for Fah: out from the rock past the marker, a step to the side, clear of the colliders
  function footOf(w) {
    if (w.belay) return [w.belay.x, w.belay.z];
    const cx = w.pos?.[0] ?? w.marker.x, cz = w.pos?.[1] ?? w.marker.z; let dx = w.marker.x - cx, dz = w.marker.z - cz; const d = Math.hypot(dx, dz);
    if (d < 0.1) { dx = Math.sin(w.yaw ?? 0); dz = Math.cos(w.yaw ?? 0); } else { dx /= d; dz /= d; }
    let x = w.marker.x + dx * 1.6 - dz * 1.4, z = w.marker.z + dz * 1.6 + dx * 1.4;
    for (let it = 0; it < 3; it++) for (const c of colliders) { const ex = x - c.x, ez = z - c.z, e = Math.hypot(ex, ez), m = c.r + 0.4; if (e < m && e > 1e-6) { x += ex / e * (m - e); z += ez / e * (m - e); } }
    return [x, z];
  }
  const slotNow = () => clock.day * 3 + clock.slot, slotOf = p => p.day * 3 + p.slot;
  // the plan's state: 'wait' (later today) | 'on' (now: Fah is there) | 'done' (sent while she watched) | 'missed'
  const planState = p => (!p ? null : p.done ? 'done' : slotOf(p) > slotNow() ? 'wait' : slotOf(p) === slotNow() ? 'on' : 'missed');
  let fahFor = null, greeted = false;
  function placeFah() {
    const p = getBoard().plan, s = planState(p), w = p && wallOf(p.route), Z = w && zones.get(zoneOfWall(w) ?? p.zone);
    const want = (s === 'on' || (s === 'done' && slotOf(p) === slotNow())) && w && Z && live.has(Z) ? p : null;   // (after your send she stays till the time is over)
    if (!want) { if (fah.n.on) fah.hide(); fahFor = null; return; }
    if (fahFor !== want.route + slotOf(want)) {
      const [x, z] = footOf(w); fah.put(x, z, Math.atan2(w.marker.x - x, w.marker.z - z)); fahFor = want.route + slotOf(want); greeted = false;
    }
    if (!greeted && Math.hypot(hero.s.x - fah.n.x, hero.s.z - fah.n.z) < BOARD.fahNear && s === 'on') { greeted = true; fah.say(t('fahHere', pname(w))); }
  }
  addEventListener('climb:complete', e => {
    const p = getBoard().plan; if (!p || e.detail?.nok || e.detail?.id !== p.route || planState(p) !== 'on') return;
    setBoard(b => { b.plan.done = true; }); if (fah.n.on) fah.say(t('fahCheer'), 5, 3);
  });

  // NPC plans of the day: Nok and Pim's Monolith every day (joinable), two more from a small pool that turns with the day
  const POOL = [['pim', 'woods'], ['nok', 'dws'], ['pim', 'coast'], ['nok', 'crags']];
  const B = {
    spots, events, fah, near: null, say, get plan() { return getBoard().plan; }, planState,
    plans() { const d = clock.day; return [{ who: 'nokPim', what: 'mono', slot: 0, join: true }, { who: POOL[d % 4][0], what: POOL[d % 4][1], slot: 1 }, { who: POOL[(d + 1) % 4][0], what: POOL[(d + 1) % 4][1], slot: 2 }]; },
    // the routes you may pin at a board: the nearest ten with a marker (boulders and lead routes; not the Monolith's pitches nor the deep water)
    routesNear(s) { return env.walls().filter(w => w.marker && ['boulder', 'lead'].includes(env.kindOf(w.id))).map(w => [w, Math.hypot(w.marker.x - s.pos[0], w.marker.z - s.pos[1])]).sort((a, b) => a[1] - b[1]).slice(0, 10).map(a => a[0]); },
    // the times you may pin: now and the next two slots of the clock
    times() { return [0, 1, 2].map(i => { const k = slotNow() + i; return { day: Math.floor(k / 3), slot: k % 3, now: i === 0 }; }); },
    pin(route, when) {
      const w = wallOf(route); if (!w) return false;
      setBoard(b => { b.plan = { route, zone: zoneOfWall(w) ?? 'camp', day: when.day, slot: when.slot, who: 'fah', made: new Date().toISOString().slice(0, 10) }; });
      fah.hide(); fahFor = null; say(t('reply', t('who').fah), 3.5); return true;
    },
    unpin() { setBoard(b => { b.plan = null; }); fah.hide(); fahFor = null; },
    nameOf: id => { const w = wallOf(id); return w ? pname(w) : id; },
    async join() { boardApi.close(); return env.join(); },
    open(s) { if (!s) return false; return openBoard(B, s); },
    update(dt, tm) {
      B.near = nearest(); pill.show(!!B.near);
      if (B.near) { setPill(); V.set(B.near.pos[0], B.near.y + BOARD.pill, B.near.pos[1]); pill.place(V, camera); }
      events.tick(dt); placeFah(); fah.update(dt, tm);
      if (noteT > 0 && (noteT -= dt) <= 0) note.style.display = 'none';
    },
    draw(rig) { fah.draw(rig); },
  };
  return B;
}
