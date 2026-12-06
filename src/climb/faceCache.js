// PERF1: the built faces (hold geometry, rock strips, grip depths) kept in IndexedDB, so the next load of the same build reads them instead of building them.
// The stamp is the built script's own hashed address plus the world seed: any code change throws the store away. Nothing here is player data; if anything fails the faces are simply built.
// Off on the dev server (a file's address does not change with its code) unless the page asks with ?facecache.
import * as THREE from 'three';
import { C } from '../config.js';

const DB = 'peendiwa-faces', ST = 'f', META = '!stamp', WAIT = 1500;
const on = typeof indexedDB !== 'undefined' && (import.meta.env.PROD || new URLSearchParams(location.search).has('facecache'));
const stamp = [import.meta.url, C.world.seed, C.world.genVersion].join('|');
const had = new Map(), all = new Map();   // read from the store; everything this load used
let dirty = false;
export const cacheInfo = { on, hits: 0, built: 0, saved: false, error: null };

const open = () => new Promise((res, rej) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(ST); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); q.onblocked = () => rej(new Error('blocked')); });
const done = t => new Promise((res, rej) => { t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error); });
const fail = e => { cacheInfo.error = String(e?.message || e); };

// resolves once the store has been read (or given up on)
export function readFaces() {
  if (!on) return Promise.resolve();
  let late = false;
  const read = (async () => {
    const db = await open(), t = db.transaction(ST), s = t.objectStore(ST), keys = s.getAllKeys(), vals = s.getAll();
    await done(t); db.close();
    const i = keys.result.indexOf(META); if (late || i < 0 || vals.result[i] !== stamp) return;
    keys.result.forEach((k, n) => had.set(k, vals.result[n]));
  })().catch(fail);
  return Promise.race([read, new Promise(r => setTimeout(() => { late = true; r(); }, WAIT))]);
}
// sig: whatever the face is built from; a record only counts for the same input
export function cached(key, sig) { const r = had.get(key); if (!r || r.sig !== sig) return null; all.set(key, r); cacheInfo.hits++; return r.v; }
export function keep(key, sig, v) { if (!on) return; all.set(key, { sig, v }); dirty = true; cacheInfo.built++; }

// after the game is running: one small write at a time, the stamp last (a half-written store is never read)
export function saveFaces() {
  had.clear(); const list = [...all]; all.clear(); if (!on) return; if (!dirty) { cacheInfo.saved = true; return; }
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1000 }) : setTimeout(r, 60)));
  (async () => {
    const db = await open(), write = async f => { await idle(); const t = db.transaction(ST, 'readwrite'); f(t.objectStore(ST)); await done(t); };
    await write(s => s.clear());
    for (const [k, r] of list) await write(s => s.put(r, k));
    await write(s => s.put(stamp, META)); db.close(); cacheInfo.saved = true;
  })().catch(fail);
}

// geometry <-> plain typed arrays; `flat` names attributes that hold one value everywhere at build time and are made again instead of stored
export function pack(g, flat = {}) {
  return { a: Object.entries(g.attributes).map(([k, q]) => [k, q.itemSize, k in flat ? null : q.array, q.count]), i: g.index.array };
}
export function unpack(r, flat = {}) {
  const g = new THREE.BufferGeometry();
  for (const [k, size, array, count] of r.a) g.setAttribute(k, new THREE.BufferAttribute(array || new Float32Array(count * size).fill(flat[k]), size));
  g.setIndex(new THREE.BufferAttribute(r.i, 1)); return g;
}
