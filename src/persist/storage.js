// Where saves live: IndexedDB (room for big worlds), falling back to localStorage.
// Old v2 saves in localStorage under 'eden_world_v2' are found and migrated on load.
import { serialize, deserialize } from './migrate.js';

const DB = 'eden', STORE = 'saves', SLOT = 'world';
const LS_KEY = 'eden_world_v3';
const LEGACY_KEYS = ['eden_world_v2'];

let dbp = null;
function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no indexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('indexedDB blocked'));
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}
function idb(mode, fn) {
  return openDB().then(db => new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode), st = tx.objectStore(STORE), req = fn(st);
    tx.oncomplete = () => res(req && req.result);
    tx.onerror = tx.onabort = () => rej(tx.error);
  }));
}
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { localStorage.setItem(k, v); },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};

export const storage = { backend: 'none', lastError: null };

export async function writeSave(G) {
  const json = serialize(G);
  try { await idb('readwrite', st => st.put(json, SLOT)); storage.backend = 'indexedDB'; ls.del(LS_KEY); return true; }
  catch (e) { storage.lastError = e; }
  try { ls.set(LS_KEY, json); storage.backend = 'localStorage'; return true; }
  catch (e) { storage.lastError = e; storage.backend = 'none'; return false; }
}

async function readRaw() {
  try { const v = await idb('readonly', st => st.get(SLOT)); if (v) return v; } catch (e) { storage.lastError = e; }
  for (const k of [LS_KEY, ...LEGACY_KEYS]) { const v = ls.get(k); if (v) return v; }
  return null;
}

export async function hasSave() { return !!(await readRaw()); }

// Resolves to a migrated world, or null when there is no save. Throws if the save cannot be read.
export async function readSave() { const raw = await readRaw(); return raw ? deserialize(raw) : null; }

export async function deleteSave() {
  try { await idb('readwrite', st => st.delete(SLOT)); } catch (e) { /* not available */ }
  for (const k of [LS_KEY, ...LEGACY_KEYS]) ls.del(k);
}
