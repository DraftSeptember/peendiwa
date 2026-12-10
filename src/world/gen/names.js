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
  k14: { feat: 'roof', name: ['Full Belly', 'พุงกาง'] },
  k23: { feat: 'slab', name: ['Slow Steps', 'ค่อย ๆ ย่อง'] },
  k32: { feat: 'crack', name: ['Split Bamboo', 'ไม้ไผ่ผ่าซีก'] },
  k41: { feat: 'tufa', name: ['Candle Wax', 'น้ำตาเทียน'] },
  k59: { feat: 'tufa', name: ['Elephant Trunk', 'งวงช้าง'] },
  k77a: { feat: 'crack', name: ['Gecko Nap', 'ตุ๊กแกงีบ'] },
  k104: { feat: 'ledge', name: ['Hammock Break', 'พักเปลญวน'] },
  k122: { feat: 'roof', name: ['Big Handfuls', 'เต็มไม้เต็มมือ'] },
  k158: { feat: 'roof', name: ['Buffalo Hump', 'โหนกควาย'] },
  k176: { feat: 'roof', name: ['Monsoon Chin', 'คางมรสุม'] },
  back1: { feat: 'ledge', name: ['Long Lunch', 'มื้อเที่ยงยาว'] },
  back2: { feat: 'crack', name: ['Sea Window', 'หน้าต่างส่องทะเล'] },
  // G-I3b1: Canopy Crags (island.json cliffs / routes)
  c1: { feat: 'tufa', name: ['Fig Root Ladder', 'บันไดรากไทร'] },
  c2: { feat: 'slab', name: ['Hornbill Slab', 'แผ่นนกเงือก'] },
  c3: { feat: 'tufa', name: ['Tufa Rain', 'ฝนหินย้อย'] },
  c4: { feat: 'crack', name: ['Long Shade', 'เงายาว'] },
  c5: { feat: 'roof', name: ['Canopy Roof', 'หลังคาเรือนยอด'] },
  // G-I3b2: Azure Cliffs, deep water solo (island.json cliffs / routes, kind 'dws': no bolts, no rope; a fall is a swim)
  d1: { feat: 'slab', name: ['Splash Morning', 'เช้าน้ำกระเซ็น'] },
  d2: { feat: 'ledge', name: ['Gull Ledge', 'หิ้งนางนวล'] },
  d3: { feat: 'tufa', name: ['Blue Step', 'ขั้นสีคราม'] },
  d4: { feat: 'crack', name: ['Salt Fingers', 'นิ้วเกลือ'] },
  d5: { feat: 'roof', name: ['Lantern Arch', 'ซุ้มตะเกียง'] },
  d6: { feat: 'slab', name: ['Low Tide Song', 'เพลงน้ำลง'] },
  d7: { feat: 'roof', name: ['Big Blue', 'น้ำเงินใหญ่'] },
  'drip-r1': { feat: 'tufa', name: ['Rain Gutter', 'รางน้ำฝน'] },
  'drip-r2': { feat: 'roof', name: ['Bat Hour', 'ชั่วโมงค้างคาว'] },
  // G-I3b3: the Monolith, one lead pitch per section of the wall (island.json pitches[].route), granite
  m1: { feat: 'crack', name: ['Granite Stair', 'บันไดแกรนิต'] },
  m2: { feat: 'ledge', name: ['Swift Line', 'เส้นนกแอ่น'] },
  m3: { feat: 'roof', name: ['Sky Headwall', 'ผนังฟ้า'] },
};
