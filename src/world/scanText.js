// N17: the words of the surface scan and the crash pads (EN and TH). In the scan's lazy chunk, not in data/strings.js (JS at start <= 320 KB gzip). S (data/strings.js) comes from islandMain.
export const addWords = S => {
  Object.assign(S.en, {
    scanBtn: 'Scan the ground', scanKind: { flat: 'Flat: stand or place', steep: 'Steep: walk only', no: 'Too steep or water', hold: 'Hold or edge to grab' }, scanHow: 'Hold Q to scan', scanShort: { flat: 'Flat', steep: 'Steep', no: 'No', hold: 'Hold' },
    padsBtn: 'Crash pads', padsCount: (a, b) => `${a} of ${b} placed`, padPlace: 'Place pad', padTurn: 'Turn', padTake: 'Pick up', padDone: 'Done',
    padWhy: { ok: 'Flat: the pad fits', slope: 'Too steep for a pad', hit: 'Something is in the way', water: 'Water under it', far: 'Too far from the boulder', none: 'No pads left: pick one up', rock: 'On the rock: put it on the ground' },
    padPlaced: 'Pad down: softer landings here', padTaken: 'Pad picked up', padNone: 'No pad here to pick up', padKeys: 'Arrows or WASD walk · Enter place · R turn · X pick up · Esc done', padTap: 'Tap the ground to aim',
    oofHard: 'Oof! Hard landing.', oofPads: 'Soft landing on the pads.',
  });
  Object.assign(S.th, {
    scanBtn: 'สแกนพื้น', scanKind: { flat: 'ราบ: ยืนหรือวางของได้', steep: 'ชัน: เดินได้อย่างเดียว', no: 'ชันเกินไปหรือเป็นน้ำ', hold: 'ที่จับหรือขอบหิน' }, scanHow: 'กด Q ค้างเพื่อสแกน', scanShort: { flat: 'ราบ', steep: 'ชัน', no: 'ไม่ได้', hold: 'จับได้' },
    padsBtn: 'เบาะรองตก', padsCount: (a, b) => `วางแล้ว ${a} จาก ${b}`, padPlace: 'วางเบาะ', padTurn: 'หมุน', padTake: 'เก็บเบาะ', padDone: 'เสร็จ',
    padWhy: { ok: 'ราบดี วางเบาะได้', slope: 'ชันเกินกว่าจะวางเบาะ', hit: 'มีของขวางอยู่', water: 'ข้างใต้เป็นน้ำ', far: 'ไกลจากก้อนหินเกินไป', none: 'เบาะหมดแล้ว เก็บคืนมาก่อน', rock: 'อยู่บนหิน วางบนพื้นนะ' },
    padPlaced: 'วางเบาะแล้ว ตกตรงนี้นุ่มขึ้น', padTaken: 'เก็บเบาะแล้ว', padNone: 'ตรงนี้ไม่มีเบาะให้เก็บ', padKeys: 'ลูกศรหรือ WASD เดิน · Enter วาง · R หมุน · X เก็บ · Esc เสร็จ', padTap: 'แตะพื้นเพื่อเล็ง',
    oofHard: 'โอ๊ย! ตกแข็งไปหน่อย', oofPads: 'ตกลงเบาะนุ่ม ๆ',
  });
};
