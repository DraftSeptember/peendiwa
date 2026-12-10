// N14 photo mode's words, EN and TH: loaded with photo mode (the start chunk keeps only the camera pebble's name and the journal's Photos page, in data/strings.js)
import { S } from '../data/strings.js';

Object.assign(S.en, {
  phAuto: 'Auto', phPro: 'Pro', phModeL: 'Camera mode', phShoot: 'Take photo', phClose: 'Close photo mode', phSelfie: 'Selfie', phBack: 'Back camera',
  phFilters: { 0: 'None', 1: 'Warm', 2: 'Cool', 3: 'Film' }, phFilterL: 'Filter', phPoses: { 0: 'Stand', 1: 'Wave', 2: 'Thumbs up', 3: 'Chalk clap' }, phPoseL: 'Pose',
  phFocal: 'Focal length', phExpo: 'Exposure', phFocus: 'Focus', phBlur: 'Blur', phGrid: 'Grid', phHide: 'Hide HUD', phShow: 'Show the controls',
  phZoom: z => `${z.toFixed(1)}x`, phMm: f => `${Math.round(f)} mm`, phEv: v => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV`, phM: m => `${m.toFixed(1)} m`, phPct: p => `${Math.round(p * 100)}%`,
  phSaved: 'Saved to Photos in the journal', phFail: 'Could not save the photo', phNoPose: 'Poses: only while standing',
  phHintAuto: 'Drag to frame · wheel or pinch to zoom · tap to shoot', phHintPro: 'Drag to orbit · wheel to move in · the sliders set the lens', phKeys: 'Space shoot · M mode · H hide · Esc close',
});
Object.assign(S.th, {
  phAuto: 'อัตโนมัติ', phPro: 'โปร', phModeL: 'โหมดกล้อง', phShoot: 'ถ่ายรูป', phClose: 'ปิดโหมดถ่ายรูป', phSelfie: 'เซลฟี่', phBack: 'กล้องหลัง',
  phFilters: { 0: 'ไม่มี', 1: 'อุ่น', 2: 'เย็น', 3: 'ฟิล์ม' }, phFilterL: 'ฟิลเตอร์', phPoses: { 0: 'ยืน', 1: 'โบกมือ', 2: 'ชูนิ้วโป้ง', 3: 'ตบมือแป้ง' }, phPoseL: 'ท่าทาง',
  phFocal: 'ทางยาวโฟกัส', phExpo: 'ค่าแสง', phFocus: 'ระยะโฟกัส', phBlur: 'ความเบลอ', phGrid: 'เส้นกริด', phHide: 'ซ่อนปุ่ม', phShow: 'แสดงปุ่มควบคุม',
  phZoom: z => `${z.toFixed(1)}x`, phMm: f => `${Math.round(f)} มม.`, phEv: v => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV`, phM: m => `${m.toFixed(1)} ม.`, phPct: p => `${Math.round(p * 100)}%`,
  phSaved: 'บันทึกลงหน้ารูปภาพในสมุดแล้ว', phFail: 'บันทึกรูปไม่สำเร็จ', phNoPose: 'ท่าทาง: ได้เฉพาะตอนยืน',
  phHintAuto: 'ลากเพื่อจัดภาพ · หมุนล้อหรือจีบนิ้วเพื่อซูม · แตะเพื่อถ่าย', phHintPro: 'ลากเพื่อหมุนรอบ · หมุนล้อเพื่อเข้าใกล้ · ปรับเลนส์ด้วยแถบเลื่อน', phKeys: 'Space ถ่าย · M โหมด · H ซ่อน · Esc ปิด',
});
