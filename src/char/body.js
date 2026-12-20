// HM2 (owner 2026-12-20: "the model is not what was rigged, it uses the old figure's rig"): the body the walk animator and the climb solvers build. NPCs keep OLD (the ellipsoid figure's
// numbers, as always). The player is HERO: the limbs, shoulders, hips and hip height of the owner's model (public/hero/mainchar.glb, its own 21 bones), at the model's size SCALE, so the
// model's bones are posed by rotation only and never stretched. Model numbers (the glb's rest pose, model units): upper arm .1521, forearm .1377 + half of the hand .0609, thigh .2104,
// shin .1967, ankle .07 over the sole, shoulder .145 out and .105 over the chest bone, hip .085 out and .025 under the hips bone, hips -> chest .23 -> neck .15 -> head .07.
// B is the body in use: climb/climber.js and char/hero.js set it (setBody) before they pose a figure; every solver reads B.
export const SCALE = 1.6;   // the model is 1.15 tall: x1.6 = 1.84 m, as the player has been since HM1
const S = SCALE, M = (armU, armF, legU, legL, ankle, shW, shUp, hipW, hipDown, hc, cn, nh) => {
  const leg = legU + legL, gap = Math.max(0, ankle - 0.07), arm = armU + armF;
  return { armU, armF, wU: armU, wF: armF, legU, legL, gap, shW, shUp, hipW, hipDown, hc, cn, nh, hipH: 0.07 + gap + 0.935 * leg + hipDown, ka: arm / 0.78, kl: leg / 0.92, hero: 1 };
};
export const OLD = { armU: 0.39, armF: 0.39, wU: 0.25, wF: 0.25, legU: 0.46, legL: 0.46, gap: 0, shW: 0.2, shUp: -0.07, hipW: 0.1, hipDown: 0, hc: 0.42, cn: 0.17, nh: 0.17, hipH: 0.93, ka: 1, kl: 1, hero: 0 };
export const HERO = M(0.1521 * S, 0.1986 * S, 0.2104 * S, 0.1967 * S, 0.07 * S, 0.145 * S, 0.105 * S, 0.085 * S, 0.025 * S, 0.23 * S, 0.15 * S, 0.07 * S);
export const B = { ...OLD };
export const setBody = d => { if (B.hero !== d.hero) Object.assign(B, d); };
