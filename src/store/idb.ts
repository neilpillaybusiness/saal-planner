/** Small IndexedDB wrapper: one object store, key = "collection/id". */
const NAME = 'saal'; const STORE = 'docs';
let dbp: Promise<IDBDatabase> | null = null;
const open = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
export async function loadAll(): Promise<[string, unknown][]> {
  const db = await open();
  return new Promise((res, rej) => {
    const s = db.transaction(STORE).objectStore(STORE); const k = s.getAllKeys(); const v = s.getAll();
    v.onsuccess = () => res(k.result.map((key, i) => [String(key), v.result[i]])); v.onerror = () => rej(v.error);
  });
}
export async function saveMany(rows: [string, unknown][]): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, 'readwrite'); const s = t.objectStore(STORE);
    for (const [k, v] of rows) s.put(v, k);
    t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export async function clearAll(): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
