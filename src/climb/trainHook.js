// N16: what the climb reads from training at Basecamp (world/training.js, a lazy chunk, fills these in; until it is loaded they read the save directly, so a gain made on an
// earlier day counts from the first climb). core: max stamina added (hangboard), dyno: dyno reach added in m (campus board), pump(): the pump-cost factor of the climb that is
// starting, and uses up the buff (massage "Loose" 0.9, stretching mat 0.95). Nok never gets any of it (climb/climber.js).
import { getTrain, setTrain } from '../core/save.js';

export const TRAIN = { core: 2, coreDays: 5, dyno: 0.015, dynoDays: 5, buff: { loose: 0.9, stretch: 0.95 } };
let got = null;   // the save's train, read once (modifiers() runs on every grip); reset() after a write
const tr = () => (got ||= getTrain());
export const trainHook = {
  reset() { got = null; },
  buff: () => tr().buff,   // the buff waiting for the next climb (the chip)
  core: () => TRAIN.core * Math.min(TRAIN.coreDays, tr().hang.days),
  dyno: () => TRAIN.dyno * Math.min(TRAIN.dynoDays, tr().campus.days),
  pump() { const b = tr().buff; if (!b) return 1; setTrain(r => { r.buff = null; }); got = null; trainHook.used(b); return TRAIN.buff[b] ?? 1; },
  used: () => {},   // world/training.js: the buff chip shows "in use" for this climb
  page: () => '',   // the journal's Climber page: the training section (world/training.js)
};
