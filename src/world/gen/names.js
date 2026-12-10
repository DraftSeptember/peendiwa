// Problem names: adjective + food/animal, paired EN/TH by index. Thai order is noun then adjective.
export const ADJ = [['Morning', 'ยามเช้า'], ['Sleepy', 'ง่วง'], ['Salty', 'เค็ม'], ['Crunchy', 'กรอบ'], ['Sunny', 'แดดจ้า'], ['Wobbly', 'โยกเยก'], ['Sticky', 'เหนียว'], ['Lazy', 'ขี้เกียจ'],
  ['Sweet', 'หวาน'], ['Dizzy', 'มึนงง'], ['Little', 'ตัวน้อย'], ['Golden', 'สีทอง'], ['Spicy', 'เผ็ด'], ['Drowsy', 'สะลึมสะลือ'], ['Breezy', 'ลมโชย'], ['Chatty', 'ช่างคุย']];
export const NOUN = [['Mango', 'มะม่วง'], ['Gecko', 'ตุ๊กแก'], ['Coconut', 'มะพร้าว'], ['Crab', 'ปู'], ['Banana', 'กล้วย'], ['Buffalo', 'ควาย'], ['Sticky Rice', 'ข้าวเหนียว'], ['Shrimp', 'กุ้ง'],
  ['Lychee', 'ลิ้นจี่'], ['Otter', 'นาก'], ['Pomelo', 'ส้มโอ'], ['Hermit Crab', 'ปูเสฉวน'], ['Pineapple', 'สับปะรด'], ['Heron', 'นกกระยาง'], ['Noodle', 'ก๋วยเตี๋ยว'], ['Squid', 'หมึก'],
  ['Durian', 'ทุเรียน'], ['Cricket', 'จิ้งหรีด'], ['Papaya', 'มะละกอ'], ['Turtle', 'เต่า']];
