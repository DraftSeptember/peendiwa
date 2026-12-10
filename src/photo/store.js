// N14 the photo album: each shot is kept in IndexedDB (database `peendiwa-photos`, store `shots`): a small JPEG thumbnail (data URL, for the journal's Photos page), the full picture as a
// PNG Blob (for "Download PNG"), the date and the place. The newest MAX are kept. The rope photos of the Monolith (G-I3b3, PNG data URLs in the save file, core/save.js getPhotos) are
// shown in the same album, read-only. Both photo mode (src/photo/index.js) and the journal (ui/journal.js) use this module; it is in neither start chunk.
import { getPhotos } from '../core/save.js';

const DB = 'peendiwa-photos', ST = 'shots', MAX = 40;
let dbp = null;
const open = () => (dbp ||= new Promise((res, rej) => {
  if (typeof indexedDB === 'undefined') return rej(new Error('no IndexedDB'));
  const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(ST, { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
}));
const tx = async (mode, f) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(ST, mode), s = t.objectStore(ST), r = f(s); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); };

// add a shot: { thumb (data URL), png (Blob), w, h, where (zone id), mode ('auto' | 'pro'), filter, date (ISO) }. Returns its id.
export async function addShot(o) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rec = { id, date: new Date().toISOString(), ...o };
  await tx('readwrite', s => s.put(rec));
  const all = await listShots(); for (const old of all.slice(MAX)) await tx('readwrite', s => s.delete(old.id));
  return id;
}
// every shot, newest first (the PNG Blob included)
export const listShots = async () => { try { return ((await tx('readonly', s => s.getAll())) || []).sort((a, b) => (a.date < b.date ? 1 : -1)); } catch { return []; } };
export const getShot = async id => { try { return await tx('readonly', s => s.get(id)); } catch { return null; } };
export const clearShots = async () => { try { await tx('readwrite', s => s.clear()); } catch { /* none */ } };
// the album: this module's shots and the rope photos, newest first. { id, thumb, date (YYYY-MM-DD or ISO), where, rope (true for a rope photo) }
export async function album() {
  const mine = (await listShots()).map(r => ({ id: r.id, thumb: r.thumb, date: r.date, where: r.where, mode: r.mode, w: r.w, h: r.h }));
  const rope = getPhotos().map((p, i) => ({ id: 'rope' + i, thumb: p.png, date: p.date, where: p.where || 'wallbase', rope: true }));
  return [...mine, ...rope].sort((a, b) => (String(a.date) < String(b.date) ? 1 : -1));
}
// the picture as a PNG Blob: the stored one, or a rope photo's data URL
export async function pngOf(id) {
  if (id.startsWith('rope')) { const p = getPhotos()[+id.slice(4)]; return p ? (await fetch(p.png)).blob() : null; }
  return (await getShot(id))?.png ?? null;
}
// save it as a file: a link with download= (a desktop browser saves it; a phone opens or shares it)
export async function downloadPng(id, name = 'peendiwa') {
  const b = await pngOf(id); if (!b) return false;
  const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = `${name}-${id}.png`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000); return true;
}
