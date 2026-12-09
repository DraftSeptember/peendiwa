// Every player-facing string of the NPCs, English and Thai. NPCS[id].name / .lines[state] resolve in the current language on every read, so a switch needs no reload.
// Tokens: {next} = the problem Nok suggests next ("Name (grade)").
// States: none = no ticks yet, some = 1-2 ticks, all = all three.
import { lang } from './lang.js';

const L = {
  nok: {
    // B1: what Nok says while you belay her
    client: {
      en: { ready: 'Tied in. Climbing!', clip: 'Clipping!', slack: 'Slack!', sigh: '*sigh* ...I will pull it myself.', fall: 'Falling!', nice: 'Nice catch. So soft!', hard: 'Ouch. Softer next time.', scared: 'That was close to the ground!', take: 'Take!', again: 'Okay, climbing again.', lower: 'Lower me!', easy: 'Easy!', down: 'Down. Thanks for holding me.', thanks: 'That was a clean belay. Thank you!', watch: 'Watch me!', perfect: 'Perfect!', rateGreat: 'Great belay! I trust you with my life.', rateOk: 'Okay belay. We can do better.', rateScary: 'That scared me. I am done for today.' },
      th: { ready: 'ผูกเชือกแล้ว ปีนนะ!', clip: 'จะคลิปแล้ว!', slack: 'ขอเชือกหน่อย!', sigh: 'เฮ้อ... ดึงเองก็ได้', fall: 'ตกแล้ว!', nice: 'รับดีมาก นุ่มเลย!', hard: 'อูย... คราวหน้ารับนุ่ม ๆ หน่อยนะ', scared: 'เกือบถึงพื้นแล้ว ใจหายหมด!', take: 'ดึงตึง!', again: 'โอเค ปีนต่อนะ', lower: 'หย่อนลงเลย!', easy: 'ช้า ๆ หน่อย!', down: 'ถึงพื้นแล้ว ขอบคุณที่ดูเชือกให้นะ', thanks: 'บีเลย์ดีมากเลย ขอบคุณนะ!', watch: 'ดูหน่อยนะ!', perfect: 'เป๊ะเลย!', rateGreat: 'บีเลย์เยี่ยมเลย! ไว้ใจได้เลย', rateOk: 'ก็โอเคนะ คราวหน้าทำได้ดีกว่านี้', rateScary: 'ตกใจหมดเลย วันนี้พอแล้วนะ' },
    },
    // L1: what Nok says from the foot of the wall while belaying
    belay: {
      en: { steer: 'Hang still, I will swing you in!', lowerRoof: 'Lowering. Just hang there.', ready: 'On belay! Climb when you like.', fall: 'Got you! Nice catch, if I say so.', take: 'Taking in. Sit and shake those arms.', top: 'You clipped the anchor! Lowering you.', lower: 'Lowering. Feet on the wall!', ledge: 'Nice ledge! Hands off, shake it out.', view: 'Top! Take a look at that sea.' },
      th: { steer: 'ห้อยไว้นิ่ง ๆ เดี๋ยวนกดึงเข้ามาให้!', lowerRoof: 'กำลังหย่อนลง ห้อยสบาย ๆ ได้เลย', ready: 'ดูเชือกให้อยู่ ปีนได้เลย!', fall: 'รับได้แล้ว! รับนุ่มด้วยนะ', take: 'ดึงเชือกให้แล้ว นั่งพักสะบัดแขนได้', top: 'คลิปแองเคอร์แล้ว! เดี๋ยวหย่อนลงนะ', lower: 'กำลังหย่อนลง ยันเท้าไว้นะ', ledge: 'ชะง่อนดีจัง! ปล่อยมือ สะบัดแขนได้เลย', view: 'ถึงยอดแล้ว! ดูทะเลก่อนสิ' },
    },
    en: {
      none: [
        'Ah-choo! Sorry. Chalk. It is in my tea now.',
        'Sawasdee ka! I am Nok. I live here. Mostly in chalk.',
        'Start with Morning Papaya, the friendly slab. Stand tall, trust your feet.',
        'Then Tufa Noodle. Squeeze the noodles, do not strangle them. Sabai sabai!',
        'Your journal is the book button. Go go! สู้ๆ นะ!',
      ],
      some: [
        'You sent one! Your hands look so happy.',
        'Next up: {next}. Hips close to the wall, then reach.',
        'Rest on the big jug. Even papayas rest. Mai pen rai.',
        'Uncle Daeng has opinions about the hard one. He is by the sea, being busy.',
      ],
      all: [
        'ALL THREE?! Okay, I am telling the whole beach.',
        'I would high-five you, but then you get chalk. Too late, hehe.',
        'Long Tail is a monster and you petted it. Aroi mak!',
        'Coconut ice cream is on me. เก่งมาก!',
      ],
    },
    th: {
      none: [
        'ฮัดเช้ย! ขอโทษนะ ชอล์กเข้าไปในชาฉันแล้ว',
        'สวัสดีค่ะ! ฉันนก อยู่ที่นี่ ตัวเปื้อนชอล์กตลอดเลย',
        'เริ่มที่ Morning Papaya ก่อนนะ แผ่นหินใจดี ยืนตรงๆ แล้วเชื่อเท้าตัวเอง',
        'แล้วค่อยไป Tufa Noodle บีบเส้นเบาๆ อย่าบีบคอมัน สบายๆ',
        'สมุดอยู่ที่ปุ่มรูปสมุดนะ ไปเลย! สู้ๆ นะ!',
      ],
      some: [
        'ผ่านแล้วหนึ่งเส้น! มือเธอดูมีความสุขจัง',
        'ต่อไปลอง {next} เอาสะโพกชิดผนัง แล้วค่อยเอื้อม',
        'พักที่หินก้อนใหญ่ได้นะ มะละกอยังต้องพักเลย ไม่เป็นไรจ้า',
        'ลุงแดงมีเรื่องเล่าเรื่องเส้นยากเยอะเลย อยู่ริมทะเล กำลังยุ่งอยู่',
      ],
      all: [
        'ครบทั้งสามเส้น! ฉันจะไปบอกคนทั้งหาดเลย',
        'อยากตบมือให้ แต่เดี๋ยวเธอเปื้อนชอล์ก สายไปแล้ว คิกๆ',
        'Long Tail ดุเหมือนสัตว์ร้าย แต่เธอเอาอยู่! เก่งมาก!',
        'ไอศกรีมมะพร้าวฉันเลี้ยงเอง เก่งมากเลย!',
      ],
    },
  },
  daeng: {
    en: {
      none: [
        'Oh! A visitor. Do not mind me. I am working very hard. At resting.',
        'Uncle Daeng. My knees retired in 1998. The rest of me is still negotiating.',
        'A little quest: send any problem, just one. Then come back and tell me.',
        'The hard one is Long Tail, behind the camp. Roof! Feet up, be a gecko.',
        'I will be here. The hammock is not going anywhere. Neither am I. Hehe.',
      ],
      some: [
        'You came back! No need to tell me. I can see chalk on your smile.',
        'Quest done. You may sit in my shade. Sabai sabai.',
        'Now Long Tail. It looks like a monster, but it is a lazy monster.',
        'On the roof, breathe out before the crimps. Gravity hates smiling.',
      ],
      all: [
        'Three ticks! My knees are crying with joy.',
        'I will tell everyone I taught you. I did not. But I will.',
        'If you fall, mai pen rai. The pad is soft, the sea is warm.',
        'Now sit. Coconut? Ask Nok. She is hiding them. ฮ่าๆ',
      ],
    },
    th: {
      none: [
        'โอ้ แขกมาเยือน ไม่ต้องสนใจลุงนะ ลุงกำลังทำงานหนักอยู่ งานพักผ่อนน่ะ',
        'ลุงแดงเอง เข่าลุงเกษียณตั้งแต่ปี 2541 ส่วนตัวลุงยังต่อรองอยู่',
        'ฝากงานเล็กๆ ปีนผ่านสักเส้น แล้วกลับมาบอกลุงนะ',
        'เส้นยากคือ Long Tail หลังแคมป์ เป็นหลังคา! ยกเท้าขึ้น ทำตัวเป็นจิ้งจก',
        'ลุงอยู่ตรงนี้แหละ เปลไม่หนีไปไหน ลุงก็เหมือนกัน ฮ่าๆ',
      ],
      some: [
        'กลับมาแล้ว! ไม่ต้องบอก ลุงเห็นชอล์กติดรอยยิ้มอยู่นั่น',
        'ภารกิจสำเร็จ มานั่งใต้ร่มลุงได้เลย สบายๆ',
        'ทีนี้ Long Tail หน้าตาเหมือนสัตว์ร้าย แต่เป็นสัตว์ร้ายขี้เกียจนะ',
        'ตรงหลังคา หายใจออกก่อนจับคริมป์ แรงโน้มถ่วงไม่ชอบคนยิ้ม',
      ],
      all: [
        'ครบสามเส้น! เข่าลุงร้องไห้ด้วยความดีใจ',
        'ลุงจะบอกทุกคนว่าลุงสอนเอง จริงๆ ไม่ได้สอนหรอก แต่จะบอก',
        'ถ้าตกก็ไม่เป็นไร เบาะนุ่ม ทะเลก็อุ่น',
        'นั่งก่อนสิ อยากกินมะพร้าว? ไปถามนก เธอซ่อนไว้ ฮ่าๆ',
      ],
    },
  },
};
const ST = ['none', 'some', 'all'];
const lines = id => { const o = {}; for (const s of ST) Object.defineProperty(o, s, { get: () => L[id][lang][s], enumerable: true }); return o; };
const mk = id => ({ get name() { return L[id].name[lang]; }, idle: '...', lines: lines(id) });
L.nok.name = { en: 'Nok', th: 'นก' }; L.daeng.name = { en: 'Uncle Daeng', th: 'ลุงแดง' };
export const NPCS = { nok: mk('nok'), daeng: mk('daeng') };

