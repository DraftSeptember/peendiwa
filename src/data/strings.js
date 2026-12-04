// Every player-facing UI string, English and Thai. Problem names and grades stay as they are (config.js). The owner corrects the Thai wording.
const ty = (...a) => Object.fromEntries(['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'].map((k, i) => ['h_' + k, a[i]]));
export const S = {
  en: {
    ...ty('Jug', 'Tufa', 'Pocket', 'Pinch', 'Sloper', 'Crimp'),
    climb: 'Climb', again: 'Climb again', tries: n => (n === 1 ? '1 try' : `${n} tries`), noTries: 'Not tried yet', sentOn: d => `Sent ${d}`,
    book: 'Crag Journal', openBook: 'Open journal', tally: (n, m) => `${n} of ${m} sent`, music: 'Music', on: 'on', off: 'off', langBtn: 'ภาษาไทย', close: 'Close',
    mapT: 'Map', mapBack: 'Back to the map', mapHint: 'Tap a place', here: 'You are here', keyOn: 'Sent', keyOff: 'Not sent',
    questT: "Daeng's errand", quest: 'Send any problem, then tell Uncle Daeng.', questDone: 'Done. Uncle Daeng approves.',
    sentT: 'Sent!', keep: 'Keep exploring', stamp: 'SENT', oof: 'Oof! Soft landing.', back: 'Back', drop: 'Let go', pump: 'Pump', core: 'Core', chalk: 'Chalk up', feet: 'Feet', tech: { edge: 'Edge', smear: 'Smear', hook: 'Hook', hips: 'Hips in', flag: 'Flag' }, talkClose: 'Close',
    look: 'Look', ticks: (n, m) => `Chalk ticks ${n} of ${m}`, lookT: 'Drag to look round · tap to tick', lookM: 'Drag to look round · click to tick · wheel to move in', tickFull: 'All used. Tap a tick to wipe it',
    hT: ['Hold and drag: each thumb moves one hand', 'Let go on a hold to grip it', 'Rest both hands on big holds to recover'],
    hM: ['Hold left or right mouse button to move one hand', 'Release on a hold to grip it', 'Rest both hands on big holds to recover'],
  },
  th: {
    ...ty('จั๊ก', 'ทูฟา', 'พ็อกเก็ต', 'พินช์', 'สโลเปอร์', 'คริมป์'),
    climb: 'ปีน', again: 'ปีนอีกครั้ง', tries: n => `ลองแล้ว ${n} ครั้ง`, noTries: 'ยังไม่เคยลอง', sentOn: d => `ปีนผ่าน ${d}`,
    book: 'สมุดปีนผา', openBook: 'เปิดสมุด', tally: (n, m) => `ผ่านแล้ว ${n} จาก ${m}`, music: 'เพลง', on: 'เปิด', off: 'ปิด', langBtn: 'English', close: 'ปิด',
    mapT: 'แผนที่', mapBack: 'กลับไปแผนที่', mapHint: 'แตะที่สักแห่ง', here: 'คุณอยู่ที่นี่', keyOn: 'ผ่านแล้ว', keyOff: 'ยังไม่ผ่าน',
    questT: 'งานฝากของลุงแดง', quest: 'ปีนผ่านสักเส้น แล้วไปบอกลุงแดง', questDone: 'เสร็จแล้ว ลุงแดงชม',
    sentT: 'ผ่านแล้ว!', keep: 'เดินเล่นต่อ', stamp: 'ผ่าน', oof: 'อุ๊ย! เบาะนุ่มดีนะ', back: 'กลับ', drop: 'ปล่อยมือ', pump: 'แขนล้า', core: 'แกนกลาง', chalk: 'ตบชอล์ก', feet: 'วางเท้า', tech: { edge: 'เหยียบขอบ', smear: 'แปะยาง', hook: 'เกี่ยวส้น', hips: 'สะโพกชิด', flag: 'กางขาถ่วง' }, talkClose: 'ปิด',
    look: 'ส่องเส้น', ticks: (n, m) => `ขีดชอล์ก ${n} จาก ${m}`, lookT: 'ลากเพื่อมองรอบ ๆ · แตะเพื่อขีดชอล์ก', lookM: 'ลากเพื่อมองรอบ ๆ · คลิกเพื่อขีดชอล์ก · หมุนล้อเพื่อเข้าใกล้', tickFull: 'ครบแล้ว แตะขีดเดิมเพื่อลบ',
    hT: ['กดค้างแล้วลาก นิ้วโป้งละหนึ่งมือ', 'ปล่อยนิ้วตรงหินเพื่อจับ', 'จับหินใหญ่สองมือเพื่อพัก'],
    hM: ['คลิกซ้ายหรือขวาค้าง เพื่อขยับทีละมือ', 'ปล่อยเมาส์ตรงหินเพื่อจับ', 'จับหินใหญ่สองมือเพื่อพัก'],
  },
};
