// N16 the training corner and the massage hut at Basecamp (island.json camp.train: [x, z, yaw deg], the front of a thing is (sin yaw, cos yaw)). A lazy chunk: islandMain.js loads it
// when Basecamp is first shown. In it:
// - a hangboard and a campus board (one merged prop mesh with the hut and the mat: one draw call). "Hangboard" / "Campus board" (E) open their game (ui/trainHud.js). A passed
//   session makes you a little stronger once a day, capped (climb/trainHook.js TRAIN: max stamina +2 a day up to 5 days, dyno reach +1.5 cm a day up to 5 days); every session counts
//   in the day's training sessions (climb/progress.js), and tired tendons (too many sessions or pumped-out pops today) gain nothing until a massage or a night's rest.
// - the system wall: three short circuits on plywood boards, made by the boulder generator (genProblem holds on a low-segment boulderGeo, painted plywood) and climbed as any
//   problem (islandMain.js addCampBoulders). The clock runs from the start of a try to the top; the best time of each is saved.
// - the massage hut and the stretching mat (world/massage.js).
// The journal's Climber page shows the gains, the best times and a waiting buff (trainHook.page).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, tri, propMat } from './campProps.js';
import { follow, settle } from './footing.js';
import { stream } from './gen/rng.js';
import { genProblem } from './gen/problem.js';
import { makeBubble } from '../ui/bubble.js';
import { modes } from '../core/modes.js';
import { t, onLang } from '../data/lang.js';
import { S as STR } from '../data/strings.js';
import { getTrain, setTrain, today } from '../core/save.js';
import { trainSession, modifiers } from '../climb/progress.js';
import { trainHook, TRAIN } from '../climb/trainHook.js';
import { createTrainHud, GAME } from '../ui/trainHud.js';
import { createMassage, hutParts, matParts, RUB } from './massage.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const RAD = Math.PI / 180;
export const TRAINING = { pillR: 2.4, stand: 1.7, holdsR: 18, propsR: 40, circuits: [['V0', 12], ['V1', 17], ['V2', 22]], board: { w: 3.6, h: 3.1, d: 1.4, seg: [6, 7, 2] } };

