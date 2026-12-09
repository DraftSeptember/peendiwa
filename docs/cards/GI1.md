# G-I1: ข้อมูลเกาะ ตัวตรวจ และแผนที่ debug (ระดับ 1, เจ้าของ 2026-12-09 "เริ่ม G-I1")
แบบ: docs/world/ISLAND.md ข้อ 6, 7.1, 9 (ข้อ 6-7) และ 10 ข้อ 1 · ยังไม่มีฉากบนเกาะ (G-I3) และยังไม่มีฉากหลัง (G-I2) · ไม่แตะโลกเดิม
ไฟล์: `src/data/island.json` (ความจริงของผังเกาะ ย้ายมาจาก docs/world) · `src/world/island.js` (โมเดล + ตัวตรวจ + กฎ unlock ไม่ใช้ DOM ไม่ใช้ three) · `src/ui/islandMap.js` (วาด SVG จากโมเดล ใช้ร่วมกันทั้งเกมและสคริปต์) · `src/world/islandDebug.js` (โหลดเฉพาะ ?debug ด้วย dynamic import) · 3 บรรทัดใน `src/main.js` · `scripts/gi1Check.mjs`
ผ่าน:
1. `node scripts/gi1Check.mjs`: json จริง 0 ข้อผิด · ข้อมูลเสียที่สคริปต์สร้าง 6 แบบ (link นอกขอบ · link ห่างขอบเกิน 3 ม. · โซนไปไม่ถึง · id ซ้ำ · pitch มีช่องว่าง · กฎ unlock ผิดรูป) ถูกจับครบทุกแบบ · เลื่อน woods 10 ม. ในข้อมูลแล้วสี่เหลี่ยมบนแผนที่ย้าย 10 px · เขียน docs/world/island_preview.svg
2. เบราว์เซอร์ `?debug` ที่ 1180x820 และ 1920x1080: กด M เปิดแผนที่ทับจอ เห็นโซน 7 ช่อง ทางเดิน ท่าเรือ จุดชมวิว Monolith · กด M หรือ Esc ปิด · `__game.island.errors` เป็น [] · 0 console error
3. ไม่มี ?debug: ไม่โหลดไฟล์เกาะเลย (ไม่มี request) · JS หลักไม่โตเกิน 0.3 KB gzip จากก่อนทำ
## Log
- 2026-12-09 หัวหน้าทำเอง (เจ้าของสั่ง "เริ่ม G-I1") · ยังไม่ commit
- `node scripts/gi1Check.mjs`: ALL OK · json จริง 0 ข้อผิด · ข้อมูลเสีย 7 แบบถูกจับครบ (เพิ่ม "unlock อ้าง npc ที่ไม่มี") · ตัวแปลงกฎ unlock ผ่าน · เลื่อน woods 10 ม. = 10 หน่วยบนแผนที่ · แผนที่วาด 7 โซน 5 ทางเดิน 3 ท่าเรือ 4 จุดชมวิว Monolith · เดินข้ามโซน camp 18.8 woods 28.1 crags 25 wallbase 18.8 วิ
- เบราว์เซอร์ `?debug` 1180x820 และ 1920x1080: `__game.island.errors` = [] · M เปิด (svg 925x764 ที่ 1180x820) · Esc ปิด · M ปิด · 0 console error ในหน้าที่โหลดล่าสุด
- ไม่มี ?debug: 0 request ไฟล์เกาะ · build: JS หลัก 313.75 KB gzip hash เดิม (ไม่โตเลย)
- ตัดสินเอง: โหลดแผนที่ด้วย `import(/* @vite-ignore */ '/src/world/islandDebug.js')` เฉพาะ `import.meta.env.DEV && C.debug` เพราะ dynamic import ปกติทำให้ Vite ใส่ตัวช่วย preload ใน JS หลัก +0.81 KB gzip (ลองตั้ง `modulePreload: false` แล้วไม่หาย จึงคืน vite.config.js) ผลคือแผนที่ debug ไม่มีใน `vite preview` / build มีเฉพาะ dev server ซึ่งพอสำหรับ G-I1 · G-I3 จะ import island.json ตรง ๆ อยู่แล้ว
- ข้อสังเกต: dev server ช้ามากเป็นช่วง ๆ (ไฟล์เดียว 19 วิ) ตอนเครื่องโหลดหนัก และค้างหนึ่งครั้งตอน optimizer หลังแตะ vite.config.js ต้องรีสตาร์ต
