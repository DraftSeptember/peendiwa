# G-I3b1: หุบผา Canopy Crags + การโรยตัว (ระดับ 1, เจ้าของอนุมัติแบบ 2026-12-09)
แบบ: docs/world/CLIFFS.md ข้อ 1 และ 2 · ฐาน: main หลัง G-I3a + B1d
แตะได้: `src/islandMain.js`, `src/world/islandCliffs.js` (ใหม่), `src/climb/rappel.js` (ใหม่), `src/world/gen/leadFaces.js` (แยก `lay` ให้รับเส้นจาก json โดยโลกเดิมไม่เปลี่ยน), `src/data/island.json` (`cliffs`, `routes`), `src/world/gen/names.js` ROUTES, `src/data/strings.js`, `src/core/save.js`, `scripts/gi1Check.mjs`, `scripts/gi3b1Checks.mjs` (ใหม่) · ห้ามแตะ light/fog/สีฉากหลัง (A1) และพื้น/หญ้า (A3)
ผ่าน: ตามข้อ 2 ของแบบ · 1180x820 และ 1920x1080 · TH + EN · gi1Check และ gi2Check ยัง ALL OK · ภาพ docs/cards/shots-gi3b1/
## Log
### รอบ 1 (2026-12-09) · เดฟ gi3b1-crags · กิ่ง claude/great-morse-4d18f1 (bab2b24) · รวมแล้ว main 36166d7
- หน้าผาหินปูน 4 ก้อน (`pillar()`, mesh เดียว) · เส้นใหม่ c1-c5 วางด้วยโค้ด L1d (`layOn` แยกจาก `lay`, โลกเดิมวางเส้นได้ผลเหมือนเดิมทุกไบต์) · สร้างครั้งเดียวตอนโหลด
- c1 5c 7 โบลต์ 15.5 ม. · c2 6a+ 8 โบลต์ 16.8 ม. · c3 6b 10 โบลต์ 21.3 ม. (หิ้งพักที่โบลต์ 5) · c4 6c 12 โบลต์ 23.3 ม. · c5 7a 13 โบลต์ 25.2 ม.
- climbDriver ถึง anchor แล้ว lower ถึงพื้นทุกเส้น (c2 ได้ในรอบที่ 2: รอบแรกปั๊มหมดบนแผ่นเอียงที่จุดคลิปน้อย) · ตก 50 ครั้งทุกโบลต์ไม่ถึงพื้น ต่ำสุด 0.62 ม.
- ทางลาดซิกแซก 131 ม. ไปหิ้งขอบผา y 35 · link crags-azure ล็อกจนส่งลีด 1 เส้น (กระดาษ EN/TH) · โรยตัว 18.4 วิ (S 10.7 วิ, W หยุดได้) ลงหิ้ง azure หันเข้าผา
- ผนัง azure สำหรับโรยตัว = เสาหินปูน 24 ม. หน้าผาหลังที่มีอยู่ (ภูมิประเทศตรงนั้นสูง 58 ม. ยาวเกิน 20 วิ)
- HUD "On belay" / "พร้อมแล้ว" ไม่มีชื่อนก
- หัวหน้ารวม: ชน `islandMain.js` กับ A1 และ A3 แก้เอง (ใช้ zoneGround ของ A3, makeSky(sunDir) ของ A1, เปลี่ยนชื่อทางลาดเป็น rimRamp เพราะชื่อ `ramp` ชนกับ toon.js) · หลังรวม gi1/gi2/gi3b1Checks ALL OK · crags 32 calls 58.8k tris · JS 289.30 KB (ตัวตรวจ) / 299.11 KB (vite build)
- ข้อสังเกต: แถบเงาเข้มพาดพื้นที่จุดเกิด crags (น่าจะเป็นเงาทางลาด) · ตัวตรวจภาษาพลาดได้ถ้า dev server เปิดค้างระหว่างแก้ไฟล์ (โมดูล lang สองชุด) ให้เปิดใหม่ก่อนรัน
