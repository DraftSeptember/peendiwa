// HM2 (owner 2026-12-20: "the model is not what was rigged, it uses the old figure's rig"): the body the walk animator and the climb solvers build. NPCs keep OLD (the ellipsoid figure's
// numbers, as always). The player is HERO: the limbs, shoulders, hips and hip height of the owner's model (public/hero/mainchar.glb, its own 21 bones), at the model's size SCALE, so the
// model's bones are posed by rotation only and never stretched. Model numbers (the glb's rest pose, model units): upper arm .1521, forearm .1377 + half of the hand .0609, thigh .2104,
// shin .1967, ankle .07 over the sole, shoulder .145 out and .105 over the chest bone, hip .085 out and .025 under the hips bone, hips -> chest .23 -> neck .15 -> head .07.
// B is the body in use: climb/climber.js and char/hero.js set it (setBody) before they pose a figure; every solver reads B.
export const SCALE = 1.6;   // the model is 1.15 tall: x1.6 = 1.84 m, as the player has been since HM1
// (the numbers of the model x SCALE, to 4 places: arm .2434 + .3178 incl. half the hand, leg .3366 + .3147, ankle gap .042 = ankle .112 - the game's foot point .07, shoulder .232 out and .168 over the chest joint,
// hip .136 out and .04 under the hips joint, hips -> chest .368, neck .24, head .112; hipH = .07 + gap + .935 leg + hipDown; ka = arm / .78, kl = leg / .92)
export const OLD = { armU: 0.39, armF: 0.39, wU: 0.25, wF: 0.25, legU: 0.46, legL: 0.46, gap: 0, shW: 0.2, shUp: -0.07, hipW: 0.1, hipDown: 0, hc: 0.42, cn: 0.17, nh: 0.17, hipH: 0.93, ka: 1, kl: 1 };
export const HERO = { armU: 0.2434, armF: 0.3178, wU: 0.2434, wF: 0.3178, legU: 0.3366, legL: 0.3147, gap: 0.042, shW: 0.232, shUp: 0.168, hipW: 0.136, hipDown: 0.04, hc: 0.368, cn: 0.24, nh: 0.112, hipH: 0.761, ka: 0.7194, kl: 0.708 };
export const B = { ...OLD };
let cur = OLD;
export const setBody = d => { if (cur !== d) Object.assign(B, cur = d); };
