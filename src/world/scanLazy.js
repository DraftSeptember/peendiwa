// N17: the surface scan and the crash pads, one lazy chunk (islandMain loads it when the game is idle): the words, the scan and pads, the buttons.
// Nothing here imports a module of the start chunk (that split them out of it, +1 KB gzip): islandMain hands them over in env.kit.
import { addWords } from './scanText.js';
import { createScan } from './scan.js';
import { createScanHud } from '../ui/scanHud.js';

export function initScan(env) {
  addWords(env.kit.S); const E = { ...env, t: env.kit.t }, scan = createScan(E), hud = createScanHud(scan, E);
  E.hud = hud; E.toast = hud.toast; scan.hud = hud;
  return { scan, hud, frame: dt => { scan.frame(dt); hud.update(dt); } };
}