export const SECTORS = { hub: ['Camp Bay', 'อ่าวแคมป์'], garden: ['Tufa Garden', 'สวนหินย้อย'], shell: ['Shell Beach', 'หาดเปลือกหอย'], drip: ['Drip Cave', 'ถ้ำหยดน้ำ'] };
// C6: the lead routes, each written by hand: name, its line in the journal, the name of its crux (all [EN, TH]) and its one feature (strings.js `feat`).
// feat also shapes the holds on the ring and back lines (world/gen/leadRoute.js); the cave lines' holds are L6's own.
export const ROUTES = {
  k14: { feat: 'roof', name: ['Full Belly', 'พุงกาง'], line: ['The rock swells out above the second bolt and stays out for a while.', 'หินป่องออกมาตั้งแต่หมุดที่สอง แล้วป่องอยู่อีกนาน'], crux: ['The Belly Button', 'สะดือพุง'] },
  k23: { feat: 'slab', name: ['Slow Steps', 'ค่อย ๆ ย่อง'], line: ['An easy belly, then a slab that asks for quiet feet.', 'ช่วงล่างป่องนิด ๆ ปีนสบาย ช่วงบนเป็นผาเอน ต้องวางเท้าเบา ๆ'], crux: ['The Tiptoe', 'ท่าเขย่ง'] },
  k32: { feat: 'crack', name: ['Split Bamboo', 'ไม้ไผ่ผ่าซีก'], line: ['One thin seam runs up the middle. Pinch it and keep going.', 'มีรอยแตกเส้นเดียวกลางหน้าผา บีบให้แน่นแล้วไปต่อ'], crux: ['The Squeeze', 'ช่วงบีบ'] },
  k41: { feat: 'tufa', name: ['Candle Wax', 'น้ำตาเทียน'], line: ['Drips of old limestone make a ladder over the bulge.', 'หินย้อยหยดเรียงกันเป็นบันไดข้ามโหนก'], crux: ['The Last Drip', 'หยดสุดท้าย'] },
  k59: { feat: 'tufa', name: ['Elephant Trunk', 'งวงช้าง'], line: ['A gentle start, then long tufas on rock that leans over you to the top.', 'ช่วงแรกใจดี แล้วหินย้อยยาวพาขึ้นผาที่เอนคร่อมหัวจนถึงยอด'], crux: ['Tip of the Trunk', 'ปลายงวง'] },
  k77a: { feat: 'crack', name: ['Gecko Nap', 'ตุ๊กแกงีบ'], line: ['A smooth, almost upright face with one thin seam where geckos like to nap.', 'ผาเรียบเกือบตั้งฉาก มีรอยแตกบาง ๆ เส้นเดียวที่ตุ๊กแกชอบมางีบ'], crux: ['The Smooth Patch', 'หย่อมหินลื่น'] },
  k104: { feat: 'ledge', name: ['Hammock Break', 'พักเปลญวน'], line: ['A friendly line with a ledge half way up to catch your breath.', 'เส้นทางใจดี มีชะง่อนให้ยืนพักหายใจกลางทาง'], crux: ['Out of the Hammock', 'ลุกจากเปล'] },
  k122: { feat: 'roof', name: ['Big Handfuls', 'เต็มไม้เต็มมือ'], line: ['Steep, but every hold is a good handful. A first lead outside the camp.', 'ชันแต่มือจับใหญ่เต็มมือ เหมาะเป็นเส้นนำปีนแรกนอกแคมป์'], crux: ['The Long Reach', 'ช่วงเอื้อมไกล'] },
  k158: { feat: 'roof', name: ['Buffalo Hump', 'โหนกควาย'], line: ['Steep from the third metre to the chains. Rest wherever you can.', 'ชันตั้งแต่เมตรที่สามยันห่วงบนยอด เจอที่พักตรงไหนก็พักตรงนั้น'], crux: ['Over the Hump', 'ข้ามโหนก'] },
  k176: { feat: 'roof', name: ['Monsoon Chin', 'คางมรสุม'], line: ['Short, steep and blunt, like a chin stuck out into the rain.', 'สั้น ชัน และดื้อ เหมือนคางที่ยื่นออกไปรับฝน'], crux: ['The Jawline', 'สันกราม'] },
  back1: { feat: 'ledge', name: ['Long Lunch', 'มื้อเที่ยงยาว'], line: ['A very long wall. Eat on the ledge before the hard part.', 'ผายาวมาก แวะกินข้าวบนชะง่อนก่อนเจอช่วงยาก'], crux: ['After Lunch', 'หลังมื้อเที่ยง'] },
  back2: { feat: 'crack', name: ['Sea Window', 'หน้าต่างส่องทะเล'], line: ['A long seam climbs the mountain until the whole bay opens behind you.', 'รอยแตกยาวพาขึ้นเขาจนเห็นอ่าวทั้งอ่าวอยู่ข้างหลัง'], crux: ['The Window Frame', 'กรอบหน้าต่าง'] },
  // G-I3b1: Canopy Crags (island.json cliffs / routes)
  c1: { feat: 'tufa', name: ['Fig Root Ladder', 'บันไดรากไทร'], line: ['Fig roots hang down the lower wall like rungs. Climb them, then trust the rock.', 'รากไทรห้อยลงมาตามผนังล่างเหมือนขั้นบันได ปีนรากขึ้นไปแล้วค่อยไว้ใจหิน'], crux: ['The Last Root', 'รากสุดท้าย'] },
  c2: { feat: 'slab', name: ['Hornbill Slab', 'แผ่นนกเงือก'], line: ['A slab that leans back. Hands barely matter here: stand on your feet.', 'แผ่นผาเอนหลัง มือแทบไม่ต้องออกแรง ยืนด้วยเท้าอย่างเดียว'], crux: ['The Hornbill Step', 'ก้าวนกเงือก'] },
  c3: { feat: 'tufa', name: ['Tufa Rain', 'ฝนหินย้อย'], line: ['A ladder of tufas under a mid-way ledge. Rest there before the rain starts.', 'บันไดหินย้อยใต้หิ้งพักกลางทาง พักตรงนั้นก่อนฝนจะเทลงมา'], crux: ['Drip Line', 'แนวหยด'] },
  c4: { feat: 'crack', name: ['Long Shade', 'เงายาว'], line: ['One long groove in the shade. Pump it up slowly and do not stop for the view.', 'ร่องยาวเส้นเดียวในร่มเงา ปั๊มขึ้นไปช้า ๆ อย่าเพิ่งหยุดดูวิว'], crux: ['The Dark Seam', 'ตะเข็บมืด'] },
  c5: { feat: 'roof', name: ['Canopy Roof', 'หลังคาเรือนยอด'], line: ['Leans out over the trees for the last stretch. The top is a roof of leaves.', 'ช่วงบนชะโงกออกเหนือยอดไม้ ปลายทางคือหลังคาใบไม้'], crux: ['Under the Leaves', 'ใต้ใบไม้'] },
  // G-I3b2: Azure Cliffs, deep water solo (island.json cliffs / routes, kind 'dws': no bolts, no rope; a fall is a swim)
  d1: { feat: 'slab', name: ['Splash Morning', 'เช้าน้ำกระเซ็น'], line: ['The gentle one to start with. Big holds, and a splash at worst.', 'เส้นใจดีไว้เริ่มต้น มือจับใหญ่ ตกก็แค่น้ำกระเซ็น'], crux: ['The Wet Wall', 'ผนังเปียก'] },
  d2: { feat: 'ledge', name: ['Gull Ledge', 'หิ้งนางนวล'], line: ['Climb up to the gulls\' ledge. They will not share it.', 'ปีนขึ้นไปหิ้งของนางนวล แต่พวกมันไม่แบ่งที่ให้'], crux: ['The Gull Step', 'ก้าวนางนวล'] },
  d3: { feat: 'tufa', name: ['Blue Step', 'ขั้นสีคราม'], line: ['Tufas make steps up the blue wall. Keep your feet on them.', 'หินย้อยเรียงเป็นขั้นบันไดบนผาสีคราม เกี่ยวเท้าไว้ให้ดี'], crux: ['The Top Step', 'ขั้นบนสุด'] },
  d4: { feat: 'crack', name: ['Salt Fingers', 'นิ้วเกลือ'], line: ['Small, salty holds. The lower wall is a little slick.', 'มือจับเล็กและเค็ม ผนังล่างลื่นนิด ๆ'], crux: ['The Salt Seam', 'ตะเข็บเกลือ'] },
  d5: { feat: 'roof', name: ['Lantern Arch', 'ซุ้มตะเกียง'], line: ['Follow the arch out over the water. The lamp hangs at the top.', 'ไต่ตามซุ้มโค้งออกไปเหนือน้ำ ตะเกียงแขวนอยู่บนยอด'], crux: ['Under the Lamp', 'ใต้ตะเกียง'] },
  d6: { feat: 'slab', name: ['Low Tide Song', 'เพลงน้ำลง'], line: ['A long way across, then up. Sing while the tide is out.', 'เดินยาวไปทางข้างก่อนแล้วจึงขึ้น ร้องเพลงไปตอนน้ำลง'], crux: ['The Last Verse', 'ท่อนสุดท้าย'] },
  d7: { feat: 'roof', name: ['Big Blue', 'น้ำเงินใหญ่'], line: ['The tall one. It leans out at the top, and the fall is a long one.', 'เส้นสูงที่สุด ช่วงบนชะโงกออก ตกทีก็ตกไกล'], crux: ['The Blue Roof', 'หลังคาสีคราม'] },
  'drip-r1': { feat: 'tufa', name: ['Rain Gutter', 'รางน้ำฝน'], line: ['Tufas lead out of the cave the way the rain comes in.', 'หินย้อยพาออกจากถ้ำ สวนทางกับน้ำฝนที่ไหลเข้ามา'], crux: ['The Bend', 'โค้งราง'] },
  'drip-r2': { feat: 'roof', name: ['Bat Hour', 'ชั่วโมงค้างคาว'], line: ['The full roof, hanging the way the bats do at dusk.', 'เพดานถ้ำเต็ม ๆ ห้อยแบบค้างคาวตอนพลบค่ำ'], crux: ['Upside Down', 'หัวห้อย'] },
  // G-I3b3: the Monolith, one lead pitch per section of the wall (island.json pitches[].route), granite
  m1: { feat: 'crack', name: ['Granite Stair', 'บันไดแกรนิต'], line: ['The first long pitch off the forest floor. Cracks make the steps.', 'ช่วงยาวช่วงแรกจากพื้นป่า รอยแตกในหินเป็นขั้นบันได'], crux: ['The Grey Door', 'ประตูหินเทา'] },
  m2: { feat: 'ledge', name: ['Swift Line', 'เส้นนกแอ่น'], line: ['Up from the first ledge, where the swifts nest. A ledge to rest on halfway.', 'ขึ้นจากหิ้งแรกที่นกแอ่นทำรัง กลางทางมีหิ้งให้พัก'], crux: ['Swift Corner', 'มุมนกแอ่น'] },
  m3: { feat: 'roof', name: ['Sky Headwall', 'ผนังฟ้า'], line: ['The last wall to the top. It leans out a little, and then there is only sky.', 'ผนังสุดท้ายก่อนถึงยอด ชะโงกออกนิดหน่อย แล้วก็เหลือแต่ฟ้า'], crux: ['Last Lean', 'ชะโงกสุดท้าย'] },
};