// Where `text` sits in the NPC's current lines: { i: page index, n: page count } for the page dots. {next} lines match on their fixed parts.
export const talking = {};   // W1: the pages of the talk in hand, when they are not just the table's lines (npcs.js)
export function pageInfo(id, text) {
  const k = talking[id]?.indexOf(text) ?? -1; if (k >= 0) return { i: k, n: talking[id].length };
  for (const s of ST) {
    const a = L[id][lang][s], i = a.findIndex(l => { const [p, q] = l.split('{next}'); return q === undefined ? l === text : text.startsWith(p) && text.endsWith(q); });
    if (i >= 0) return { i, n: a.length };
  }
  return { i: 0, n: 1 };
}

// G-I3b1: the lines of the belay keys with nobody saying them (Nok is not on the island until G-I3c): no speaker, plain words. `ready` is the plain "On belay".
const NEUTRAL = {
  en: { steer: 'Hang still, swinging you in', lowerRoof: 'Lowering', ready: 'On belay', fall: 'Caught', take: 'Taking in', top: 'Anchor clipped. Lowering', lower: 'Lowering', ledge: 'Ledge. Shake it out', view: 'Top! Look at that sea' },
  th: { steer: 'ห้อยไว้นิ่ง ๆ กำลังดึงเข้ามา', lowerRoof: 'กำลังหย่อนลง', ready: 'พร้อมแล้ว', fall: 'รับแล้ว', take: 'ดึงเชือกให้แล้ว', top: 'คลิปแองเคอร์แล้ว กำลังหย่อนลง', lower: 'กำลังหย่อนลง', ledge: 'ชะง่อนพัก สะบัดแขนได้', view: 'ถึงยอดแล้ว! ดูทะเลสิ' },
};
export let nokHere = true;   // false on the island: belayLine() speaks without a name (stamina.js shows "Nok: ..." only while someone is there)
export const setNokHere = v => { nokHere = v; };
export const belayLine = k => (nokHere ? L.nok.belay[lang]?.[k] ?? L.nok.belay.en[k] ?? '' : NEUTRAL[lang]?.[k] ?? NEUTRAL.en[k] ?? '');
export const clientLine = k => L.nok.client[lang]?.[k] ?? L.nok.client.en[k] ?? '';
