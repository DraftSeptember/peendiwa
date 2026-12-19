// B5 (node only, no browser): the camera over the first frames of getting out of a kayak. f4's "motion travel" saw it jump 0.44-0.54 m in one frame (3-4 times the frames before)
// when the walk to the dock began: world/paddle.js stepFrame() also eased cam.st.yaw / pitch (damp(3)) on top of the camera's own follow of the walking figure (render/cam.js),
// so the yaw started turning at once at a rate the camera never uses itself. This replays the real createCam and createStep with the figure's numbers as stepFrame() writes them
// (x, y, z, yaw, speed), once the old way (with that ease) and once the new (the camera's follow alone), and holds the new to f4's own rule (a step over 0.1 m and 3x the mean of the 10 before).
// Run: node scripts/b5Cam.mjs
import fs from 'node:fs';
import { createCam } from '../src/render/cam.js';
import { createStep } from '../src/climb/boardStep.js';
import { damp } from '../src/core/ease.js';
import { C } from '../src/config.js';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));

function replay(ease, from = { x: 0, z: 0, yaw: 0.4 }, to = { x: 4.5, z: 3.5, yaw: 2.2 }) {
  const cam = createCam(), step = createStep(), hero = { s: { x: from.x, y: -0.4, z: from.z, yaw: from.yaw, speed: 0 } }, dt = 1 / 60, to3 = { x: to.x, y: 0.3, z: to.z };
  cam.st.yaw = from.yaw; cam.st.pitch = 0.08; let t = 10; cam.update(1, hero, t);   // (the camera settled behind the paddler)
  const steps = []; let prev = cam.camera.position.clone();
  const frame = () => { t += dt; cam.update(dt, hero, t); steps.push(cam.camera.position.distanceTo(prev)); prev = cam.camera.position.clone(); };
  for (let i = 0; i < 90; i++) { hero.s.speed = 0; frame(); }   // idle on the water
  const first = steps.length; step.start({ x: hero.s.x, y: hero.s.y, z: hero.s.z }, to3, from.yaw);
  for (let i = 0; i < 400; i++) {
    const going = step.advance(dt, to3, t);
    hero.s.x = step.sim.x; hero.s.z = step.sim.z; hero.s.y = step.sim.y; hero.s.yaw = ease ? step.sim.yaw : step.sim.hd; hero.s.speed = step.sim.speed;
    if (ease) { cam.st.yaw += wrap(to.yaw - cam.st.yaw) * damp(3, dt); cam.st.pitch += (0 - cam.st.pitch) * damp(3, dt); }
    frame(); if (!going) break;
  }
  // f4's rule: a step over 0.1 m and over 3x the mean of the 10 frames before
  let worst = 0, n = 0;
  for (let i = first; i < steps.length; i++) { const m = steps.slice(Math.max(0, i - 10), i).reduce((a, b) => a + b, 0) / Math.min(10, i); if (steps[i] > 0.1 && steps[i] > 3 * m) { n++; worst = Math.max(worst, steps[i]); } }
  return { n, worst: +worst.toFixed(3), max: +Math.max(...steps.slice(first)).toFixed(3) };
}

const cases = [[{ x: 0, z: 0, yaw: 0.4 }, { x: 4.5, z: 3.5, yaw: 2.2 }], [{ x: 0, z: 0, yaw: Math.PI / 2 }, { x: -6, z: 0.5, yaw: -Math.PI / 2 }], [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: -5, yaw: Math.PI }]];
let oldWorst = 0;
for (const [a, b] of cases) {
  const o = replay(true, a, b), n = replay(false, a, b); oldWorst = Math.max(oldWorst, o.worst);
  ok(n.n === 0, `getting out ${JSON.stringify(a)} -> ${JSON.stringify(b)}: the camera's own follow, no jump (largest step ${n.max} m, ${n.n} jumps); with the extra yaw/pitch ease it was ${o.n} jump(s), ${o.worst} m`);
}
ok(oldWorst > 0.1, `the replay sees the old way's jump (${oldWorst} m, the check can fail)`);
const src = fs.readFileSync(new URL('../src/world/paddle.js', import.meta.url), 'utf8');
ok(!/cam\.st\.yaw\s*\+=\s*wrap\(st\.leave/.test(src), 'world/paddle.js no longer eases cam.st.yaw by hand while you get out');
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
