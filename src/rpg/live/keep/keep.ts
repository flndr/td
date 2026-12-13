// The store of tower pictures made on the device: memory first, the browser's store (IndexedDB) second, and a
// plain memory store when the browser gives none. Owner: KEEP. Brief: concept/docs/next/LIVE_TOWERS_BUILD.md.
import { pngCodec } from './codec';
import { blobOf, errorName, isQuota, openIdb, type KeepBackend, type StoredMeta, type StoredPicture } from './idb';
import type { Keep, KeepCodec, KeepKey, KeepOptions, KeepPicture, KeepSummary, KeptPicture, KeptSet, MadeSet } from './types';

const MB = 1024 * 1024;
export const DEFAULT_MEMORY_BYTES = 96 * MB;
export const DEFAULT_STORE_BYTES = 192 * MB;
export const DEFAULT_DB_NAME = 'bfg-live-towers';

/** The stable string a set is filed under: every part of the key, quality options in sorted order. */
export function keepId(key: KeepKey): string {
  const q = Object.keys(key.quality).sort().map((k) => `${k}=${String(key.quality[k])}`).join(',');
  return [
    `v${String(key.version)}`, key.kind, key.weapon, key.spec, key.secondary ?? '-',
    `ppt${key.ppt}`, `f${key.facings}`, q,
  ].join('|');
}

type Combo = { weapon: string; spec: string; secondary: string | null };
type Quality = object;

function qualityRecord(q: Quality): Record<string, string | number | boolean> {
  const r: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(q)) if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') r[k] = v;
  return r;
}

/** The key of a board set as RENDER makes it: pass the full quality (liveQuality(...)) and LIVE_RENDER_VERSION. */
export function boardKey(combo: Combo, o: { ppt: number; facings: number; quality: Quality; version: string | number }): KeepKey {
  return { weapon: combo.weapon, spec: combo.spec, secondary: combo.secondary, kind: 'board', ppt: o.ppt, facings: o.facings, quality: qualityRecord(o.quality), version: o.version };
}

/** The key of a portrait set as RENDER makes it (size in px). */
export function portraitKey(combo: Combo, o: { size: number; quality: Quality; version: string | number }): KeepKey {
  return { weapon: combo.weapon, spec: combo.spec, secondary: combo.secondary, kind: 'portrait', ppt: o.size, facings: 1, quality: qualityRecord(o.quality), version: o.version };
}

/** Decoded bytes of a picture as the store counts them. */
export function pictureBytes(p: { width: number; height: number }): number {
  return p.width * p.height * 4;
}

function dataBytes(data: unknown): number {
  const s = JSON.stringify(data) ?? '';
  return new TextEncoder().encode(s).length;
}

interface Entry<D> {
  id: string;
  key: KeepKey;
  data: D;
  pictures: KeptPicture[];
  bytes: number;
  lastUsed: number;
  /** How this visit first got it. */
  origin: 'made' | 'store';
}

const words = {
  none: 'This page has no browser store here (no IndexedDB), so kept pictures last only for this visit.',
  open: (e: unknown) => `The browser's store could not be opened (${errorName(e)}), so kept pictures last only for this visit.`,
  write: (e: unknown) => `The browser's store failed while writing (${errorName(e)}), so kept pictures now last only for this visit.`,
  read: (e: unknown) => `The browser's store failed while reading (${errorName(e)}), so kept pictures now last only for this visit.`,
  lost: (w: string) => `The browser's store went away (${w}), so kept pictures now last only for this visit.`,
};

class KeepImpl<D> implements Keep<D> {
  mode: 'store' | 'memory' = 'memory';
  why: string | null = words.none;

  private backend: KeepBackend | null = null;
  private stored: Map<string, StoredMeta> | null = null;
  private mem = new Map<string, Entry<D>>();
  private pins = new Map<string, number>();
  private inflight = new Map<string, Promise<Entry<D> | null>>();
  private touched = new Set<string>();
  private chain: Promise<void> = Promise.resolve();
  private memoryLimit: number;
  private storeLimit: number;
  private codec: KeepCodec;
  private clock: () => number;
  private counts = { made: 0, fromMemory: 0, fromStore: 0, shared: 0, dropped: 0, writeErrors: 0 };