// a hangboard on a frame (local frame: you stand at +z), and a campus board leaning out over you
function hangParts() {
  const P = [], wood = '#8a6f55';
  for (const sd of [-1, 1]) P.push(part(new THREE.BoxGeometry(0.14, 2.6, 0.14), wood, sd * 0.95, 1.3, 0));
  P.push(part(new THREE.BoxGeometry(2.1, 0.16, 0.16), wood, 0, 2.55, 0), part(new THREE.BoxGeometry(1.1, 0.24, 0.12), '#c99a62', 0, 2.25, 0.08));
  for (const x of [-0.32, 0, 0.32]) P.push(part(new THREE.BoxGeometry(0.22, 0.05, 0.06), '#7a5a3c', x, 2.22, 0.16));   // the edges
  P.push(part(new THREE.BoxGeometry(0.7, 0.2, 0.5), '#b58a5a', 0, 0.1, 0.55));   // a step
  return P;
}
function campusParts() {   // the board leans out over you by `lean` (its top towards +z), seven rungs on it
  const P = [], wood = '#8a6f55', lean = 0.26, c = Math.cos(lean), sn = Math.sin(lean);
  for (const sd of [-1, 1]) P.push(part(new THREE.BoxGeometry(0.14, 3.0, 0.14), wood, sd * 0.85, 1.5, -0.35));
  P.push(part(new THREE.BoxGeometry(1.5, 2.6, 0.1), '#d9b47e', 0, 1.55, 0, 0, lean));
  for (let i = 0; i < 7; i++) { const yl = -1.0 + i * 0.32; P.push(part(new THREE.BoxGeometry(1.3, 0.05, 0.07), '#7a5a3c', 0, 1.55 + yl * c - 0.08 * sn, yl * sn + 0.08 * c, 0, lean)); }
  return P;
}
// a system-wall board (the boulder's local frame: y from the ground, the face at +z): three plywood sheets leaning out by b.angle from the ground up, plywood cheeks to a post frame at the back
function boardGeo(b) {
  const P = [], a = Math.tan(b.angle * RAD), n = 3, sw = b.w / n, tone = ['#d9b47e', '#cfa56c', '#e3c28f'], z0 = b.d / 2, zb = -b.d / 2 + 0.1, top = z0 + a * b.h;
  for (let i = 0; i < n; i++) P.push(part(new THREE.BoxGeometry(sw - 0.03, b.h, 0.12), tone[i], -b.w / 2 + sw * (i + 0.5), b.h / 2, z0 - 0.06));
  const face = P.length;
  for (const sd of [-1, 1]) {
    const x = sd * (b.w / 2 - 0.02);
    P.push(tri([x, 0, zb], [x, b.h, zb], [x, b.h, top - 0.1], '#c99a62'), tri([x, 0, zb], [x, b.h, top - 0.1], [x, 0, z0 - 0.1], '#c99a62'));
    P.push(part(new THREE.BoxGeometry(0.14, b.h + 0.1, 0.14), '#8a6f55', sd * (b.w / 2 - 0.12), (b.h + 0.1) / 2, zb));
  }
  P.push(part(new THREE.BoxGeometry(b.w, 0.1, top - zb), '#8a6f55', 0, b.h + 0.04, (top + zb) / 2));   // the lid
  for (let k = 0; k < face; k++) { const p = P[k].attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + a * Math.max(0, p.getY(i))); }
  const g = mergeGeometries(P); P.forEach(q => q.dispose()); g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); g.computeVertexNormals(); return g;   // indexed: the face grid (gen/raster.js) reads the index
}
const at = ([x, z, yaw], dx = 0, dz = 0) => { const r = yaw * RAD, c = Math.cos(r), s = Math.sin(r); return { x: x + c * dx + s * dz, z: z - s * dx + c * dz, yaw: r }; };   // local (dx, dz) -> world

