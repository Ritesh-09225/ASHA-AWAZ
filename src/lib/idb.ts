// ─── IndexedDB persistence: visits, audio blobs, settings, sync queue ────────
// The phone is the source of truth until sync. All reads/writes are offline-first.

const DB_NAME = 'asha-awaaz';
const DB_VERSION = 1;
export const STORE_VISITS = 'visits';
export const STORE_AUDIO = 'audio';
export const STORE_SETTINGS = 'settings';
export const STORE_META = 'meta';

export interface AudioEntry {
  id: string; // visit_id
  blob: Blob;
  mime: string;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_VISITS)) {
        const s = db.createObjectStore(STORE_VISITS, { keyPath: 'visit_id' });
        s.createIndex('timestamp', 'timestamp');
        s.createIndex('sync_status', 'sync_status');
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) db.createObjectStore(STORE_AUDIO, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      }),
  );
}

// ── visits ───────────────────────────────────────────────────────────────────
export async function getAllVisits(): Promise<import('@/lib/types').VisitRecord[]> {
  try {
    const all = await tx<import('@/lib/types').VisitRecord[]>(STORE_VISITS, 'readonly', (s) => s.getAll() as IDBRequest<import('@/lib/types').VisitRecord[]>);
    return all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}
export async function putVisit(v: import('@/lib/types').VisitRecord): Promise<void> {
  await tx(STORE_VISITS, 'readwrite', (s) => s.put(v));
}
export async function getVisit(id: string): Promise<import('@/lib/types').VisitRecord | undefined> {
  return tx(STORE_VISITS, 'readonly', (s) => s.get(id) as IDBRequest<import('@/lib/types').VisitRecord | undefined>);
}
export async function deleteVisit(id: string): Promise<void> {
  await tx(STORE_VISITS, 'readwrite', (s) => s.delete(id));
  await deleteAudio(id);
}

// ── audio ────────────────────────────────────────────────────────────────────
export async function putAudio(id: string, blob: Blob, mime: string): Promise<void> {
  const entry: AudioEntry = { id, blob, mime, createdAt: Date.now() };
  await tx(STORE_AUDIO, 'readwrite', (s) => s.put(entry));
}
export async function getAudio(id: string): Promise<AudioEntry | undefined> {
  return tx(STORE_AUDIO, 'readonly', (s) => s.get(id) as IDBRequest<AudioEntry | undefined>);
}
export async function deleteAudio(id: string): Promise<void> {
  try { await tx(STORE_AUDIO, 'readwrite', (s) => s.delete(id)); } catch { /* already gone */ }
}

// ── settings / meta ──────────────────────────────────────────────────────────
export async function getSetting<T>(key: string): Promise<T | undefined> {
  const row = await tx<{ key: string; value: T } | undefined>(STORE_SETTINGS, 'readonly', (s) => s.get(key) as IDBRequest<{ key: string; value: T } | undefined>);
  return row?.value;
}
export async function setSetting<T>(key: string, value: T): Promise<void> {
  await tx(STORE_SETTINGS, 'readwrite', (s) => s.put({ key, value }));
}
export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await tx<{ key: string; value: T } | undefined>(STORE_META, 'readonly', (s) => s.get(key) as IDBRequest<{ key: string; value: T } | undefined>);
  return row?.value;
}
export async function setMeta<T>(key: string, value: T): Promise<void> {
  await tx(STORE_META, 'readwrite', (s) => s.put({ key, value }));
}

/** privacy: wipe everything on this phone */
export async function clearAllData(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve) => {
    const t = db.transaction([STORE_VISITS, STORE_AUDIO, STORE_SETTINGS, STORE_META], 'readwrite');
    t.objectStore(STORE_VISITS).clear();
    t.objectStore(STORE_AUDIO).clear();
    t.objectStore(STORE_SETTINGS).clear();
    t.objectStore(STORE_META).clear();
    t.oncomplete = () => resolve();
  });
  db.close();
}

/** visits still waiting to be uploaded (the sync queue) */
export async function pendingSyncCount(): Promise<number> {
  const all = await getAllVisits();
  return all.filter((v) => v.sync_status !== 'synced').length;
}