  constructor(o: KeepOptions) {
    this.memoryLimit = o.memoryBytes ?? DEFAULT_MEMORY_BYTES;
    this.storeLimit = o.storeBytes ?? DEFAULT_STORE_BYTES;
    this.codec = o.codec ?? pngCodec;
    if (o.now) this.clock = o.now;
    else {
      let last = 0;
      this.clock = () => (last = Math.max(Date.now(), last + 1));
    }
  }

  attach(backend: KeepBackend, metas: StoredMeta[]) {
    this.backend = backend;
    this.stored = new Map(metas.map((m) => [m.id, m]));
    this.mode = 'store';
    this.why = null;
  }

  /** The store failed: from now on a memory store, and say why. */
  lose(why: string) {
    if (!this.backend && this.mode === 'memory') return;
    const b = this.backend;
    this.backend = null;
    this.stored = null;
    this.mode = 'memory';
    this.why = why;
    if (b) b.close();
  }

  private view(e: Entry<D>, from: KeptSet<D>['from']): KeptSet<D> {
    const pictures = e.pictures;
    const images: Record<string, CanvasImageSource> = {};
    for (const p of pictures) images[p.name] = p.image;
    return {
      id: e.id, key: e.key, data: e.data, pictures, images, bytes: e.bytes, from,
      picture: (name) => pictures.find((p) => p.name === name)?.image ?? null,
    };
  }

  private use(e: Entry<D>) {
    e.lastUsed = this.clock();
    const m = this.stored?.get(e.id);
    if (m) {
      m.lastUsed = e.lastUsed;
      if (!this.touched.has(e.id)) {
        this.touched.add(e.id);
        this.queue(async (b) => { await b.touch(m); });
      }
    }
  }

  private pinned(id: string) { return (this.pins.get(id) ?? 0) > 0; }

  peek(key: KeepKey): KeptSet<D> | null {
    const e = this.mem.get(keepId(key));
    if (!e) return null;
    this.use(e);
    this.counts.fromMemory++;
    return this.view(e, 'memory');
  }

  get(key: KeepKey): Promise<KeptSet<D> | null> { return this.lookup(key, null); }

  getOrMake(key: KeepKey, make: () => Promise<MadeSet<D>>): Promise<KeptSet<D>> {
    return this.lookup(key, make) as Promise<KeptSet<D>>;
  }

  private async lookup(key: KeepKey, make: (() => Promise<MadeSet<D>>) | null): Promise<KeptSet<D> | null> {
    const id = keepId(key);
    for (;;) {
      const m = this.mem.get(id);
      if (m) { this.use(m); this.counts.fromMemory++; return this.view(m, 'memory'); }
      const running = this.inflight.get(id);
      if (running) {
        this.counts.shared++;
        const e = await running;          // a rejected make reaches every waiter here
        if (e) return this.view(e, e.origin);
        if (!make) return null;
        continue;                          // a plain get found nothing: this caller makes it
      }
      const job = this.fetchOrMake(id, key, make);
      this.inflight.set(id, job);
      try {
        const e = await job;
        return e ? this.view(e, e.origin) : null;
      } finally {
        if (this.inflight.get(id) === job) this.inflight.delete(id);
      }
    }
  }

  private async fetchOrMake(id: string, key: KeepKey, make: (() => Promise<MadeSet<D>>) | null): Promise<Entry<D> | null> {
    if (this.stored?.has(id)) {
      const e = await this.load(id);
      if (e) { this.counts.fromStore++; return e; }
    }
    if (!make) return null;
    const made = await make();
    const pictures: KeptPicture[] = [];
    for (const p of made.pictures) {
      const image = p.image ?? (p.blob ? await this.codec.decode(p.blob, p.width, p.height) : null);
      if (!image) throw new Error(`picture ${p.name} has neither an image nor a blob`);
      pictures.push({ name: p.name, width: p.width, height: p.height, image });
    }
    this.counts.made++;
    const e = this.enter(id, key, made.data, pictures, 'made');
    this.scheduleWrite(e, made.pictures);
    return e;
  }

  private enter(id: string, key: KeepKey, data: D, pictures: KeptPicture[], origin: Entry<D>['origin']): Entry<D> {
    const e: Entry<D> = { id, key, data, pictures, bytes: pictures.reduce((n, p) => n + pictureBytes(p), 0), lastUsed: 0, origin };
    this.mem.set(id, e);
    this.use(e);
    this.trimMemory();
    return e;
  }

