// N6: the lazy part of My Camp, one chunk: the camp's mesh, the fire, the placer and the buttons (world/myCamp.js imports this when the game is idle).
import './campText.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)
export { buildCamp } from './campBuild.js';
export { createCampfire } from './campfire.js';
export { createPlacer } from './placer.js';
export { createCampHud } from '../ui/campHud.js';
