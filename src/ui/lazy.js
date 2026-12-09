// The island's lazy chunk (JS at start <= 320 KB gzip): the journal (N4) and the gear, inventory and shop (N9) in one, so the modules they share are not split out of the start chunk.
export { createJournal } from './journal.js';
export { init as initN9 } from './n9.js';