  private async load(id: string): Promise<Entry<D> | null> {
    const b = this.backend, meta = this.stored?.get(id);
    if (!b || !meta) return null;
    let rec;
    try {
      rec = await b.read(id);
    } catch (err) {
      this.lose(words.read(err));
      return null;
    }
    if (!rec || rec.blobs.length !== meta.pictures.length) {
      this.forget([id]);
      return null;
    }
    const pictures: KeptPicture[] = [];
    try {
      for (let i = 0; i < meta.pictures.length; i++) {
        const p = meta.pictures[i];
        pictures.push({ name: p.name, width: p.width, height: p.height, image: await this.codec.decode(blobOf(rec.blobs[i]), p.width, p.height) });
      }
    } catch {
      this.forget([id]);   // a damaged set: drop it and make it again
      return null;
    }
    return this.enter(id, meta.key, rec.data as D, pictures, 'store');
  }

  /** Drop sets from the store (not from memory). */
  private forget(ids: string[]) {
    for (const id of ids) this.stored?.delete(id);
    this.queue(async (b) => { await b.remove(ids); });
  }

  /** Runs store work one job at a time, after the caller has its answer. A failure makes this a memory store. */
  private queue(job: (b: KeepBackend) => Promise<void>) {
    this.chain = this.chain.then(async () => {
      const b = this.backend;
      if (!b) return;
      try { await job(b); } catch (err) {
        this.counts.writeErrors++;
        if (this.backend === b) this.lose(words.write(err));
      }
    });
  }

  private scheduleWrite(e: Entry<D>, given: KeepPicture[]) {
    if (!this.backend) return;
    this.chain = this.chain.then(async () => {
      if (!this.backend || !this.stored) return;
      let blobs: Blob[];
      try {
        blobs = [];
        for (const p of given) blobs.push(p.blob ?? await this.codec.encode(p.image!, p.width, p.height));
      } catch {
        this.counts.writeErrors++;      // this picture cannot be encoded: it stays in memory only
        return;
      }
      const pictures: StoredPicture[] = given.map((p, i) => ({ name: p.name, width: p.width, height: p.height, type: blobs[i].type, bytes: blobs[i].size }));
      const meta: StoredMeta = {
        id: e.id, key: e.key, version: String(e.key.version), pictures,
        blobBytes: pictures.reduce((n, p) => n + p.bytes, 0), dataBytes: dataBytes(e.data), lastUsed: e.lastUsed,
      };
      if (meta.blobBytes > this.storeLimit) return;   // larger than the whole store: memory only
      const set = { id: e.id, data: e.data, blobs };
      const b = this.backend;
      try {
        await this.makeRoom(meta.blobBytes, e.id);
        await b.write(meta, set);
      } catch (err) {
        if (!isQuota(err) || this.backend !== b) {
          this.counts.writeErrors++;
          if (this.backend === b) this.lose(words.write(err));
          return;
        }
        // the browser's quota is below our limit: give back half of what we hold and try once more
        try {
          await this.makeRoom(meta.blobBytes, e.id, this.storedBytes() / 2);
          await b.write(meta, set);
        } catch (err2) {
          this.counts.writeErrors++;
          if (this.backend === b) this.lose(words.write(err2));
          return;
        }
      }
      this.stored?.set(e.id, meta);
      this.touched.add(e.id);
    });
  }

  private storedBytes(): number {
    let n = 0;
    for (const m of this.stored?.values() ?? []) n += m.blobBytes;
    return n;
  }

  /** Remove least recently used unpinned sets from the store until `incoming` more bytes fit under `limit`. */
  private async makeRoom(incoming: number, keepId_: string | null, limit = this.storeLimit) {
    const b = this.backend, stored = this.stored;
    if (!b || !stored) return;
    let total = this.storedBytes() - (keepId_ ? stored.get(keepId_)?.blobBytes ?? 0 : 0);
    if (total + incoming <= limit) return;
    const order = [...stored.values()].filter((m) => m.id !== keepId_ && !this.pinned(m.id)).sort((a, c) => a.lastUsed - c.lastUsed);
    const drop: string[] = [];
    for (const m of order) {
      if (total + incoming <= limit) break;
      drop.push(m.id);
      total -= m.blobBytes;
    }
    if (!drop.length) return;
    await b.remove(drop);
    for (const id of drop) stored.delete(id);
    this.counts.dropped += drop.length;
  }

