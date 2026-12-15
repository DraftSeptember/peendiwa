// Every player-facing UI string, English and Thai. Problem names and grades stay as they are (config.js). The owner corrects the Thai wording.
const ty = (...a) => Object.fromEntries(['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'].map((k, i) => ['h_' + k, a[i]]));
export const S = {
  en: {
    ...ty('Jug', 'Tufa', 'Pocket', 'Pinch', 'Sloper', 'Crimp'),
    climb: 'Climb', again: 'Climb again', tries: n => (n === 1 ? '1 try' : `${n} tries`), noTries: 'Not tried yet',
    openBook: 'Open journal', openMap: 'Open the map', tally: (n, m) => `${n} of ${m} sent`, music: 'Music', on: 'on', off: 'off',
    keyOff: 'Not sent',
    questT: "Daeng's errand", quest: 'Send any problem, then tell Uncle Daeng.', questDone: 'Done. Uncle Daeng approves.',
    keep: 'Keep exploring', oof: 'Oof! Soft landing.', back: 'Back', drop: 'Let go', ledge: 'Stand and rest', pump: 'Pump', core: 'Core', chalk: 'Chalk up', match: 'Match', chalked: 'Chalked: more grip', matchRest: 'Match: rest', matchCost: 'Match: harder', dyno: { tap: 'Tap!', click: 'Click!', low: 'Core too tired to jump' }, shake: 'Shake out', shakeNo: 'Too small to shake on', shakeTip: 'Shake out on a good hold', shakeHowT: 'Let one hand hang, then tap the Shake pebble', shakeHowM: 'Let one hand hang, then press S or the Shake pebble', tiredTip: 'Nearly pumped out! Rest that arm', tiredHowM: 'Match your other hand on the same hold, click the tired hand to let go, then press S', tiredHowT: 'Match your other hand on the same hold, drag the tired hand off it, then tap Shake', tiredSmall: 'This hold is too small to rest on: get to a bigger one', tech: { edge: 'Edge', smear: 'Smear', hook: 'Hook', hips: 'Hips in', flag: 'Flag' }, talkClose: 'Close',
    sessions: (n, m) => `Training sessions ${n} of ${m}`,
    clip: 'Clip', take: 'Take', resting: 'Resting', lower: 'Lower', leadInfo: (h, a, b) => `${h} m up · clips ${a}/${b}`, style: { onsight: 'Onsight', flash: 'Flash', redpoint: 'Redpoint' }, feat: { tufa: 'Tufa ladder', slab: 'Slab', roof: 'Roof bulge', crack: 'Crack', ledge: 'Ledge rest' },
    proj: 'Project', hpAt: (m, d) => `High point ${m} m · ${d}`,
    startHere: 'Start here', startPick: 'Tap a ringed hold to start there', startOff: 'Cancel', section: 'Section try, no send',
    belayNok: 'Belay Nok', nokRest: 'Nok is resting', belayWith: n => `Belay ${n}`, belayFriend: 'Belay your friend', belayHint: 'S give rope · W take in · hold Space to brake · tap Shift to hop for a soft catch · Esc stop',
    rappelHint: 'Rappel: on your own. S faster · W stop', rappelFast: 'Faster (S)', rappelStop: 'Stop (W)', ropeLocked: 'Send a lead route in Canopy Crags first', ropeOpen: 'Rappel down to Azure Cliffs',
    look: 'Look', ticks: (n, m) => `Chalk ticks ${n} of ${m}`, lookT: 'Drag to look round · tap to tick', lookM: 'Drag to look round · click to tick · wheel to move in', tickFull: 'All used. Tap a tick to wipe it',
    rest: 'Rest', slot: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }, feel: { sticky: 'Sticky', ok: 'OK', greasy: 'Greasy' }, rockFeel: 'Rock feel', fcT: 'Rock forecast', fcNow: 'Now', fcTmr: 'Tomorrow', wind: { none: 'still air', onshore: 'wind from the sea', offshore: 'wind from the land' },
    nextAny: 'anything you like', nokNow: (w, f) => `${w} is ${f}.`, nokWhen: { today: { afternoon: 'This afternoon', evening: 'This evening' }, tomorrow: { morning: 'Tomorrow morning', afternoon: 'Tomorrow afternoon', evening: 'Tomorrow evening' } }, nokSlot: { morning: 'This morning', afternoon: 'This afternoon', evening: 'This evening' }, nokFeel: { sticky: 'sticky', ok: 'all right', greasy: 'greasy' }, nokGood: (w, why) => `${w}, ${why}, that's the one.`, nokWhy: { land: 'wind from the land', cool: 'cool air', dry: 'dry air' }, nokNone: w => `Nothing sticky in the next three. ${w} is the kindest.`,
    hT: ['Drag a hand, foot or hips. Elsewhere, each thumb moves a hand', 'Slide over the rock. Let go once your hand feels a hold', 'Rest both hands on big holds to recover'],
    hM: ['Left button moves your left hand, right button your right. Shift+drag a foot or the hips', 'Slide over the rock. Release once your hand feels a hold', 'Rest both hands on big holds to recover'],
    // N4: the journal on the island (ui/map.js, ui/journal.js)
    routesT: 'All routes', mono: 'The Monolith',
    zoneHas: 'Here', youHere: 'You are here',
    // G-I3b2: deep water solo at Azure, the rowboat, the cheer
    oofSea: 'Whoa!', dwsBoat: 'Take the boat', dwsWatch: 'Watch', dwsSwim: 'Swim to the wall', dwsBack: 'Row back', dwsCheer: 'Cheer', dwsStop: 'Done watching', dwsGo: 'Go, go!', dwsThanks: 'Thanks!', dwsJumpBtn: 'Let go',
    dwsSwimHint: 'Swim to a buoy to climb, or to a rope ladder to get out', dwsSplash: n => `Splash! ${n} m`, highSplash: n => `Highest splash: ${n} m`, dwsOut: 'Up the ladder, dripping', dwsOutHint: 'Watch Nok climb from here, or swim to the wall yourself', dwsJump: 'You topped out. Space (or Let go) to jump into the sea', dwsWatching: 'Nok is climbing. Drag to orbit',
    // G-I3b3: the Monolith (pitches, belay ledges, bringing Nok up, the summit, the rappel down and its photo, the group)
    bringHint: 'You belay from the top: hold W (or Take in) as Nok climbs. Drag to orbit',
    needNok: 'Bring Nok up first',
    photo: 'Photo (P)', snap: 'Snap (P)', photoBack: 'Back (Esc)', photoHint: 'Drag to look around, then Snap', photoSaved: 'Photo saved to the journal',
    // N10: hiking trails, cairns, places to see (Look) and wild camps
    hike: { shore: ['Shoreline Loop', 'Round the south shore: the beach, the gear hut, Basecamp and the pier, then back along the sand'], ridge: ['Crag Ridge Trail', 'From the woods up through the ferns to the Crags, over the rim and out along the ridge'], approach: ['Monolith Approach', 'From Basecamp through the woods and up the switchbacks to the foot of the Monolith'] },
    poi: { 'sea-arch': ['Sea Arch', 'A rock arch in the shallows. The waves go right through it.'], 'coast-rock': ['Coast Rock', 'From the beach the whole island lines up, and the Monolith stands over it.'], 'sunset-pier': ['Sunset Pier', 'The boats rock by the pier. The sun goes down over the water here.'], 'old-tree': ['Old Tree', 'The oldest tree in the woods. Its roots hold a boulder of their own.'], 'fern-falls': ['Fern Falls', 'A small fall over a mossy step, and a cold pool under it.'], 'crags-top': ['Crag Rim', 'The rim over the Crags. The woods roll away to the east.'], 'ridge-top': ['Ridge Lookout', 'The high end of the ridge. The whole south coast is below you.'], 'mono-foot': ['Monolith Foot', 'Right under the wall. Three pitches of granite, straight up.'], summit: ['The Top', 'The top of the Monolith. The island is small from here.'], 'boat-east': ['East Sea', 'The open sea behind the island. Nothing out there but the next wave.'] },
    campSpot: n => `Camp spot: ${n}`,
    // N16: the training corner and the massage hut at Basecamp
    trMassage: 'Massage', trWall: 'System wall',
    circuitGo: n => `${n}: the clock is running`,
    // N14 photo mode: the camera pebble and the journal's Photos page (the photo mode's own words load with it: photo/text.js)
    photoBtn: 'Photo mode',
    // N12: fist bump, cheer and the plaza
  },
  th: {
    ...ty('จั๊ก', 'ทูฟา', 'พ็อกเก็ต', 'พินช์', 'สโลเปอร์', 'คริมป์'),
    climb: 'ปีน', again: 'ปีนอีกครั้ง', tries: n => `ลองแล้ว ${n} ครั้ง`, noTries: 'ยังไม่เคยลอง',
    openBook: 'เปิดสมุด', openMap: 'เปิดแผนที่', tally: (n, m) => `ผ่านแล้ว ${n} จาก ${m}`, music: 'เพลง', on: 'เปิด', off: 'ปิด',
    keyOff: 'ยังไม่ผ่าน',
    questT: 'งานฝากของลุงแดง', quest: 'ปีนผ่านสักเส้น แล้วไปบอกลุงแดง', questDone: 'เสร็จแล้ว ลุงแดงชม',
    keep: 'เดินเล่นต่อ', oof: 'อุ๊ย! เบาะนุ่มดีนะ', back: 'กลับ', drop: 'ปล่อยมือ', ledge: 'ยืนพัก', pump: 'แขนล้า', core: 'แกนกลาง', chalk: 'ตบชอล์ก', match: 'จับคู่', chalked: 'ชอล์กติดมือ จับแน่นขึ้น', matchRest: 'จับคู่: พัก', matchCost: 'จับคู่: เหนื่อยกว่า', dyno: { tap: 'แตะ!', click: 'คลิก!', low: 'แกนกลางล้าเกินจะกระโดด' }, shake: 'สะบัดแขน', shakeNo: 'หินเล็กเกินไป สะบัดตรงนี้ไม่ได้', shakeTip: 'สะบัดแขนพักบนหินที่จับดี ๆ', shakeHowT: 'ปล่อยมือข้างหนึ่งให้ห้อย แล้วแตะปุ่มสะบัดแขน', shakeHowM: 'ปล่อยมือข้างหนึ่งให้ห้อย แล้วกด S หรือปุ่มสะบัดแขน', tiredTip: 'แขนจะหมดแรงแล้ว! พักแขนก่อน', tiredHowM: 'เอามืออีกข้างไปจับตัวเดียวกัน คลิกมือที่ล้าเพื่อปล่อย แล้วกด S สะบัดพัก', tiredHowT: 'เอามืออีกข้างไปจับตัวเดียวกัน ลากมือที่ล้าออกมา แล้วแตะปุ่มสะบัดแขน', tiredSmall: 'ตัวนี้เล็กเกินจะพัก ย้ายไปจับตัวที่ใหญ่กว่า', tech: { edge: 'เหยียบขอบ', smear: 'แปะยาง', hook: 'เกี่ยวส้น', hips: 'สะโพกชิด', flag: 'กางขาถ่วง' }, talkClose: 'ปิด',
    sessions: (n, m) => `ซ้อมแล้ว ${n} จาก ${m} รอบ`,
    clip: 'คลิป', take: 'ดึงเชือก', resting: 'กำลังพัก', lower: 'หย่อนลง', leadInfo: (h, a, b) => `สูง ${h} ม. · คลิป ${a}/${b}`, style: { onsight: 'ออนไซต์', flash: 'แฟลช', redpoint: 'เรดพอยต์' }, feat: { tufa: 'บันไดหินย้อย', slab: 'ผาเอน', roof: 'โหนกหินยื่น', crack: 'รอยแตก', ledge: 'ชะง่อนพัก' },
    proj: 'โปรเจกต์', hpAt: (m, d) => `สูงสุด ${m} ม. · ${d}`,
    startHere: 'เริ่มตรงนี้', startPick: 'แตะปุ่มจับที่มีวง เพื่อเริ่มจากตรงนั้น', startOff: 'ยกเลิก', section: 'ซ้อมเป็นช่วง ไม่นับว่าผ่าน',
    belayNok: 'บีเลย์ให้นก', nokRest: 'นกขอพัก', belayWith: n => `บีเลย์ให้ ${n}`, belayFriend: 'บีเลย์ให้เพื่อน', belayHint: 'ปุ่ม: S ปล่อยเชือก · W เก็บเชือก · ค้าง Space เบรก · แตะ Shift กระโดดรับนุ่ม · Esc หยุด',
    rappelHint: 'โรยตัว: ลงเองได้เลย · S เร็วขึ้น · W หยุด', rappelFast: 'เร็วขึ้น (S)', rappelStop: 'หยุด (W)', ropeLocked: 'ส่งลีดในหุบผาในป่าก่อน', ropeOpen: 'โรยตัวลงหน้าผาหลังเกาะ',
    look: 'ส่องเส้น', ticks: (n, m) => `ขีดชอล์ก ${n} จาก ${m}`, lookT: 'ลากเพื่อมองรอบ ๆ · แตะเพื่อขีดชอล์ก', lookM: 'ลากเพื่อมองรอบ ๆ · คลิกเพื่อขีดชอล์ก · หมุนล้อเพื่อเข้าใกล้', tickFull: 'ครบแล้ว แตะขีดเดิมเพื่อลบ',
    rest: 'พัก', slot: { morning: 'เช้า', afternoon: 'บ่าย', evening: 'เย็น' }, feel: { sticky: 'หนึบ', ok: 'พอได้', greasy: 'ลื่น' }, rockFeel: 'สัมผัสหิน', fcT: 'พยากรณ์หิน', fcNow: 'ตอนนี้', fcTmr: 'พรุ่งนี้', wind: { none: 'ลมนิ่ง', onshore: 'ลมจากทะเล', offshore: 'ลมจากฝั่ง' },
    nextAny: 'เส้นไหนก็ได้ที่ชอบ', nokNow: (w, f) => `${w}หิน${f}`, nokWhen: { today: { afternoon: 'บ่ายนี้', evening: 'เย็นนี้' }, tomorrow: { morning: 'พรุ่งนี้เช้า', afternoon: 'พรุ่งนี้บ่าย', evening: 'พรุ่งนี้เย็น' } }, nokSlot: { morning: 'เช้านี้', afternoon: 'บ่ายนี้', evening: 'เย็นนี้' }, nokFeel: { sticky: 'หนึบดี', ok: 'ใช้ได้', greasy: 'ลื่นมือ' }, nokGood: (w, why) => `${w} ${why} รอบนั้นแหละ`, nokWhy: { land: 'ลมมาจากฝั่ง', cool: 'อากาศเย็น', dry: 'อากาศแห้ง' }, nokNone: w => `สามรอบข้างหน้าไม่มีรอบไหนหนึบเลย ${w}ดีที่สุดแล้ว`,
    hT: ['ลากมือ เท้า หรือสะโพกได้ ถ้าแตะที่อื่น นิ้วโป้งแต่ละข้างจะขยับมือข้างนั้น', 'ลูบไปบนผา พอมือสัมผัสเจอปุ่มหินแล้วค่อยปล่อยนิ้ว', 'จับหินใหญ่สองมือเพื่อพัก'],
    hM: ['ปุ่มซ้ายคุมมือซ้าย ปุ่มขวาคุมมือขวา กด Shift ค้างแล้วลากเท้าหรือสะโพก', 'ลูบไปบนผา พอมือสัมผัสเจอปุ่มหินแล้วค่อยปล่อยเมาส์', 'จับหินใหญ่สองมือเพื่อพัก'],
    // N4: สมุดบนเกาะ
    routesT: 'เส้นทางทั้งหมด', mono: 'ผายักษ์',
    zoneHas: 'ที่นี่', youHere: 'คุณอยู่ที่นี่',
    // G-I3b2: deep water solo at Azure, the rowboat, the cheer
    oofSea: 'หวา!', dwsBoat: 'ลงเรือ', dwsWatch: 'ดู', dwsSwim: 'ว่ายไปที่ผา', dwsBack: 'พายกลับ', dwsCheer: 'เชียร์', dwsStop: 'พอแล้ว', dwsGo: 'สู้ ๆ!', dwsThanks: 'ขอบใจ!', dwsJumpBtn: 'ปล่อยตัว',
    dwsSwimHint: 'ว่ายไปที่ทุ่นเพื่อปีน หรือไปที่บันไดเชือกเพื่อขึ้นฝั่ง', dwsSplash: n => `ตูม! ${n} ม.`, highSplash: n => `ตกน้ำจากที่สูงสุด: ${n} ม.`, dwsOut: 'ขึ้นมาแล้ว เปียกหมดเลย', dwsOutHint: 'ดูนกปีนก็ได้ หรือว่ายไปปีนเอง', dwsJump: 'ถึงยอดแล้ว กด Space หรือปุ่ม ปล่อยตัว เพื่อโดดลงน้ำ', dwsWatching: 'นกกำลังปีน ลากเพื่อหมุนดู',
    // G-I3b3: ผายักษ์ Monolith
    bringHint: 'บีเลย์จากข้างบน: กด W ค้าง (หรือปุ่มเก็บเชือก) ขณะนกปีนขึ้นมา · ลากเพื่อหมุนกล้อง',
    needNok: 'ดึงนกขึ้นมาก่อน',
    photo: 'ถ่ายรูป (P)', snap: 'กดถ่าย (P)', photoBack: 'กลับ (Esc)', photoHint: 'ลากเพื่อมองรอบ ๆ แล้วกดถ่าย', photoSaved: 'เก็บรูปไว้ในสมุดแล้ว',
    // N10: เส้นเดินป่า กองหิน จุดชมวิว และแคมป์กลางทาง
    hike: { shore: ['เส้นรอบชายหาด', 'เดินรอบฝั่งใต้: ชายหาด กระท่อมอุปกรณ์ แคมป์หลัก และท่าเรือ แล้ววนกลับตามแนวทราย'], ridge: ['เส้นสันผา', 'จากป่าขึ้นผ่านดงเฟิร์นไปหุบผา ข้ามขอบผา แล้วเดินออกไปตามสันเขา'], approach: ['ทางสู่ตีนผายักษ์', 'จากแคมป์หลักผ่านป่า ขึ้นทางคดเคี้ยวไปจนถึงตีนผายักษ์'] },
    poi: { 'sea-arch': ['ซุ้มหินกลางทะเล', 'ซุ้มหินโค้งในน้ำตื้น คลื่นลอดผ่านได้ทั้งลูก'], 'coast-rock': ['หินริมหาด', 'จากชายหาดเห็นทั้งเกาะเรียงกัน มีผายักษ์ตั้งอยู่ข้างหลัง'], 'sunset-pier': ['ท่าเรือยามเย็น', 'เรือโยกอยู่ข้างท่า พระอาทิตย์ตกลงทะเลตรงนี้'], 'old-tree': ['ต้นไม้เฒ่า', 'ต้นไม้ที่แก่ที่สุดในป่า รากโอบหินไว้ทั้งก้อน'], 'fern-falls': ['น้ำตกเฟิร์น', 'น้ำตกเล็ก ๆ ไหลข้ามขั้นหินมีมอส ลงแอ่งน้ำเย็นข้างล่าง'], 'crags-top': ['ขอบหุบผา', 'ขอบบนของหุบผา ป่าทอดยาวไปทางตะวันออก'], 'ridge-top': ['จุดชมวิวสันเขา', 'ปลายสูงของสันเขา เห็นฝั่งใต้ทั้งแนวอยู่ข้างล่าง'], 'mono-foot': ['ตีนผายักษ์', 'ใต้ผาพอดี หินแกรนิตสามช่วงตั้งตรงขึ้นไป'], summit: ['ยอด', 'ยอดผายักษ์ จากตรงนี้เกาะดูเล็กนิดเดียว'], 'boat-east': ['ทะเลตะวันออก', 'ทะเลเปิดหลังเกาะ ไม่มีอะไรนอกจากคลื่นลูกถัดไป'] },
    campSpot: n => `จุดตั้งแคมป์: ${n}`,
    // N16: มุมซ้อมและกระท่อมนวดที่แคมป์หลัก
    trMassage: 'นวด', trWall: 'ผนังซ้อม',
    circuitGo: n => `${n}: เริ่มจับเวลา`,
    // N14 photo mode
    photoBtn: 'โหมดถ่ายรูป',
    // N12: ชนกำปั้น เชียร์ และลานกลางแคมป์
  },
};
