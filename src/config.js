// All tunables. Units: metres, Y up.
// V1 (owner 2026-12-19, graphics overhaul toward docs/art/GOAL_camp.webp): the painterly light, colour and sky are on; ?v1=0 draws the look main had before (the numbers marked "V1 old" at the end of this file), for the before shots and checks
export const V1 = !(typeof location !== 'undefined' && /[?&]v1=0\b/.test(location.search));
export const C = {
  pal: { skyTop:'#5199d0', skyHor:'#e0eef2', sea:'#2f9c9a', seaFar:'#6cc3b4', sand:'#f0dfb8', lime:'#e9e2cf', limeShade:'#a9aca0', stain:'#8a6f55',
    leaf:'#5f9b4c', leafDark:'#3f7a45', terracotta:'#d9683c', marigold:'#f2b441', ink:'#26312f', skin:'#b9805a', teal:'#2fa3a0', dirt:'#c9a56e' },
  creator: false,   // HM2 (owner 2026-12-20): the character creator (ui/creator.js, CC1) is OFF while the player is the owner's rigged model (it only dressed the old figure): it does not open at the first start and the gear panel has no "Change look". true brings it back (files and the saved look stay). HM2b: the same flag hides the colour swatches and the shirt / trousers / hat rows of the gear panel (colour-only, they dressed the old figure); gear effects (gearFx) and the saved gear are untouched.
  sound: false,   // owner 2026-12-09: sound out for now. true brings back the music button, the journal row and all sound
  render: { dpr: 2, dprTouch: 1.5 },   // PERF1: picture pixels a screen pixel, at most; touch screens get dprTouch unless the journal's picture setting asks for sharp
  // C7 (owner 2026-12-19, replaces N20): the play camera like the reference video's technique: close low follow, a very wide curved lens. k 1.0 (barrel; centre zoom 1 + k, the corners stay put: no black corner), fov 116 at the corners.
  // To go back to N20 (a hint of curve): lens.k 0.05, cam fov 74, dist 5.4, up 2.55, aim 0.75, distPortrait 3.5 and the climb numbers marked "N20:" below.
  lens: { k: 1.0 },
  // C7 cam: vertical fov 116 at the corners (portrait keeps >= 58 deg across), 2.7 m back and 1.8 m up (about shoulder height), looking `aim` m over the chest: the hero stands low in the picture, about a third of its height, sky above.
  // (N20: the climb cams (climb, lead, cave, belay, inspect, dws watch) were rescaled for fov 74: distances about x1.3 in landscape, x0.85 in portrait. C7 brings them in and a little under the climber so the rock looks tall.)
  cam: { fov: 116, minHFov: 58, dist: 2.7, up: 1.8, aim: 0.95, near: 0.3, far: 3000, followDelay: 1.5, orbitSpeed: 0.005, distPortrait: 2.6, talkAngle: 0.9, talkEase: 3.2 },
  // V1 ink: an OPTIONAL outline in the post pass (?ink=1 or ink.on), off by default (owner 2026-12-09: no black outlines, like the goal picture). Lines where the depth buffer jumps or folds (silhouettes, creases), col, px wide (x height / 820, 1..1.5), crease = how sharp a fold must be (tan of the turn), fadeA..fadeB m: gone with distance
  ink: { on: typeof location !== 'undefined' && /[?&]ink=1\b/.test(location.search), col: '#26312f', px: 1.2, crease: 0.55, fadeA: 90, fadeB: 260, amt: 0.9 },
  // A1 light (island): warm golden sun from high left of the start views, cool blue-grey sky fill with a warm ground bounce (shade never black),
  // blue air haze by distance (exp2: near things keep full colour, far cliffs and the backdrop go lighter and bluer)
  // V1: the key is a warmer gold, the sky fill a deeper blue; shade = the key's shadow side AND a cast shadow: its own cool lift (col x k of the colour, so it is never black and never grey), cast = the shadow map's coloured shade;
  // ao = contact darkening in the post pass from the depth buffer (r m round a point, k strength 0..1, tint of the dark)
  light: { sun: '#ffe5bf', sunI: 1.9, dir: [-30, 34, 18], sky: '#a6c2f0', bounce: '#cdb89a', hemiI: 2.15, haze: '#b0d0ee', hazeDensity: 0.0015, shade: { col: '#6a80b4', k: 0.58, from: -0.05, to: 0.32, rock: 0.4, leafLit: 0.5, leafShade: 0.75, leafRim: 0.32 }, ao: { r: 0.85, k: 0.75, tint: '#6a6f98' } },
  grade: { sat: 1.08, tint: [1.035, 1.0, 0.955], lift: 0.03, contrast: 0.2, split: 0.5, near: 0.06 },   // post.js: saturation, warm tint, cool lift of the darkest tones (V1: contrast = a soft S curve, split = blue shadows / warm lights)
  // N7 (night run 2026-12-09, owner: "lifeless: texture, shader, lighting, ambient, nature that moves and answers"). Look: ramp = colour of the toon bands (shade cool, key warm); rim = warm edge light on the
  // sun side of the hero / rock / the rest (render/toon.js); fog = the A1 haze x (lo + hi x e^(-height / h)): denser low over the sea; rock = strata (per metre, warped), mottle / band strengths, lichen spots
  // (threshold range, colour, share); ground = grain / mid / broad colour drift of the zone ground; edge = soft ink-free edge in the post pass (k strength, px width at 820 px high; 0 = off); sun = the sun disc
  // and its glow (sky.js). Wind (world/wind.js): dir rad (0 = +x, towards +z), base / gust strength, guide = extra strength while the guiding gust (G) blows; pushR = m round the hero where grass parts.
  // Life (world/life.js): counts; the guiding gust sends guide.n leaves, guide.speed m/s for guide.life s; birds rise when the hero is within birds.scare m, stay away birds.away s, come back when the hero is
  // farther than birds.back m; fireflies glow in these zones (night 0..1 = how dark the evening is there).
  n7: {
    ramp: V1 ? { shade: [0.82, 0.94, 1.26], key: [1.04, 1.0, 0.95] } : { shade: [0.72, 0.92, 1.5], key: [1.07, 1.0, 0.86] }, rim: { col: '#ffd9a0', pow: 2.6, hero: 0.55, rock: 0.3, other: 0.18 }, fog: { lo: 0.55, hi: 1.1, h: 55 },
    rock: { strata: 2.4, mottle: 0.55, band: 0.3, lichen: [0.57, 0.7], lichenCol: '#7d8f4c', lichenAmt: 0.7, top: [0.42, 0.9], topCol: '#6f8a4a', topAmt: 0.7 }, ground: { grain: 0.3, mid: 0.22, broad: 0.2 },
    edge: { k: 0.3, px: 1.0, col: '#2c3a36' }, sun: { disc: [0.9985, 0.9992], glow: 0.45, halo: 0.22 },
    pushR: 2.6, wind: { dir: 0.55, base: 0.8, gust: 0.45, guide: 1.8 }, clouds: 0.0016,
    life: { leaves: 90, butterflies: 12, birds: 7, fireflies: 36, range: 34, guide: { n: 40, speed: 7.5, life: 3.2 }, flock: { scare: 9, away: 14, back: 34 }, night: { camp: 1 }, extra: 1600 },   // N18: extra = vertices kept for world/nature.js (rings, drops, falling leaves, crabs)
  },
  walk: { speed: 3.2, run: 5, runStick: 0.85, accel: 12, turn: 10, radius: 0.35 },
  world: { seed: 'peendiwa-1', genVersion: 1, size: 90, center: [0, -6], bound: 34, maxZ: 22, seaLevel: -0.12, camp: [0, 1], markerRange: 1.6, gateFade: 0.35, gateLabelRange: 17 },
  shadow: { size: 2048, half: 26, radius: 0, bias: -0.0008, normalBias: 0.1 },
  boulders: [
    { id:'easy', kind:'slab', name:'Morning Papaya', nameTh:'มะละกอยามเช้า', grade:'V0', pos:[-17,-9], yaw:0.95, w:4.2, h:3.8, d:3.2, angle:-8 },
    { id:'mid',  kind:'overhang', name:'Tufa Noodle', nameTh:'ก๋วยเตี๋ยวทูฟา',    grade:'V2', pos:[15,-16], yaw:-0.75, w:4.4, h:4.35, d:3.4, angle:15 },
    { id:'hard', kind:'roof', name:'Long Tail', nameTh:'เรือหางยาว',      grade:'V4', pos:[-3,-28], yaw:0.1,  w:5.0, h:4.5, d:3.6, angle:35 },
  ],
  // L1 lead walls: a problem like a boulder (holds and bolts by hand in climb/problems.js). Kept apart from `boulders`, so the bouldering quest, map pebbles and tallies are as before.
  // oldAs: the V band that picks how much of other people's chalk it carries; seg: mesh segments (budget)
  leadWalls: [
    { id:'lead1', lead:true, kind:'vertical', name:'Camp Pillar', nameTh:'เสาหินแคมป์', grade:'6a (5.10a)', oldAs:'V2', pos:[17.5,8.5], yaw:-1.97, w:5.4, h:12.4, d:3.6, angle:3, geoSeed:5.3, seg:[16,40,3] },
  ],
  caveWalls: [],    // L6: the Drip Cave roof lines (world/gen/roof.js fills it at start-up; their rock is built with the sector)
  karstWalls: [],   // L1b: the generated lead routes of the karst ring (world/gen/leadFaces.js fills it at start-up; same format as leadWalls, with holds, bolts, anchor)
  shoes: { upper: '#2f6f6a', climbScale: 1.3, rubber: '#4a4440', pickupDist: 4, sideOff: 1.1 },
  debug: typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'),
  // W1 conditions and friction (world/conditions.js). Per in-game day from a seed: temp C, humidity %, wind. shift: [temp, humidity] by slot; shade: Drip Cave and faces turned north (front.z < -shadeCos).
  // f = 1 - perC x (temp - base[0]) - perH x (hum - base[1]) + windF, clamped; at least one morning or evening with f >= good in every goodEvery days. chalk: f added to a chalked hand.
  // f scales the sloper slip angle, the crimp tremor and pop times and the smear limit; the grip radius of the other types by radius[0] + radius[1] x f (`deaf` types: no change).
  // leaf: sticky from `sticky`, greasy under `greasy`; greasy: shine on found holds, greaseVib ms on a sloper. humid: haze from this humidity, far fog x haze[0], horizon towards haze[1] by haze[2].
  // rest: spots at the two tents and Daeng's hammock, range m, fade s. sway: palm sway phase /s (x windMul in wind), tip amplitude m.
  // grade by slot [sky top, horizon, sun colour, ambient colour] as [hex, mix] (null = the place's own), sun intensity x, sun height x (lower = longer shadows)
  cond: { temp: [18, 34], hum: [50, 95], winds: ['none', 'onshore', 'offshore'], shift: [[-5, -10], [4, 0], [-2, 0]], shade: -4, shadeCos: 0.7,
    base: [21, 60], perC: 0.012, perH: 0.006, windF: { none: 0, onshore: -0.05, offshore: 0.04 }, clamp: [0.7, 1.1], chalk: 0.05, good: 1.0, goodEvery: 4,
    deaf: ['jug', 'tufa', 'pocket'], radius: [0.85, 0.15], sticky: 1.0, greasy: 0.85, greaseVib: 2, shine: 0.22, humid: 78, haze: [0.5, '#e6ede4', 0.45], cool: 24,
    rest: { spots: [[-5.5, 5], [5.5, 4.5], [3.2, 18]], range: 2.8, t: 1.5 }, sway: { rate: 1.3, windMul: 1.6, amp: 0.14 },
    grade: [
      { top: ['#6fa6d6', 0.55], hor: ['#d6e8f2', 0.55], sun: ['#e8f0ff', 0.65], amb: ['#d4e4f8', 0.6], power: 0.95, height: 0.62 },
      null,
      { top: ['#6d86a8', 0.4], hor: ['#f2b441', 0.5], sun: ['#ffa63c', 0.8], amb: ['#ecd2cc', 0.5], power: 1.05, height: 0.55 },
    ] },
  // B1 play as the belayer (climb/belay.js). Rope in metres; slack = paid out - needed (clipping: the needed rope is clipPull longer, she pulls it up).
  // W / S move rate m/s, notch = one wheel step. Zones of the slack mark: tight under good[0], too much over good[1]. Take-in stops at -tight (rope stretch), pay-out at +max.
  // She calls a clip and is short-roped if the slack is still under clipOk after shortT s (pump +shortPump); after selfT s of waiting she pulls it herself (slack = selfSlack).
  // Too tight while she moves: under tugAt she is tugged and moves slow x; under stopAt she waits. fall: chance of one fall at the crux by French grade (66 = 6c+), linear between.
  // catchT: Space within this of the fall = soft catch: hop m more drop, the rope gives softStretch (hard: hardStretch) and she swings in gently (hard: into the wall). minHips: her hips never lower than this over the ground (the card's 1 m, with room for the swing).
  // pace: s before a move, hand speed m/s, s on the hold before gripping. rest: stay on a two-jug rest until pump <= pump, at most max s. takeT: s she sits after Take.
  // lower: m/s on holding S from v0, rising to v1 over `ramp` s after `after` s held; over `easy` m/s she complains. She lowers herself at v0 if you do nothing.
  belay: { rate: 1.2, good: [0.1, 1.1], max: 3.5, clipPull: 1.0, clipOk: -0.05, shortT: 1.5, shortPump: 15, selfT: 6, selfSlack: 0.3,
    fall: [[60, 0.05], [64, 0.2], [72, 0.4]], catchT: 0.4, hop: 0.4, softStretch: 0.45, hardStretch: 0.12, minHips: 1.2, minRest: 1.5,
    // B1b, belaying by watching: the rope starts with `target` m of slack; reachT: she reaches to the tie-in and pulls rope up this long before she needs it; slipT: a foot slips and the body swings out this long before her fall
    // B1c, action keys, nothing automatic: S pays out, W takes in (both `rate` m/s), Space brakes, Shift hops. shortFall: the chance of a fall after a second short-rope in a row; run: m she drops more with no brake;
    // hopT: Shift counts when tapped in the last `hopT` s before the rope comes tight; deck: lowest hips under this height over the ground = near deck; idleT: s without any key before she sets herself down;
    // rating: penalty points (short, run, deck, fast lower, normal catch, set down alone); great/ok: most points for each rating; learn: the share of the holds she used that you learn
    target: 0.45, reachT: 0.7, slipT: 0.7, hintSec: 6, shortFall: 0.4, run: 1.5, hopT: 0.3, deck: 2, fallHigh: 2.8, idleT: 20, ring: 0.6, gap: 14, near: 120,
    rating: { short: 2, run: 3, deck: 3, fast: 2, plain: 1, alone: 3, great: 1, ok: 5 }, learn: { great: 1, ok: 2 / 3, scary: 1 / 3 },
    // the rope from the belayer to the first draw hangs k x the true sag of its slack, plus `over` per metre past the good band (a loop on the ground); it eases at `ease` /s and gets `weight` x the points
    sag: { k: 1.25, over: 0.6, ease: 7, weight: 4 },
    pace: { wait: 0.6, speed: 1.2, feel: 0.35 }, rest: { pump: 15, max: 6 }, takeT: 4, lower: { slow: 0.8, fast: 2.4, easy: 2 }, untieT: 2.6,
    // M1: signal: before a clip she sinks `sink` m and looks down to you (`look` m at the head) and her hand goes `dip` m under the knot first; step: how far you step in to the wall on a soft catch (m);
    // yank: a fall of more than `from` m lifts you off your feet by `k` m for each metre past it, at most `max` m
    signal: { sink: 0.06, look: 0.11, dip: 0.12 }, step: 0.3, yank: { from: 1.5, k: 0.2, max: 0.6 },
    scale: 0.92,
    // N5 camera (climb/belayCam.js): a free orbit round the point between you and her last clip. dist: first distance (it grows to fit a long line), min / max: the wheel's limits (m); pitch: first height angle and its limits (rad);
    // yaw0: first angle off the wall's normal to your side; assist: the most it backs off by itself while she falls. rope: the rope's colour by its slack (tight, good, loose).
    cam: { dist: 4.6, min: 2.5, max: 40, pitch: 0.3, pitchMin: -0.15, pitchMax: 1.3, yaw0: 0.85, assist: 9 }, rope: { tight: '#d23b30', good: '#2f9d62', loose: '#f2b441' } },
  // climb (G2)
  climb: {
    reach: 0.78, solveReach: 0.74, lean: 0.35, snapT: 0.12, offT: 0.35, handSpeed: 3.8,
    // G12: two gauges. stamina / rest / drain below are only the route generator's grade model (world/gen/problem.js), not the live climb.
    stamina: 100, rest: 10,
    pump: { max: 100, drop: 85, rate: { jug: 1, tufa: 2, pocket: 2.6, sloper: 3.2, pinch: 3.6, crimp: 4.5 }, oneHand: 1.3, slab: 0.6, angleDiv: 35,
      smearDeg: 20, smear: 1.25, ground: 0.2, rest: 10, shake: 14, chalkT: 0.6, chalk: 8, chalkMul: 0.85, chalkDur: 30,
      warn: 80, breathe: 60, tremorAt: 4.5, popAt: 6, jitter: 0.003, vibMs: 15, vibEvery: 0.3, sloperHips: 0.25, sloperDeg: 70, sloperDelay: 0.4, pinchLean: 0.45 },
    // G12b shake out (climb/shake.js). rate: pump drop /s by the gripping hold's type, 0 = cannot (jug = pump.shake, the base that endurance raises); the free arm swings amp m at hz;
    // delay: s a hand must hang before a jug shakes by itself. hint: pump at which the one-time card shows, for hintSec; whySec: the "cannot here" line.
    shake: { rate: { jug: 14, tufa: 6, pocket: 6, pinch: 3, sloper: 3, crimp: 0 }, amp: 0.06, hz: 3, delay: 0.5, hint: 60, hintSec: 7, whySec: 3 },
    // F3 (owner 2026-12-14): the body shakes as the forearms near the fall point (climb/tired.js): from pump.drop - span to pump.drop, `body` / `arm` m (start, full) at `hz`;
    // the arm on the easier hold gets `other` of it. hintSec: how long the one-time match-and-shake card stays.
    tired: { span: 20, body: [0.006, 0.03], arm: [0.012, 0.06], other: 0.45, hz: 9, hintSec: 8 },
    // N3 (owner 2026-12-09): match = both hands on one hold. rest: pump drop /s while matched on a big hold of that type (jug = a shake-out), none = a hold too small to rest on (crimp, sloper, small hold: pump x smallMul);
    // gap: how far apart the two hands are drawn on one slot (m, side by side). tag: the "Match" tag shows on the first `tagClimbs` climbs, once each, for tagSec s.
    match: { rest: { jug: 8, tufa: 4, pocket: 3, pinch: 1.5 }, smallMul: 1.3, gap: 0.05, tagClimbs: 3, tagSec: 2.4 },
    // N3 chalk and shake you can see. chalk: the hand dips to the bag at the hip and back (pump.chalkT s), `puff` white specks at the hand, `bag` at the hip; the hand is white and fades over `moves` grips; the friction badge shows while it lasts.
    // shake: the free arm swings `amp` m across and `lift` m up/down at `hz` (a big wide swing), `trail` dots of `trailSec` s follow the hand; the pump gauge shows a green tick and a drain pulse while it falls.
    fx: { moves: 3, puff: 14, bag: 6, puffSec: 1.1, amp: 0.2, lift: 0.1, hz: 2.2, trail: 16, trailSec: 0.6 },
    // G13 / G13c hold mastery, by stage 0 never found / 1 found / 2 Familiar / 3 Dialed-in (counts = learning of G13b; found = 1 count; a tick mark = stage 3)
    mastery: { familiar: 2, dialed: 3, radius: [0.18, 0.22, 0.28, 0.34], pump: [1.4, 1.4, 1.15, 1], feelT: 0.3,
      // G13b: how much of its type shape a hold shows by stage (0 and 1 are flush with the rock), the ease to a new look (s), and the vibrate pattern [on, off, on, ...] ms that a feel gives by type
      reveal: [0, 0, 0.5, 1], revealT: 1.2, vib: { jug: [40], crimp: [8, 40, 8], sloper: [25], pinch: [15, 30, 15], pocket: [10], tufa: [20, 30, 10, 30, 20] },
      ringPx: [26, 17], ringSloper: 35,
      ticks: 4, tickPick: 0.2, tickWipe: 0.16 },
    // G14c grab the limb you touch: pick radius (px) for a finger / the mouse, travel (px) before a foot or the hips move, hand moves a placed foot is kept for,
    // camera look-down while a foot is dragged (deg), climbs that show the grab rings (unless the journal setting keeps them). The hips drag reaches `lean`.
    limbs: { touch: 110, mouse: 80, slop: 6, keep: 2, tilt: 8, ringClimbs: 3 },
    // G14 feet: snap radius of a placed foot (m; the smaller one on an Unknown, unticked spot; a foot-spot tick within tickNear of a hold ticks it),
    // leg reach from the hip joint (drag limit; a placed foot comes back to auto-feet past `release`), hook = foot no lower than hips - hookTol (it turns into an edge once the hips are hookDrop above it),
    // smear slips after slipT on a face over smearDeg overhang or on rock turned more than smearOff off the face normal; a foot let go on blank rock flagOut or more to its own side of the hips is a free (flagging) leg;
    // arm pump factors (they do not stack: an arm takes the best one); cut loose = no foot on a face over cutDeg; a loose foot swings and comes back by itself after looseT
    feet: { snap: 0.15, snapUnknown: 0.1, tickNear: 0.3, reach: 0.88, release: 0.94, hookTol: 0.02, hookDrop: 0.3, smearDeg: 10, smearOff: 25, slipT: 0.4, flagOut: 0.45, hipsIn: 0.15,
      hipsPump: 0.5, flagPump: 0.6, hookPump: 0.5, cutDeg: 15, cutHigh: 0.95, cutPump: 30, cutCore: 10, looseT: 1.2, swing: 0.25, swingHz: 1.1, snapT: 0.14 },
    // G15a: attributes 1..max, going from level n-1 to n costs xpPer * n XP. XP: finger per grip (double on crimp / pinch / pocket), endurance 1 per wallSec on the wall,
    // flexibility 1 per techSec in a hook / flag / hips-in and highXp for a foot put on a hold no lower than hips - highTol (once a hold per attempt), route reading fallXp per fall and dialXp per hold newly Dialed-in.
    // Effects per level above 1: crimp/pinch pump -fingerPump, Unknown crimp pop +popAt s, core max +coreMax, shake-out +shake /s, reach +reach m, hips-in window +hips m;
    // route reading: Dialed-in / Familiar need one attempt less at each level in readAt (never below 1).
    // A day: more than `sessions` training sessions or `pops` pump pops = tired tendons (finger -1 effective, not below 1); more than `grips` crimp/pocket grips = thin skin (grip radius -thinSkin),
    // and the next day callus +1 (1 % friction = sloper slip angle +callusDeg), up to callusMax. Perks: [attribute, level] and their effect.
    train: { max: 10, xpPer: 40, gripXp: 1, hardGripXp: 2, wallSec: 10, techSec: 5, highXp: 1, highTol: 0.25, fallXp: 3, dialXp: 2,
      fingerPump: 0.03, popAt: 0.3, coreMax: 5, shake: 1, reach: 0.01, hips: 0.01, readAt: [4, 8],
      sessions: 3, pops: 5, grips: 60, thinSkin: 0.02, callusDeg: 1, callusMax: 10,
      perks: { silentFeet: ['flex', 4], dropKnee: ['flex', 6], microShake: ['endurance', 5] }, snapBonus: 0.03, dropKnee: 0.8, microShake: 4, toastSec: 4.5 },
    // G13c bare rock. A hold of stage 0 or 1 lies flush: its shape is folded into a patch (half sizes a, b) on the rock surface and not drawn; chalk = the flat smear (half sizes; start holds x start).
    // old = others' chalk by grade: [highest V grade of the band, share of the route's holds, decoys]; its strength oldChalk, decoys keep decoyClear m from every hold.
    // slide: a release without a grip drops the hand `slide` m in slideT s. Help: helpN slides in a row within helpDist m of the topo line = one chalk puff on the next unfound hold.
    bare: { a: 0.13, b: 0.11, chalk: [0.085, 0.052], start: 1.2, lift: [0.012, 0.012, 0.01, 0.008], oldChalk: 0.4, old: [[2, 0.7, 1], [5, 0.4, 2], [8, 0.15, 2], [99, 0, 0]], decoyClear: 0.35, slide: 0.06, slideT: 0.2, helpN: 3, helpDist: 0.6, topSteps: 3 },
    // G13 inspect camera: distance off the face (m), yaw span (rad), drag speeds, tap = a pointer that moved less than tapPx and lasted less than tapT s
    inspect: { dist: 1.7, distPortrait: 1.45, min: 0.6, max: 2.9, yaw: 1.1, turn: 0.006, lift: 0.006, zoom: 0.0015, tapPx: 10, tapT: 0.5 },
    core: { max: 100, cost: 1.5, rest: 3, low: 15, back: 30, lowReach: 0.62 },
    drain: { jug: 1, tufa: 2, pocket: 2.6, pinch: 2.9, sloper: 3.2, crimp: 3.9 },
    arm: 0.39, leg: 0.46, camDist: 2.1, camDistPortrait: 1.75, camLow: -0.2, camSwing: 0.9, enterT: 0.8, padH: 0.14,
    // G16a dyno. Two thumbs still (under still px) for armT, or Space: charge 0-1 in chargeT, hips sink `sink`. Aim: a thumb's drag x aimGain from its hold (desktop: the mouse), at least minAim;
    // the jump goes up to base + extra x charge m. Flight: at the top after apex s, then drops at fallG; a tap within +/- window of the top catches a hold within the hand's radius of the aim (grip no farther than
    // the jump + slack, no nearer than minGap). The other hand trails `trail` of the way. Costs cost core (needs more than need); a catch adds pump. The second thumb may leave liftT after the first.
    dyno: { chargeT: 0.8, base: 0.78, extra: 0.42, apex: 0.4, window: 0.15, cost: 15, need: 30, pump: 10, armT: 0.15, still: 12, liftT: 0.3, minAim: 0.3, aimGain: 1.5, side: 0.05, sink: 0.16,
      slack: 0.02, minGap: 0.15, hover: 0.13, armMax: 0.775, fallG: 5, trail: 0.65, noticeT: 1.8 },
    // L1 lead climbing. A quickdraw within clipR of the free hand's shoulder can be clipped: easy = clipT s, the hand pulling rope first for pullT of it; manual = drag the free hand over the harness
    // (within harnessR of the tie-in, on screen in its depth plane), then let go within manualR of the draw. A fall after the first clip drops 2 x (harness above the last clip) + slack, the rope
    // stretches `stretch` more and comes back; the belayer never lets the hips under floor + minRest. Hanging: Take rests pump `take` /s and core `takeCore` /s. lowerSpeed m/s.
    lead: { clipR: 0.7, clipT: 1.2, pullT: 0.5, drawDrop: 0.14, manualR: 0.12, harnessR: 0.2, slack: 0.5, stretch: 0.4, minRest: 1.0, minLow: 0.6, take: 10, takeCore: 3, lowerSpeed: 2, swingPush: 1.1, catchT: 2.2,
      rope: 44, ropeW: 0.016, camDist: 2.5, camDistPortrait: 2.0, camAim: 0.75, hangDist: 3.8, hangDistPortrait: 3.0,
      // L4 the back mountain (world/karst.js makeBackMassif): the long lines on its two front buttresses, placed as the ring's (below; turn from +z, the sea). bolts under the anchor; gi: hold mix (world/gen/leadRoute.js);
      // ledge: the bolt a person standing on the rest ledge clips from. ropeLen: m (lowering from the anchor reaches the ground). standPump / standCore: per second standing on a ledge; viewT: s at the anchor looking out.
      // view: that camera [out to the side (the line's `side`), off the rock, up] from the hips, looking [back across, out to sea, down] m
      // camera: pull m per m of height while climbing (up to pullMax), restPull / restMax the same while resting. maxS: chalk smears the rock paints at once
      back: { ropeLen: 60, standPump: 14, standCore: 4, viewT: 5, view: [2.6, 0.7, 1.1, 8, 8, 4], viewPortrait: [0.8, -0.3, 2.6, 4, 5, 7], pull: 0.06, pullMax: 1.2, restPull: 0.12, restMax: 2.8, maxS: 64,
        lines: [
          { id: 'back1', rock: 'b0', turn: 8, u: 1, bolts: 13, gi: 5, restEvery: 1, ledge: 6, crux: 17.5, grade: '7a (5.11d)', oldAs: 'V4', side: -1 },
          { id: 'back2', rock: 'b1', turn: 4, u: -2, bolts: 14, gi: 3, restEvery: 1, ledge: 8, crux: 19.5, grade: '6b (5.10c)', oldAs: 'V3', side: 1 },
        ] },
      // L1d lead lines on the natural rock of the ring (world/gen/leadFaces.js). face: width of the climbing surface cut from the pillar, marker distance off the rock, `lift` m the surface lies out of the pillar it is cut from.
      // ring: id (the L1b ids, kept for the saves), rock = pillar (its angle, deg), turn (deg) of the face from looking at the valley's middle, u = m along that face from the pillar's axis,
      // bolts under the anchor, gi: grade (world/gen/leadRoute.js LEAD_GRADES), crux: height (m) of the hard run, ledge: as the back lines'. Names, journal lines and features: world/gen/names.js ROUTES.
      face: { width: 3.6, stand: 2.3, lift: 0.006 },
      ring: [
        { id: 'k14', rock: 14, turn: 12, u: -3, bolts: 6, gi: 6, crux: 7.8 },
        { id: 'k23', rock: 23, turn: -4, u: -0.5, bolts: 7, gi: 1, crux: 11.5 },
        { id: 'k32', rock: 50, turn: 32, u: 5, bolts: 6, gi: 4, crux: 8 },
        { id: 'k41', rock: 32, turn: -24, u: -2, bolts: 5, gi: 3, crux: 8.5, restEvery: 1 },
        { id: 'k59', rock: 59, turn: -24, u: 4.5, bolts: 7, gi: 5, crux: 11.5 },
        { id: 'k77a', rock: 113, turn: 40, u: 6, bolts: 5, gi: 2, crux: 8.5, restEvery: 1 },
        { id: 'k104', rock: 104, turn: -8, u: -1, bolts: 7, gi: 0, crux: 11, ledge: 4 },
        { id: 'k122', rock: 131, turn: 16, u: -4, bolts: 5, gi: 0, crux: 7 },
        { id: 'k158', rock: 158, turn: -24, u: 6, bolts: 7, gi: 5, crux: 10 },
        { id: 'k176', rock: 176, turn: 6, u: -1.5, bolts: 5, gi: 7, crux: 8 },
      ],
      // L6 the Drip Cave roof lines (world/gen/roof.js): both strips (width) stand side by side round x, u0 from there. The profile: `low` deg past vertical at the foot, `mid` by s = bend[0] (metres along the line),
      // flat roof (90) from bend[1] to the lip. over: rock past the anchor; lipPast: the cave's lip beyond the line's end; stand: marker out from the rock; spread: markers apart (x u0); belay: Nok [outward, further out] from the marker;
      // lit: how far the strips' normals turn to the sky. roofDeg: a quickdraw on rock at least this far past vertical is clipped within roofClipR of the shoulder.
      cave: { x: -6.5, width: 3, low: 31, mid: 45, bend: [8.4, 10.6], over: 0.65, lipPast: 0.2, cell: [0.38, 0.42], stand: 2.2, spread: 1.15, belay: [1.7, 0.7], lit: 0.28, roofDeg: 75, roofClipR: 0.6, boltOut: 0.42,
        // the rope in the air: push off the rock (m/s), rope spring /s2 and its damping /s, swing damping /s, harness below the last quickdraw at least `tie` + the slack; the harness is never held nearer the rock than guard,
        // nor its lowest point nearer the floor than minHang. catchT: s of ragdoll; pullT: Take hauls you back up to the last quickdraw. Lowering: settle under the top draw (settleT, `drop` below it),
        // pay out to steerAt over the floor, then Nok steers you to the ground spot (steerT)
        air: { push: 1.5, k: 42, damp: 7, swing: 0.5, tie: 0.35, guard: 0.55, minHang: 1.15, catchT: 3.2, upright: [0.3, 0.9], pullT: 1.6, pullBelow: 0.35, settleT: 1.5, drop: 1.7, steerAt: 3.6, steerT: 2.8 },
        // camera: it looks up at the rock by (angle - tiltFrom) deg, at most tiltMax; distance, aim up the line; in the air: distance, and the look-up. margin: head, hands, hips and the next quickdraw are kept this far inside the picture
        cam: { side: 24, tiltFrom: 30, tiltMax: 58, dist: 2.7, distPortrait: 2.1, aim: 0.5, air: 4.0, airPortrait: 3.3, airTilt: 6, margin: [0.09, 0.14] },
        lines: [
          { id: 'drip-r1', u0: -1.5, bolts: 7, gi: 5, restEvery: 1, tufas: true, grade: '6c+ (5.11b)', oldAs: 'V3', name: 'Rain Gutter', nameTh: 'รางน้ำฝน' },
          { id: 'drip-r2', u0: 1.5, bolts: 7, gi: 7, restEvery: 2, grade: '7b (5.12b)', oldAs: 'V4', name: 'Bat Hour', nameTh: 'ชั่วโมงค้างคาว' },
        ] },
      // metres from a route's marker: marker ring within `mark`, the sign's paper label between markerRange and `sign`; Nok walks to belay at a lead marker within `nok`, at nokSpeed m/s, and if a climb starts while she is further than nokSnap she is brought that close
      near: { mark: 14, sign: 9, nok: 12, nokSpeed: 5.5, nokSnap: 3 } },
    // P1 projects (climb/project.js). A project: boulder grade >= V`vGrade`, lead grade >= `french` (6c+ = 65), or `tries` tries without a send. The high point counts as new when it beats the best by `newBest` m.
    // Sections: minSecs..maxSecs per route, each at least minLen holds; the crux = the 1/cruxShare of the route (cruxLen holds, clamped) that drains most in the force sim (world/gen/problem.js).
    // Lead section start: the hips hang hangDrop under the nearest clipped bolt below the hold (never under floor + lead.minRest, nor under a rest ledge's sill). days: day records kept. stampSec: the stamp stays.
    proj: { vGrade: 5, french: 65, tries: 3, minSecs: 2, maxSecs: 5, minLen: 2, cruxShare: 6, cruxLen: [3, 8], newBest: 0.05, hangDrop: 0.15, sill: 1.05, days: 40, stampSec: 4.5 },
    // G9 falls: let-go push away from the rock (m/s along the face normal), swing back under an overhang (m/s per unit sin(angle)); crash pad: max size, gap kept to the walk marker, base size
    fallPush: 0, fallSwing: 1.5, padMax: [3.0, 2.2], padGap: 0.3, padSize: [2.4, 1.7], padHang: 0.55, padMargin: 0.45,
  },
  // N1 / N2: the open island. show / hide = metres from a zone's rectangle at which it is built / let go (hide > show: no flicker at the edge); deep = deepest water the player walks into (m);
  // slope = steepest ground walked on (deg); boulderCam = the boulder climb camera's distance as a multiple of climb.camDist (the whole problem and its pad in the picture)
  open: { show: 26, hide: 27.9, deep: 1.0, slope: 65, boulderCam: 1.8, wallShow: 18, wallHide: 21, markShow: 28, markHide: 32 },   // P2: holds 22/26 -> 18/21 m (the woods' busiest spots were over 120k tris); B3: hide 29 -> 27.9 (Basecamp and the Woods are 54 m apart: at 29 both were drawn for a metre of the trail, 125k tris)
  // G-I3b2 (deep water solo at Azure; owner 2026-12-09 "DWS, where you can ride a boat out to watch, or climb yourself"). Nobody gets hurt: a fall is a splash, a swim to a rope ladder and a climb out.
  // swim = m/s on the surface (the body is chest-deep; 1.2 until 2026-12-14, owner: too slow), swimAcc = m/s^2 to get there, sink = s under water after the splash, sinkDepth = m, ladders: where the rope ladders hang off the ledge's seaward lip (x, z), outRange = how near
  // the ladder climbs you out. boat: the rowboat's mooring (the water off the ledge's south tip), the spectator spot it rows out to, rowing speed (m/s), the slow drift (amplitude m, period s) there.
  // cheer: s of the raised arm and emote; npc: s she waits between laps, her chance to come off mid-route, hold at the top before the dive.
  dws: { watchDist: 6.2, edgeX: 246.5, push: 0.7, grab: 2.8, cam: { dist: 4.4, distPortrait: 3.8, up: 2.4, side: 1.7, aim: -0.95, low: 1.3, fall: 8, fallPortrait: 7.4, fallSide: 4.4, fallUp: 2.2 }, lodFar: 90, swim: 2.4, swimAcc: 6, sink: 0.8, sinkDepth: 1.1, outRange: 2.0, swimBox: [214, -34, 330, 196], ladderX: 246.4, ladders: [38, 62, 86, 110, 134], boatRange: 7,
    boat: { moor: [254.5, 154], spot: [281, 88], face: Math.PI * 1.5, speed: 4, drift: [1.6, 17], deck: 0.38, len: 4.2, wid: 1.5, via: [[268, 156], [276, 128]] },
    cheer: { sec: 1.4, reply: 0.9 }, npc: { wait: 4, fall: 0.25, top: 1.2, start: 2 } },
};
// V1 old: what main drew before V1 (?v1=0): the colours and numbers V1 changed
if (!V1) {
  Object.assign(C.pal, { skyTop: '#3f86cf', skyHor: '#cfe2ea' });
  C.light = { sun: '#ffe0b6', sunI: 1.95, dir: [-30, 34, 18], sky: '#bad2f2', bounce: '#c0bab2', hemiI: 2.45, haze: '#c6dce8', hazeDensity: 0.0016 };
  C.grade = { sat: 1.2, tint: [1.04, 1.0, 0.95], lift: 0.05 };
}
