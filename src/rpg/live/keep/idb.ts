// The browser's store (IndexedDB) behind a small interface, so the keep works the same with or without it.
// Owner: KEEP. Two object stores: 'meta' (small, all read on open: sizes, version, last use) and 'sets' (data and
// blobs, read one set at a time).
import type { KeepKey } from './types';

export interface StoredPicture { name: string; width: number; height: number; type: string; bytes: number }
export interface StoredMeta {
  id: string;
  key: KeepKey;
  version: string;
  pictures: StoredPicture[];
  blobBytes: number;
  dataBytes: number;
  lastUsed: number;
}
/** A blob, or its bytes where the browser refused to clone the blob. */
export type StoredBlob = Blob | { buf: ArrayBuffer; type: string };
export interface StoredSet { id: string; data: unknown; blobs: StoredBlob[] }

export interface KeepBackend {
  list(): Promise<StoredMeta[]>;
  read(id: string): Promise<StoredSet | null>;
  write(meta: StoredMeta, set: StoredSet): Promise<void>;
  touch(meta: StoredMeta): Promise<void>;
  remove(ids: string[]): Promise<void>;
  clear(): Promise<void>;
  close(): void;
}

const DB_VERSION = 1;

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error ?? new Error('IndexedDB request failed'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => rej(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export function errorName(e: unknown): string {
  if (e && typeof e === 'object' && 'name' in e && typeof (e as { name: unknown }).name === 'string') {
    const n = (e as { name: string }).name;
    const m = 'message' in e && typeof (e as { message: unknown }).message === 'string' ? (e as { message: string }).message : '';
    return m ? `${n}: ${m}` : n;
  }
  return String(e);
}

export function isQuota(e: unknown): boolean {
  const n = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED';
}

function isCloneError(e: unknown): boolean {
  const n = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  return n === 'DataCloneError';
}

/** Opens the store, or throws with the reason. Probes a write so that a store that opens but cannot write
 *  (some private windows) is found at once. */
export async function openIdb(factory: IDBFactory, name: string, timeoutMs: number, onLost: (why: string) => void): Promise<KeepBackend> {
  const db = await new Promise<IDBDatabase>((res, rej) => {
    let settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; rej(new Error(`no answer from IndexedDB within ${timeoutMs} ms`)); } }, timeoutMs);
    let r: IDBOpenDBRequest;
    try { r = factory.open(name, DB_VERSION); } catch (e) { settled = true; clearTimeout(timer); rej(e); return; }
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('sets')) d.createObjectStore('sets', { keyPath: 'id' });
    };
    r.onsuccess = () => {
      if (settled) { try { r.result.close(); } catch { /* already closed */ } return; }
      settled = true; clearTimeout(timer); res(r.result);
    };
    r.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); rej(r.error ?? new Error('IndexedDB open failed')); } };
    r.onblocked = () => { /* another tab holds an older version: wait for the timeout */ };
  });
  db.onversionchange = () => { try { db.close(); } catch { /* ignore */ } onLost('another tab changed the browser\'s store'); };
  (db as IDBDatabase & { onclose: (() => void) | null }).onclose = () => onLost('the browser closed its store');

  const tx = (stores: string[], mode: IDBTransactionMode) => db.transaction(stores, mode);

  // the probe write
  try {
    const t = tx(['sets'], 'readwrite');
    const s = t.objectStore('sets');
    s.put({ id: '\u0000probe', data: null, blobs: [] });
    s.delete('\u0000probe');
    await done(t);
  } catch (e) {
    try { db.close(); } catch { /* ignore */ }
    throw e;
  }

  const putSet = async (meta: StoredMeta, set: StoredSet) => {
    const t = tx(['meta', 'sets'], 'readwrite');
    t.objectStore('sets').put(set);
    t.objectStore('meta').put(meta);
    await done(t);
  };

  return {
    async list() {
      const t = tx(['meta'], 'readonly');
      const all = await req(t.objectStore('meta').getAll() as IDBRequest<StoredMeta[]>);
      return all;
    },
    async read(id) {
      const t = tx(['sets'], 'readonly');
      const s = await req(t.objectStore('sets').get(id) as IDBRequest<StoredSet | undefined>);
      return s ?? null;
    },
    async write(meta, set) {
      try {
        await putSet(meta, set);
      } catch (e) {
        if (!isCloneError(e)) throw e;
        // a browser that cannot keep blobs keeps their bytes
        const blobs: StoredBlob[] = [];
        for (const b of set.blobs) blobs.push(b instanceof Blob ? { buf: await b.arrayBuffer(), type: b.type } : b);
        await putSet(meta, { ...set, blobs });
      }
    },
    async touch(meta) {
      const t = tx(['meta'], 'readwrite');
      t.objectStore('meta').put(meta);
      await done(t);
    },
    async remove(ids) {
      if (!ids.length) return;
      const t = tx(['meta', 'sets'], 'readwrite');
      const m = t.objectStore('meta'), s = t.objectStore('sets');
      for (const id of ids) { m.delete(id); s.delete(id); }
      await done(t);
    },
    async clear() {
      const t = tx(['meta', 'sets'], 'readwrite');
      t.objectStore('meta').clear();
      t.objectStore('sets').clear();
      await done(t);
    },
    close() { try { db.close(); } catch { /* ignore */ } },
  };
}

export function blobOf(b: StoredBlob): Blob {
  return b instanceof Blob ? b : new Blob([b.buf], { type: b.type });
}