export function createTraining({ D, group, camera, cam, hero, input, colliders, groundHeight, addBoulders, isLive, climbWalls }) {
  const camp = D.zones.find(z => z.id === 'camp'), SP = camp.train;
  const stand = k => { const s = at(SP[k], 0, TRAINING.stand + (k === 'hut' ? 1.6 : 0)); return { x: s.x, z: s.z, yaw: s.yaw + Math.PI }; };   // where you stand: in front, facing it
  const hud = createTrainHud({ onDone: (k, score, pass) => done(k, score, pass) });

  // ---- the props: one mesh
  const parts = [], put = (list, k) => { const s = at(SP[k]); for (const g of list) { g.rotateY(s.yaw); g.translate(s.x, groundHeight(s.x, s.z), s.z); parts.push(g); } if (k === 'mat') follow(list, groundHeight, s.x, s.z, -0.01); else settle(list, groundHeight); };   // O1b: as one piece, on the ground under its whole foot (the mat lies along it)
  put(hangParts(), 'hang'); put(campusParts(), 'campus'); put(hutParts(), 'hut'); put(matParts(), 'mat');
  const props = new THREE.Mesh(mergeGeometries(parts), propMat()); parts.forEach(g => g.dispose()); props.name = 'n16-props'; props.castShadow = props.receiveShadow = true; group.add(props);
  for (const k of ['hang', 'campus']) { for (const sd of [-1, 1]) { const p = at(SP[k], sd * 0.95, 0); colliders.push({ x: p.x, z: p.z, r: 0.2, h: 2.6, n16: k }); } }
  { const h = at(SP.hut); colliders.push({ x: h.x, z: h.z - 0, r: 1.75, h: 2.4, n16: 'hut' }); }

  // ---- the system wall: three circuits (the boulder generator; plywood paint)
  const B = TRAINING.board;
  const defs = SP.wall.map((w, i) => {
    const [grade, angle] = TRAINING.circuits[i], id = `circuit${i + 1}`, pr = genProblem(stream(D.seed, 'n16-circuit', id), 'overhang', angle, B.h, grade), lim = B.w / 2 - 0.45;
    const holds = pr.holds.filter((h, k, l) => k < 2 || k === l.length - 1 || k % 2 === 1).map((h, k) => ({ ...h, i: k, u: Math.max(-lim, Math.min(lim, h.u)) }));   // short: the start pair, every other move, the top
    return { id, sector: 'camp', zone: 'camp', kind: 'overhang', pos: [w[0], w[1]], yaw: w[2] * RAD, w: B.w, h: B.h, d: B.d, angle, seg: B.seg, grade: pr.grade, name: STR.en.trCircuit[i], nameTh: STR.th.trCircuit[i], geoSeed: 91 + i * 5.1, start: pr.start, holds, board: true, geo: null, mat: propMat() };
  });
  for (const d of defs) d.geo = boardGeo(d);   // islandMain.js addCampBoulders puts it in place of the generated rock
  const circuits = addBoulders(defs);
  const isCircuit = id => circuits.some(b => b.id === id), nameOf = id => { const i = circuits.findIndex(b => b.id === id); return t('trCircuit')[i] ?? id; };
  let run = null;   // { id, t }: the clock of a circuit try
  addEventListener('climb:complete', e => {
    if (!run || e.detail.id !== run.id || e.detail.nok) return;
    const sec = Math.round(run.t * 10) / 10, was = getTrain().circuits[run.id], best = !was || sec < was, id = run.id; run.done = true;
    if (best) setTrain(r => { r.circuits[id] = sec; });
    hud.say(() => t(best ? 'circuitBest' : 'circuitTime', nameOf(id), fmt(sec)), 4.5);
  });
  const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

  // ---- the board games: a passed session, once a day, up to the cap
  function done(k, score, pass) {
    const tired = modifiers().tired; trainSession();
    setTrain(r => { r[k].best = Math.max(r[k].best, score); }); trainHook.reset();
    if (!pass) return t('trTryAgain');
    if (tired) return t('trTired');
    const r = getTrain()[k], cap = k === 'hang' ? TRAIN.coreDays : TRAIN.dynoDays;
    if (r.last === today()) return t('trDoneToday');
    if (r.days >= cap) return t('trMaxed');
    setTrain(x => { x[k].days++; x[k].last = today(); }); trainHook.reset();
    return k === 'hang' ? t('trGainCore', TRAIN.core) : t('trGainDyno', +(TRAIN.dyno * 100).toFixed(1));
  }
  const status = k => () => { const r = getTrain()[k], cap = k === 'hang' ? TRAIN.coreDays : TRAIN.dynoDays; return { today: t(r.days >= cap ? 'trFull' : r.last === today() ? 'trTodayDone' : 'trToday'), best: r.best ? t('trBest', t('trScore', r.best, k === 'hang' ? GAME.hang.reps : GAME.campus.beats)) : '' }; };
  const play = k => { if (modes.mode !== 'walk' || modes.uiOpen || hero.s.busy) return false; return hud.open(k, status(k)); };

  // ---- the massage hut and the mat
  const rub = createMassage({ hud, hero, cam, standAt: stand });

  // ---- the pills (E): the nearest thing within reach of where you stand
  const ACT = { hang: () => play('hang'), campus: () => play('campus'), hut: () => rub.rub(), mat: () => rub.stretch() };
  const LABEL = { hang: () => t('trHang'), campus: () => t('trCampus'), hut: () => t('massageFor', RUB.price), mat: () => t('trMat') };
  const pills = {}, pv = new THREE.Vector3();
  for (const k of Object.keys(ACT)) { const b = makeBubble('', { fill: '#f2b441', onClick: () => ACT[k](), seed: 151 + Object.keys(pills).length * 2 }); b.el.classList.add('trainpill'); b.el.dataset.k = k; pills[k] = { b, html: '' }; }
  const setPill = k => { const q = pills[k], html = `<div class="t1">${LABEL[k]()}${document.documentElement.dataset.kb ? '<span class="key" data-key="E"></span>' : ''}</div>`; if (q.html !== html) { q.b.set(html); q.html = html; } };
  onLang(() => { for (const q of Object.values(pills)) q.html = ''; });
  let near = null;
  function nearest() {
    if (!isLive() || modes.mode !== 'walk' || modes.uiOpen || hero.s.busy || rub.S) return null;
    let best = null, bd = TRAINING.pillR;
    for (const k of Object.keys(ACT)) { const s = stand(k), d = Math.hypot(hero.s.x - s.x, hero.s.z - s.z); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  input.on('key', c => { if (c === 'KeyE' && near && pills[near].b.visible) ACT[near](); });

  // ---- the journal's Climber page: the training section
  trainHook.page = () => {
    const r = getTrain(), esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const li = s => `<li>${esc(s)}</li>`, hd = Math.min(TRAIN.coreDays, r.hang.days), cd = Math.min(TRAIN.dynoDays, r.campus.days);
    const times = circuits.map((b, i) => li(`${t('trCircuit')[i]} (${b.grade}): ${r.circuits[b.id] ? fmt(r.circuits[b.id]) : t('trNoTime')}`)).join('');
    const buff = r.buff ? li(`${t(r.buff === 'loose' ? 'buffLoose' : 'buffStretch')}: ${t('buffNext', r.buff === 'loose' ? 10 : 5)}`) : '';
    return `<h3>${esc(t('trainT'))}</h3><ul class="day" data-k="train">${li(t('trHangLine', hd, TRAIN.coreDays, TRAIN.core * hd))}${li(t('trCampusLine', cd, TRAIN.dynoDays, +(TRAIN.dyno * 100 * cd).toFixed(1)))}${times}${buff}</ul>`;
  };
  let used = null; trainHook.used = b => { used = b; };

  // ---- each frame
  return {
    hud, rub, circuits, defs, props, pills, stand, done, play, hook: trainHook, get run() { return run; }, get near() { return near; },
    update(dt) {
      const live = isLive(); props.box ||= new THREE.Box3().setFromObject(props);
      props.visible = live && Math.hypot(Math.max(props.box.min.x - hero.s.x, 0, hero.s.x - props.box.max.x), Math.max(props.box.min.z - hero.s.z, 0, hero.s.z - props.box.max.z)) < TRAINING.propsR;   // F1: not drawn from My Camp (its budget)
      for (const b of circuits) { const w = climbWalls[b.id]; if (w) w.group.visible = live && (modes.mode !== 'walk' || Math.hypot(hero.s.x - b.pos[0], hero.s.z - b.pos[1]) < TRAINING.holdsR); }   // the holds: near the wall only (Basecamp's budget)
      hud.update(dt); hud.tickNote(dt); rub.update(dt);
      // the circuit clock
      if ((modes.mode === 'climb' || modes.mode === 'fall') && isCircuit(modes.lastProblem)) { if (!run || run.id !== modes.lastProblem) run = { id: modes.lastProblem, t: 0 }; if (!run.done) run.t += dt; }
      else if (modes.mode === 'walk') run = null;
      // the buff chip: waiting for the next climb, or in use on this one
      if (modes.mode === 'walk') used = null;
      hud.chip(used || trainHook.buff(), !!used);
      // the pills
      near = nearest();
      for (const [k, q] of Object.entries(pills)) {
        const on = k === near; if (on !== q.b.visible) q.b.show(on); if (!on) continue;
        setPill(k); const s = at(SP[k]); pv.set(s.x, groundHeight(s.x, s.z) + (k === 'mat' ? 1.4 : k === 'hut' ? 3.6 : 3.0), s.z); q.b.place(pv, camera);
      }
    },
  };
}
