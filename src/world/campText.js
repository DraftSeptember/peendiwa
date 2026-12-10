// N6: the words of My Camp (EN and TH). They live in the camp's lazy chunk, not in data/strings.js, so the start chunk stays small (<= 320 KB gzip): loading the chunk adds them to the language tables.
import { S } from '../data/strings.js';

Object.assign(S.en, {
    campBuild: 'Build fire', campLight: 'Light fire', campWood: 'Add wood', campSit: 'Sit', campStand: 'Stand up', campRoast: 'Roast marshmallow', campHold: 'Hold to roast', campEat: 'Let go to eat', campDeco: 'Decorate', campDone: 'Done', campPlace: 'Place', campTurn: 'Turn', campTake: 'Pick up',
    campSign: 'My Camp', campRested: s => `You slept. It is ${s} now.`, campOut: 'The fire went out', campLit: 'The fire is lit', campWoodOn: 'More wood: the fire grows', campNoFire: 'Light the fire first',
    campItems: { lantern: 'Lantern', rug: 'Rug', flag: 'Flag', chair: 'Chair', pot: 'Plant pot', pad: 'Crash pads' }, campCount: (a, b) => `${a} of ${b} placed`,
    campWhy: { ok: 'Fits here', slope: 'Too steep', hit: 'Something is in the way', edge: 'Outside the camp', full: 'The camp is full' }, campPlaced: 'Placed', campTaken: 'Picked up', campNone: 'Nothing here to pick up',
    campRaw: 'Still cold and white', campGold: 'Golden! Warm and gooey', campBurnt: 'Burnt to a crisp', campCozy: 'Cozy', campCozyTip: 'Cozy: warm marshmallow, calm mind', campBar: 'raw · golden · burnt', campKeys: 'Arrows or WASD walk · Enter place · R turn · X pick up · 1-6 item · [ ] page · Esc done',
});
Object.assign(S.th, {
    campBuild: 'ก่อไฟ', campLight: 'จุดไฟ', campWood: 'ใส่ฟืน', campSit: 'นั่ง', campStand: 'ลุกขึ้น', campRoast: 'ปิ้งมาร์ชเมลโล่', campHold: 'กดค้างเพื่อปิ้ง', campEat: 'ปล่อยเพื่อกิน', campDeco: 'ตกแต่ง', campDone: 'เสร็จ', campPlace: 'วาง', campTurn: 'หมุน', campTake: 'หยิบคืน',
    campSign: 'แคมป์ของฉัน', campRested: s => `หลับไปแล้ว ตอนนี้${s}`, campOut: 'ไฟดับแล้ว', campLit: 'จุดไฟแล้ว', campWoodOn: 'ใส่ฟืนเพิ่ม ไฟโตขึ้น', campNoFire: 'จุดไฟก่อนนะ',
    campItems: { lantern: 'ตะเกียง', rug: 'พรม', flag: 'ธง', chair: 'เก้าอี้', pot: 'กระถางต้นไม้', pad: 'ที่รองกันกระแทก' }, campCount: (a, b) => `วางแล้ว ${a} จาก ${b}`,
    campWhy: { ok: 'วางตรงนี้ได้', slope: 'ชันเกินไป', hit: 'มีของขวางอยู่', edge: 'นอกพื้นที่แคมป์', full: 'แคมป์เต็มแล้ว' }, campPlaced: 'วางแล้ว', campTaken: 'หยิบคืนแล้ว', campNone: 'ตรงนี้ไม่มีอะไรให้หยิบ',
    campRaw: 'ยังขาวและเย็นอยู่', campGold: 'สีทอง! อุ่นและนุ่มละมุน', campBurnt: 'ไหม้เกรียมแล้ว', campCozy: 'อบอุ่นใจ', campCozyTip: 'อบอุ่นใจ: มาร์ชเมลโล่อุ่น ๆ ใจสงบ', campBar: 'ดิบ · สีทอง · ไหม้', campKeys: 'ลูกศรหรือ WASD เดิน · Enter วาง · R หมุน · X หยิบคืน · 1-6 เลือกของ · [ ] เปลี่ยนหน้า · Esc เสร็จ',
});
// N19: the twelve new things, their locks, the hammock
Object.assign(S.en.campItems, { bench: 'Log bench', table: 'Camp table', flowers: 'Flower crate', cairn: 'Rock cairn', awning: 'Tent awning', flagline: 'Flag line', chalk: 'Chalk stand', hangboard: 'Hangboard post', padstack: 'Pad stack', rack: 'Gear rack', lights: 'Lantern lights', hammock: 'Hammock' });
Object.assign(S.th.campItems, { bench: 'ม้านั่งท่อนซุง', table: 'โต๊ะแคมป์', flowers: 'ลังดอกไม้', cairn: 'กองหิน', awning: 'กันสาดเต็นท์', flagline: 'ธงราว', chalk: 'ที่วางถุงชอล์ก', hangboard: 'เสาฮังบอร์ด', padstack: 'กองเบาะ', rack: 'ราวอุปกรณ์', lights: 'ไฟประดับ', hammock: 'เปลญวน' });
Object.assign(S.en, {
    decoLocked: 'Locked', decoPage: (a, b) => `Page ${a} of ${b}`, decoBuy: n => `Unlock · ${n} coins`, decoBought: s => `Unlocked: ${s}`, decoLie: 'Rest in the hammock',
    decoHint: { sends: (n, h) => `Send ${n} problems to unlock (${h}/${n})`, summit: () => 'Reach the Monolith summit to unlock', event: () => "Finish a week's event on the board to unlock", coins: (n, h) => `${n} chalk coins to unlock (you have ${h})` },
});
Object.assign(S.th, {
    decoLocked: 'ยังล็อกอยู่', decoPage: (a, b) => `หน้า ${a} จาก ${b}`, decoBuy: n => `ปลดล็อก · ${n} เหรียญ`, decoBought: s => `ปลดล็อกแล้ว: ${s}`, decoLie: 'นอนเล่นในเปล',
    decoHint: { sends: (n, h) => `ปีนผ่าน ${n} โจทย์เพื่อปลดล็อก (${h}/${n})`, summit: () => 'ขึ้นถึงยอดผายักษ์เพื่อปลดล็อก', event: () => 'ทำกิจกรรมประจำสัปดาห์บนบอร์ดให้สำเร็จเพื่อปลดล็อก', coins: (n, h) => `ใช้ ${n} เหรียญชอล์กเพื่อปลดล็อก (มี ${h})` },
});
