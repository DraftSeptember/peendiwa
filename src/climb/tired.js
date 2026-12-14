// F3 (owner 2026-12-14): the forearms near the fall point. The body and the gripping arm shiver, from pump.drop - tired.span (nothing) to pump.drop (all of it), and stay so above.
// Only the drawn joints move and only until the next frame: the hand stays on its hold, and reach, the ragdoll and the camera read the still pose. Draining (match, rest, shake
// out) stops it. Writes S.tired = {level, k, small}: level 0..1, k = the tired hand (the one on the harder hold: it opens first at pump.max), small = that hold cannot rest you.
import * as THREE from 'three';
import { C } from '../config.js';
import { JK } from './ik.js';

const P = C.climb.pump, T = C.climb.tired, BODY = ['hips', 'tail', 'chest', 'neck', 'head', 'lSh', 'rSh'], SIDES = ['L', 'R'], SMALL = { crimp: 1, sloper: 1 };
const isG = h => h.state === 'grip' || h.state === 'snap', mix = (a, x) => a[0] + (a[1] - a[0]) * x;

export function createTired(S, pose) {
  const moved = [], off = () => new THREE.Vector3(), body = off(), armL = off(), armR = off();
  const add = (j, v) => { pose[j].add(v); moved.push(j, v); };
  return {
    // before anything reads or solves the pose this frame
    undo() { for (let i = 0; i < moved.length; i += 2) pose[moved[i]].sub(moved[i + 1]); moved.length = 0; },
    // after the pose, the hands and the gauges of a climbing frame
    apply() {
      const gr = SIDES.filter(k => isG(S.hands[k])), rate = k => P.rate[S.hands[k].hold.type];
      const k = gr.length < 2 ? gr[0] ?? null : rate('L') === rate('R') ? (S.lastGrip === 'L' ? 'R' : 'L') : rate('L') > rate('R') ? 'L' : 'R';
      const level = k && !S.nok && !S.drain ? Math.min(1, Math.max(0, (S.pump - (P.drop - T.span)) / T.span)) : 0;
      S.tired = { level, k, small: !!k && !!SMALL[S.hands[k].hold.type] };
      if (!level) return;
      const ph = S.clock * T.hz * 2 * Math.PI, w = S.wall.right, a = mix(T.body, level);
      body.copy(w).multiplyScalar(a * Math.sin(ph)); body.y = a * 0.5 * Math.sin(ph * 1.7);
      for (const j of BODY) add(j, body);
      for (const h of gr) {   // the elbow of each arm that holds on, the tired one the most
        const e = mix(T.arm, level) * (h === k ? 1 : T.other), v = h === 'L' ? armL : armR, q = ph * 1.31 + (h === 'L' ? 0 : 2);
        v.copy(w).multiplyScalar(e * Math.sin(q)); v.y = e * 0.7 * Math.cos(q * 1.23); add(JK[h] + 'El', v);
      }
    },
  };
}