  private trimMemory() {
    let total = 0;
    for (const e of this.mem.values()) total += e.bytes;
    if (total <= this.memoryLimit) return;
    const order = [...this.mem.values()].filter((e) => !this.pinned(e.id)).sort((a, c) => a.lastUsed - c.lastUsed);
    for (const e of order) {
      if (total <= this.memoryLimit) break;
      this.mem.delete(e.id);
      total -= e.bytes;
      this.counts.dropped++;
    }
  }

  pin(key: KeepKey): () => void {
    const id = keepId(key);
    this.pins.set(id, (this.pins.get(id) ?? 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const n = (this.pins.get(id) ?? 1) - 1;
      if (n > 0) this.pins.set(id, n); else this.pins.delete(id);
      this.trimMemory();
      this.queue(async () => { await this.makeRoom(0, null); });
    };
  }

  setLimits(limits: { memoryBytes?: number; storeBytes?: number }) {
    if (limits.memoryBytes !== undefined) this.memoryLimit = limits.memoryBytes;
    if (limits.storeBytes !== undefined) this.storeLimit = limits.storeBytes;
    this.trimMemory();
    this.queue(async () => { await this.makeRoom(0, null); });
  }

  async clear() {
    await this.chain;
    for (const id of [...this.mem.keys()]) if (!this.pinned(id)) this.mem.delete(id);
    if (this.stored) {
      this.stored.clear();
      this.queue(async (b) => { await b.clear(); });
    }
    this.touched.clear();
    await this.chain;
  }

  async clearOlder(version: string | number): Promise<number> {
    await this.chain;
    const v = String(version);
    const dropped = new Set<string>();
    for (const e of [...this.mem.values()]) {
      if (String(e.key.version) !== v && !this.pinned(e.id)) { this.mem.delete(e.id); dropped.add(e.id); }
    }
    const old = [...(this.stored?.values() ?? [])].filter((m) => m.version !== v).map((m) => m.id);
    for (const id of old) dropped.add(id);
    if (old.length) this.forget(old);
    await this.chain;
    return dropped.size;
  }

  summary(): KeepSummary {
    let bytes = 0, pictures = 0, pinnedSets = 0, pinnedBytes = 0;
    for (const e of this.mem.values()) {
      bytes += e.bytes; pictures += e.pictures.length;
      if (this.pinned(e.id)) { pinnedSets++; pinnedBytes += e.bytes; }
    }
    let store: KeepSummary['store'] = null;
    if (this.stored) {
      let blobBytes = 0, dBytes = 0;
      for (const m of this.stored.values()) { blobBytes += m.blobBytes; dBytes += m.dataBytes; }
      store = { sets: this.stored.size, blobBytes, dataBytes: dBytes, limit: this.storeLimit };
    }
    return {
      mode: this.mode, why: this.why,
      memory: { sets: this.mem.size, pictures, bytes, limit: this.memoryLimit, pinnedSets, pinnedBytes },
      store, counts: { ...this.counts },
    };
  }

  flushed(): Promise<void> {
    // a job may queue more jobs (a quota retry): wait until the chain stops growing
    const c = this.chain;
    return c.then(() => (this.chain === c ? undefined : this.flushed()));
  }

  close() {
    const b = this.backend;
    this.backend = null;
    this.stored = null;
    if (b) b.close();
  }
}

/** Opens the store. Never rejects: without a usable IndexedDB it is a memory store and says why. */
export async function openKeep<D>(o: KeepOptions = {}): Promise<Keep<D>> {
  const k = new KeepImpl<D>(o);
  let factory: IDBFactory | null = null;
  if (o.indexedDB !== undefined) factory = o.indexedDB;
  else {
    try { factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB ?? null; } catch (e) { k.why = words.open(e); return k; }
  }
  if (!factory) return k;
  let backend: KeepBackend | null = null;
  try {
    backend = await openIdb(factory, o.name ?? DEFAULT_DB_NAME, o.openTimeoutMs ?? 2000, (w) => k.lose(words.lost(w)));
    let metas = await backend.list();
    if (o.version !== undefined) {
      const v = String(o.version);
      const old = metas.filter((m) => m.version !== v).map((m) => m.id);
      if (old.length) {
        await backend.remove(old);
        metas = metas.filter((m) => m.version === v);
      }
    }
    k.attach(backend, metas);
  } catch (e) {
    if (backend) backend.close();
    k.why = words.open(e);
  }
  return k;
}
