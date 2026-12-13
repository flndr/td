// KEEP: the store of tower pictures made on the device (src/rpg/live/keep). A fake IndexedDB of our own, with
// faults that can be switched on at any moment, stands in for the browser's store.
import { describe, expect, test } from 'bun:test';
import { boardKey, keepId, openKeep, portraitKey, type Keep, type KeepCodec, type KeepKey, type MadeSet } from '../src/rpg/live/keep';

// ---------------------------------------------------------------- a small fake IndexedDB

class DomError extends Error {
  constructor(name: string, message = '') { super(message); this.name = name; }
}

interface Faults {
  /** open() throws at once */
  openThrows?: Error;
  /** open() fires onerror */
  openError?: Error;
  /** open() never answers */
  openHangs?: boolean;
  /** a write (put/delete/clear) fails: return the error to fail with, or null */
  write?: (store: string, op: string, value: unknown) => Error | null;
  /** a read (get/getAll) fails */
  read?: (store: string, op: string) => Error | null;
}

type Rec = Record<string, unknown>;

class FakeReq<T = unknown> {
  result: T | undefined = undefined;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
  onblocked: (() => void) | null = null;
}

class FakeDb {
  onversionchange: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  constructor(public stores: Map<string, Map<string, Rec>>, public keyPaths: Map<string, string>, public faults: Faults) {}
  objectStoreNames = { contains: (n: string) => this.stores.has(n) };
  createObjectStore(n: string, o: { keyPath: string }) { this.stores.set(n, new Map()); this.keyPaths.set(n, o.keyPath); }
  close() { this.closed = true; }
  transaction(names: string[], mode: string) {
    if (this.closed) throw new DomError('InvalidStateError', 'the database is closed');
    return new FakeTx(this, names, mode);
  }
}

class FakeTx {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  error: Error | null = null;
  private ops: { store: string; op: string; arg: unknown; req: FakeReq }[] = [];
  constructor(private db: FakeDb, private names: string[], private mode: string) {
    setTimeout(() => this.run(), 0);
  }
  objectStore(n: string) {
    if (!this.names.includes(n)) throw new DomError('NotFoundError');
    const add = (op: string, arg?: unknown) => {
      if (op !== 'get' && op !== 'getAll' && this.mode !== 'readwrite') throw new DomError('ReadOnlyError');
      const req = new FakeReq(); this.ops.push({ store: n, op, arg, req }); return req;
    };
    return {
      put: (v: unknown) => add('put', v), delete: (k: string) => add('delete', k), clear: () => add('clear'),
      get: (k: string) => add('get', k), getAll: () => add('getAll'),
    };
  }
  private run() {
    // stage on copies, commit only if every op succeeds
    const staged = new Map<string, Map<string, Rec>>();
    for (const n of this.names) staged.set(n, new Map(this.db.stores.get(n)));
    try {
      for (const o of this.ops) {
        const s = staged.get(o.store)!;
        const f = o.op === 'get' || o.op === 'getAll' ? this.db.faults.read?.(o.store, o.op) : this.db.faults.write?.(o.store, o.op, o.arg);
        if (f) { o.req.error = f; throw f; }
        if (o.op === 'put') {
          const v = structuredClone(o.arg) as Rec;
          s.set(String(v[this.db.keyPaths.get(o.store)!]), v);
        } else if (o.op === 'delete') s.delete(String(o.arg));
        else if (o.op === 'clear') s.clear();
        else if (o.op === 'get') { const v = s.get(String(o.arg)); o.req.result = v === undefined ? undefined : structuredClone(v); }
        else if (o.op === 'getAll') o.req.result = [...s.values()].map((v) => structuredClone(v));
        o.req.onsuccess?.();
      }
    } catch (e) {
      this.error = e as Error;
      for (const o of this.ops) if (o.req.error) o.req.onerror?.();
      this.onerror?.();
      this.onabort?.();
      return;
    }
    for (const [n, s] of staged) this.db.stores.set(n, s);
    this.oncomplete?.();
  }
}

class FakeIdb {
  dbs = new Map<string, { stores: Map<string, Map<string, Rec>>; keyPaths: Map<string, string>; version: number }>();
  faults: Faults = {};
  opened: FakeDb[] = [];
  open(name: string, version: number) {
    if (this.faults.openThrows) throw this.faults.openThrows;
    const req = new FakeReq<FakeDb>();
    setTimeout(() => {
      if (this.faults.openHangs) return;
      if (this.faults.openError) { req.error = this.faults.openError; req.onerror?.(); return; }
      let d = this.dbs.get(name);
      const fresh = !d;
      if (!d) { d = { stores: new Map(), keyPaths: new Map(), version: 0 }; this.dbs.set(name, d); }
      const db = new FakeDb(d.stores, d.keyPaths, this.faults);
      this.opened.push(db);
      req.result = db;
      if (fresh || d.version < version) { d.version = version; req.onupgradeneeded?.(); }
      req.onsuccess?.();
    }, 0);
    return req;
  }
  count(store: string, name = 'bfg-live-towers') { return this.dbs.get(name)?.stores.get(store)?.size ?? 0; }
  asFactory() { return this as unknown as IDBFactory; }
}

// ---------------------------------------------------------------- fake pictures and sets

interface FakeImage { fake: string; width: number; height: number }
const img = (fake: string, width: number, height: number) => ({ fake, width, height }) as unknown as CanvasImageSource;
const tagOf = (i: CanvasImageSource) => (i as unknown as FakeImage).fake;

function fakeCodec() {
  const calls = { encode: 0, decode: 0 };
  const c: KeepCodec & { calls: typeof calls; failEncode: boolean; failDecode: boolean } = {
    calls, failEncode: false, failDecode: false,
    async encode(image) {
      calls.encode++;
      if (c.failEncode) throw new Error('cannot encode');
      // a blob whose content names the picture; its size is the tag's length plus padding to vary sizes
      return new Blob([`${tagOf(image)}#${'x'.repeat(10)}`], { type: 'image/png' });
    },
    async decode(blob, width, height) {
      calls.decode++;
      const t = await blob.text();
      if (c.failDecode || !t.includes('#')) throw new DomError('InvalidStateError', 'cannot decode');
      return img(t.split('#')[0], width, height);
    },
  };
  return c;
}

interface Data { combo: string; muzzles: number[][] }
const key = (o: Partial<KeepKey> = {}): KeepKey => ({
  weapon: 'gunner', spec: 'plain', secondary: null, kind: 'board', ppt: 120, facings: 16,
  quality: { samples: 2, glow: true }, version: 1, ...o,
});
/** A set of two pictures: w x h each (memory 2 x w x h x 4 bytes). */
function made(tag: string, w = 10, h = 10): MadeSet<Data> {
  return {
    data: { combo: tag, muzzles: [[1, 2], [3, 4]] },
    pictures: [{ name: `${tag}.head`, width: w, height: h, image: img(`${tag}.head`, w, h) }, { name: `${tag}.shadow`, width: w, height: h, image: img(`${tag}.shadow`, w, h) }],
  };
}
function maker(tag: string, w = 10, h = 10) {
  const m = { calls: 0, make: async () => { m.calls++; await new Promise((r) => setTimeout(r, 5)); return made(tag, w, h); } };
  return m;
}
const blobLen = (tag: string, n: string) => new TextEncoder().encode(`${tag}.${n}#${'x'.repeat(10)}`).length;
const setBlobBytes = (tag: string) => blobLen(tag, 'head') + blobLen(tag, 'shadow');

function clock() { let t = 1000; return () => ++t; }

async function visit(idb: FakeIdb | null, o: Parameters<typeof openKeep>[0] = {}) {
  const codec = fakeCodec();
  const keep = await openKeep<Data>({ indexedDB: idb ? idb.asFactory() : null, codec, now: clock(), openTimeoutMs: 100, ...o });
  return { keep, codec };
}

// ---------------------------------------------------------------- tests

describe('the key', () => {
  test('is the same for the same picture, whatever the order of the quality options', () => {
    expect(keepId(key({ quality: { a: 1, b: true, c: 'x' } }))).toBe(keepId(key({ quality: { c: 'x', b: true, a: 1 } })));
  });
  test('differs by every part', () => {
    const base = keepId(key());
    const parts: Partial<KeepKey>[] = [
      { weapon: 'cannon' }, { spec: 'rapid' }, { secondary: 'arc' }, { kind: 'portrait' }, { ppt: 132 },
      { facings: 32 }, { quality: { samples: 1, glow: true } }, { quality: { samples: 2, glow: false } }, { version: 2 },
    ];
    const ids = parts.map((p) => keepId(key(p)));
    for (const id of ids) expect(id).not.toBe(base);
    expect(new Set(ids).size).toBe(ids.length);
  });
  test('boardKey and portraitKey take a full quality object and drop nothing that matters', () => {
    const combo = { weapon: 'gunner', spec: 'heavy', secondary: 'plasma' };
    const q = { samples: 2, lights: 1, glow: true, layerShadows: true, rim: true, detail: false, shadowMap: 1024 };
    const b = boardKey(combo, { ppt: 120, facings: 32, quality: q, version: 3 });
    expect(b).toEqual({ ...combo, kind: 'board', ppt: 120, facings: 32, quality: q, version: 3 });
    const p = portraitKey(combo, { size: 512, quality: q, version: 3 });
    expect(p.kind).toBe('portrait'); expect(p.ppt).toBe(512); expect(p.facings).toBe(1);
    expect(keepId(b)).not.toBe(keepId(p));
  });
});

describe('memory first', () => {
  test('a set made in this visit is returned at once and never made again', async () => {
    const { keep } = await visit(null);
    const m = maker('a');
    const first = await keep.getOrMake(key(), m.make);
    expect(first.from).toBe('made');
    expect(first.data.combo).toBe('a');
    expect(tagOf(first.picture('a.head')!)).toBe('a.head');
    expect(Object.keys(first.images)).toEqual(['a.head', 'a.shadow']);
    const again = await keep.getOrMake(key(), m.make);
    expect(again.from).toBe('memory');
    expect(keep.peek(key())?.from).toBe('memory');
    expect((await keep.get(key()))?.from).toBe('memory');
    expect(m.calls).toBe(1);
    expect(keep.peek(key({ version: 2 }))).toBeNull();
    expect(await keep.get(key({ version: 2 }))).toBeNull();
  });
});

describe('the browser\'s store', () => {
  test('a set kept in one visit is read back in the next without making it', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    expect(v1.keep.mode).toBe('store');
    expect(v1.keep.why).toBeNull();
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    expect(idb.count('sets')).toBe(1);
    v1.keep.close();

    const v2 = await visit(idb);
    expect(v2.keep.summary().store?.sets).toBe(1);
    expect(v2.keep.peek(key())).toBeNull();          // not decoded until asked for
    const m = maker('a');
    const s = await v2.keep.getOrMake(key(), m.make);
    expect(m.calls).toBe(0);
    expect(s.from).toBe('store');
    expect(s.data).toEqual({ combo: 'a', muzzles: [[1, 2], [3, 4]] });
    expect(s.pictures.map((p) => [p.name, p.width, p.height, tagOf(p.image)])).toEqual([['a.head', 10, 10, 'a.head'], ['a.shadow', 10, 10, 'a.shadow']]);
    expect((await v2.keep.getOrMake(key(), m.make)).from).toBe('memory');
    expect(v2.keep.summary().counts).toMatchObject({ made: 0, fromStore: 1, fromMemory: 1 });
  });

  test('pictures given as blobs are kept as they are and decoded for drawing', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    const blob = new Blob(['blobbed#yyyy'], { type: 'image/png' });
    const s = await v1.keep.getOrMake(key(), async () => ({ data: { combo: 'b', muzzles: [] }, pictures: [{ name: 'p', width: 4, height: 2, blob }] }));
    expect(tagOf(s.picture('p')!)).toBe('blobbed');
    await v1.keep.flushed();
    expect(v1.codec.calls.encode).toBe(0);
    expect(v1.keep.summary().store?.blobBytes).toBe(blob.size);
    const v2 = await visit(idb);
    expect(tagOf((await v2.keep.get(key()))!.picture('p')!)).toBe('blobbed');
  });

  test('a browser that cannot keep blobs keeps their bytes', async () => {
    const idb = new FakeIdb();
    idb.faults.write = (store, op, v) => (store === 'sets' && op === 'put' && (v as { blobs: unknown[] }).blobs.some((b) => b instanceof Blob) ? new DomError('DataCloneError') : null);
    const v1 = await visit(idb);
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    expect(v1.keep.mode).toBe('store');
    idb.faults = {};
    const v2 = await visit(idb);
    const s = await v2.keep.get(key());
    expect(s?.from).toBe('store');
    expect(tagOf(s!.picture('a.shadow')!)).toBe('a.shadow');
  });

  test('a damaged set in the store is dropped and made again', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    const v2 = await visit(idb);
    v2.codec.failDecode = true;
    const m = maker('a');
    const s = await v2.keep.getOrMake(key(), async () => { v2.codec.failDecode = false; return m.make(); });
    expect(s.from).toBe('made');
    expect(m.calls).toBe(1);
    expect(v2.keep.mode).toBe('store');
  });

  test('a picture that cannot be encoded stays in memory only; the store keeps working', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    v1.codec.failEncode = true;
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    v1.codec.failEncode = false;
    await v1.keep.getOrMake(key({ spec: 'rapid' }), maker('b').make);
    await v1.keep.flushed();
    expect(v1.keep.mode).toBe('store');
    expect(v1.keep.summary().store?.sets).toBe(1);
    expect(v1.keep.summary().memory.sets).toBe(2);
    expect(v1.keep.summary().counts.writeErrors).toBe(1);
  });
});

describe('without the browser\'s store', () => {
  async function works(keep: Keep<Data>) {
    expect(keep.mode).toBe('memory');
    expect(keep.why).toMatch(/last only for this visit/);
    const m = maker('a');
    expect((await keep.getOrMake(key(), m.make)).from).toBe('made');
    expect((await keep.getOrMake(key(), m.make)).from).toBe('memory');
    await keep.flushed();
    expect(m.calls).toBe(1);
    expect(keep.summary().store).toBeNull();
    expect(keep.summary().memory.bytes).toBe(2 * 10 * 10 * 4);
  }
  test('no IndexedDB at all', async () => {
    const { keep } = await visit(null);
    expect(keep.why).toMatch(/no IndexedDB/);
    await works(keep);
  });
  test('indexedDB not given by the page (globalThis has none)', async () => {
    const keep = await openKeep<Data>({ codec: fakeCodec() });
    await works(keep);
  });
  test('open throws (a sandboxed frame)', async () => {
    const idb = new FakeIdb(); idb.faults.openThrows = new DomError('SecurityError', 'access denied');
    const { keep } = await visit(idb);
    expect(keep.why).toContain('SecurityError');
    await works(keep);
  });
  test('open fails', async () => {
    const idb = new FakeIdb(); idb.faults.openError = new DomError('UnknownError');
    const { keep } = await visit(idb);
    expect(keep.why).toContain('UnknownError');
    await works(keep);
  });
  test('open never answers', async () => {
    const idb = new FakeIdb(); idb.faults.openHangs = true;
    const { keep } = await visit(idb);
    expect(keep.why).toContain('no answer');
    await works(keep);
  });
  test('opens but cannot write (a private window)', async () => {
    const idb = new FakeIdb(); idb.faults.write = () => new DomError('InvalidStateError', 'private');
    const { keep } = await visit(idb);
    expect(keep.why).toContain('InvalidStateError');
    await works(keep);
  });
  test('opens but cannot read the list', async () => {
    const idb = new FakeIdb(); idb.faults.read = () => new DomError('UnknownError', 'read');
    const { keep } = await visit(idb);
    await works(keep);
  });
});

describe('the store failing in the middle', () => {
  test('a write fails: it becomes a memory store, says so, and keeps everything it has', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    await keep.getOrMake(key(), maker('a').make);
    await keep.flushed();
    idb.faults.write = () => new DomError('UnknownError', 'disk gone');
    await keep.getOrMake(key({ spec: 'rapid' }), maker('b').make);
    await keep.flushed();
    expect(keep.mode).toBe('memory');
    expect(keep.why).toContain('failed while writing');
    expect(keep.why).toContain('UnknownError');
    expect(keep.summary().counts.writeErrors).toBe(1);
    expect(keep.summary().store).toBeNull();
    expect((await keep.get(key()))?.from).toBe('memory');
    expect((await keep.get(key({ spec: 'rapid' })))?.from).toBe('memory');
    const m = maker('c');
    expect((await keep.getOrMake(key({ spec: 'heavy' }), m.make)).from).toBe('made');
    await keep.flushed();
    expect(m.calls).toBe(1);
  });

  test('a read fails: it becomes a memory store and makes the set', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    const v2 = await visit(idb);
    idb.faults.read = () => new DomError('UnknownError', 'read');
    const m = maker('a');
    const s = await v2.keep.getOrMake(key(), m.make);
    expect(s.from).toBe('made');
    expect(m.calls).toBe(1);
    expect(v2.keep.mode).toBe('memory');
    expect(v2.keep.why).toContain('failed while reading');
  });

  test('the database is closed under it (another tab, the browser)', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    idb.opened[idb.opened.length - 1].close();
    await keep.getOrMake(key(), maker('a').make);
    await keep.flushed();
    expect(keep.mode).toBe('memory');
    expect((await keep.get(key()))?.from).toBe('memory');
  });

  test('the browser\'s quota runs out once: older sets give way and the write is tried again', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    for (const s of ['plain', 'rapid', 'heavy']) { await keep.getOrMake(key({ spec: s }), maker(s).make); }
    await keep.flushed();
    let failed = 0;
    idb.faults.write = (store, op) => (store === 'sets' && op === 'put' && failed++ === 0 ? new DomError('QuotaExceededError') : null);
    await keep.getOrMake(key({ spec: 'precision' }), maker('precision').make);
    await keep.flushed();
    expect(keep.mode).toBe('store');
    const sum = keep.summary();
    expect(sum.store!.sets).toBeLessThan(4);
    expect(idb.count('sets')).toBe(sum.store!.sets);
    expect(sum.counts.dropped).toBeGreaterThan(0);
    // the oldest went first
    const v2 = await visit(idb);
    expect(await v2.keep.get(key({ spec: 'plain' }))).toBeNull();
    expect((await v2.keep.get(key({ spec: 'precision' })))?.from).toBe('store');
  });

  test('the quota keeps failing: a memory store', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    idb.faults.write = (store, op) => (store === 'sets' && op === 'put' ? new DomError('QuotaExceededError') : null);
    await keep.getOrMake(key(), maker('a').make);
    await keep.flushed();
    expect(keep.mode).toBe('memory');
    expect(keep.why).toContain('QuotaExceededError');
  });
});

describe('the bytes, counted exactly', () => {
  test('memory: width x height x 4 for each picture; store: the blobs\' sizes and the data as JSON', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    const a = await keep.getOrMake(key(), maker('a', 30, 20).make);
    expect(a.bytes).toBe(2 * 30 * 20 * 4);
    await keep.getOrMake(key({ kind: 'portrait', facings: 1, ppt: 512 }), maker('pp', 7, 9).make);
    await keep.flushed();
    const s = keep.summary();
    expect(s.memory).toMatchObject({ sets: 2, pictures: 4, bytes: 2 * 30 * 20 * 4 + 2 * 7 * 9 * 4, pinnedSets: 0, pinnedBytes: 0 });
    expect(s.store!.sets).toBe(2);
    expect(s.store!.blobBytes).toBe(setBlobBytes('a') + setBlobBytes('pp'));
    const json = (t: string) => new TextEncoder().encode(JSON.stringify({ combo: t, muzzles: [[1, 2], [3, 4]] })).length;
    expect(s.store!.dataBytes).toBe(json('a') + json('pp'));
    // read back in a new visit: the same counts
    const v2 = await visit(idb);
    expect(v2.keep.summary().store).toMatchObject({ sets: 2, blobBytes: s.store!.blobBytes, dataBytes: s.store!.dataBytes });
    expect(v2.keep.summary().memory.bytes).toBe(0);
    await v2.keep.get(key());
    expect(v2.keep.summary().memory.bytes).toBe(2 * 30 * 20 * 4);
  });
});

describe('limits: least recently used leaves first, pinned sets never', () => {
  const setBytes = 2 * 10 * 10 * 4;   // 800

  test('memory', async () => {
    const { keep } = await visit(null, { memoryBytes: 2 * setBytes });
    await keep.getOrMake(key({ spec: 'a' }), maker('a').make);
    await keep.getOrMake(key({ spec: 'b' }), maker('b').make);
    keep.peek(key({ spec: 'a' }));   // a used last
    await keep.getOrMake(key({ spec: 'c' }), maker('c').make);
    expect(keep.peek(key({ spec: 'a' }))).not.toBeNull();
    expect(keep.peek(key({ spec: 'b' }))).toBeNull();
    expect(keep.peek(key({ spec: 'c' }))).not.toBeNull();
    expect(keep.summary().memory.bytes).toBe(2 * setBytes);
    expect(keep.summary().counts.dropped).toBe(1);
  });

  test('pinned sets stay over the limit, and leave when released', async () => {
    const { keep } = await visit(null, { memoryBytes: setBytes });
    const releaseA = keep.pin(key({ spec: 'a' }));          // pinned before it exists
    await keep.getOrMake(key({ spec: 'a' }), maker('a').make);
    const releaseB = keep.pin(key({ spec: 'b' }));
    const releaseB2 = keep.pin(key({ spec: 'b' }));
    await keep.getOrMake(key({ spec: 'b' }), maker('b').make);
    await keep.getOrMake(key({ spec: 'c' }), maker('c').make);   // over the limit: c, the only unpinned, leaves
    expect(keep.summary().memory).toMatchObject({ sets: 2, pinnedSets: 2, pinnedBytes: 2 * setBytes, bytes: 2 * setBytes });
    expect(keep.peek(key({ spec: 'c' }))).toBeNull();
    releaseB(); releaseB(); // a second release of the same pin does nothing
    expect(keep.peek(key({ spec: 'b' }))).not.toBeNull();   // still pinned once
    releaseB2();
    expect(keep.summary().memory.sets).toBe(1);             // b left: over the limit with a pinned
    expect(keep.peek(key({ spec: 'a' }))).not.toBeNull();
    releaseA();
    expect(keep.summary().memory.sets).toBe(1);             // a alone fits
    keep.setLimits({ memoryBytes: 0 });
    expect(keep.summary().memory.sets).toBe(0);
  });

  test('the browser\'s store', async () => {
    const idb = new FakeIdb();
    const one = setBlobBytes('a');
    const { keep } = await visit(idb, { storeBytes: 2 * one });
    const release = keep.pin(key({ spec: 'a' }));
    await keep.getOrMake(key({ spec: 'a' }), maker('a').make);
    await keep.getOrMake(key({ spec: 'b' }), maker('b').make);
    await keep.getOrMake(key({ spec: 'c' }), maker('c').make);   // b leaves the store: a is pinned
    await keep.flushed();
    expect(keep.summary().store).toMatchObject({ sets: 2, blobBytes: 2 * one });
    let v2 = await visit(idb);
    expect(await v2.keep.get(key({ spec: 'b' }))).toBeNull();
    expect((await v2.keep.get(key({ spec: 'a' })))?.from).toBe('store');
    expect((await v2.keep.get(key({ spec: 'c' })))?.from).toBe('store');
    release();
    keep.setLimits({ storeBytes: one });
    await keep.flushed();
    expect(keep.summary().store!.sets).toBe(1);
    v2 = await visit(idb);
    expect(await v2.keep.get(key({ spec: 'a' }))).toBeNull();      // a was used least recently
    // a set larger than the whole store is kept in memory only
    keep.setLimits({ storeBytes: 1 });
    await keep.getOrMake(key({ spec: 'd' }), maker('d').make);
    await keep.flushed();
    expect(keep.mode).toBe('store');
    expect(keep.summary().store!.sets).toBe(0);
  });

  test('use in a later visit counts: the store\'s order survives a reload', async () => {
    const idb = new FakeIdb();
    let t = 0;
    const now = () => ++t;
    const v1 = await visit(idb, { now });
    await v1.keep.getOrMake(key({ spec: 'a' }), maker('a').make);
    await v1.keep.getOrMake(key({ spec: 'b' }), maker('b').make);
    await v1.keep.flushed();
    const v2 = await visit(idb, { now });
    await v2.keep.get(key({ spec: 'a' }));   // a is now the most recent
    await v2.keep.flushed();
    const v3 = await visit(idb, { now, storeBytes: setBlobBytes('a') });
    v3.keep.setLimits({});
    await v3.keep.flushed();
    const v4 = await visit(idb, { now });
    expect(await v4.keep.get(key({ spec: 'b' }))).toBeNull();
    expect((await v4.keep.get(key({ spec: 'a' })))?.from).toBe('store');
  });
});

describe('never rendering twice', () => {
  test('two callers at once share one make', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    const m = maker('a');
    const [x, y, z] = await Promise.all([keep.getOrMake(key(), m.make), keep.getOrMake(key(), m.make), keep.get(key())]);
    expect(m.calls).toBe(1);
    expect(x.data).toBe(y.data);
    expect(z?.data).toBe(x.data);
    expect([x.from, y.from, z?.from]).toEqual(['made', 'made', 'made']);
    expect(keep.summary().counts).toMatchObject({ made: 1, shared: 2 });
    await keep.flushed();
    expect(idb.count('sets')).toBe(1);
  });

  test('two callers at once share one read from the store', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    await v1.keep.getOrMake(key(), maker('a').make);
    await v1.keep.flushed();
    const v2 = await visit(idb);
    const m = maker('a');
    const [x, y] = await Promise.all([v2.keep.getOrMake(key(), m.make), v2.keep.get(key())]);
    expect(m.calls).toBe(0);
    expect(x.from).toBe('store'); expect(y?.from).toBe('store');
    expect(v2.codec.calls.decode).toBe(2);   // two pictures, decoded once
  });

  test('a get that finds nothing does not stop a make waiting behind it', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    const m = maker('a');
    const [g, s] = await Promise.all([keep.get(key()), keep.getOrMake(key(), m.make)]);
    expect(g).toBeNull();
    expect(s.from).toBe('made');
    expect(m.calls).toBe(1);
  });

  test('a make that fails reaches every caller, keeps nothing, and the next ask makes again', async () => {
    const { keep } = await visit(new FakeIdb());
    let calls = 0;
    const bad = async (): Promise<MadeSet<Data>> => { calls++; await new Promise((r) => setTimeout(r, 5)); throw new Error('lost'); };
    const r = await Promise.allSettled([keep.getOrMake(key(), bad), keep.getOrMake(key(), bad)]);
    expect(r.map((x) => x.status)).toEqual(['rejected', 'rejected']);
    expect(calls).toBe(1);
    expect(keep.peek(key())).toBeNull();
    expect(keep.summary().memory.sets).toBe(0);
    const m = maker('a');
    expect((await keep.getOrMake(key(), m.make)).from).toBe('made');
    expect(m.calls).toBe(1);
  });

  test('a picture with neither an image nor a blob is refused', async () => {
    const { keep } = await visit(null);
    await expect(keep.getOrMake(key(), async () => ({ data: { combo: 'x', muzzles: [] }, pictures: [{ name: 'p', width: 1, height: 1 }] }))).rejects.toThrow(/neither/);
    expect(keep.summary().memory.sets).toBe(0);
  });
});

describe('clearing', () => {
  test('clear() empties memory (pinned sets stay) and the store', async () => {
    const idb = new FakeIdb();
    const { keep } = await visit(idb);
    keep.pin(key({ spec: 'a' }));
    await keep.getOrMake(key({ spec: 'a' }), maker('a').make);
    await keep.getOrMake(key({ spec: 'b' }), maker('b').make);
    await keep.clear();
    expect(keep.summary().memory.sets).toBe(1);
    expect(keep.peek(key({ spec: 'a' }))).not.toBeNull();
    expect(keep.summary().store).toMatchObject({ sets: 0, blobBytes: 0, dataBytes: 0 });
    expect(idb.count('sets')).toBe(0);
    expect(idb.count('meta')).toBe(0);
    const v2 = await visit(idb);
    expect(await v2.keep.get(key({ spec: 'a' }))).toBeNull();
  });

  test('clearOlder() drops what an older renderer left; opening with a version does it too', async () => {
    const idb = new FakeIdb();
    const v1 = await visit(idb);
    await v1.keep.getOrMake(key({ version: 1, spec: 'a' }), maker('a').make);
    await v1.keep.getOrMake(key({ version: 1, spec: 'b' }), maker('b').make);
    await v1.keep.getOrMake(key({ version: 2, spec: 'a' }), maker('a2').make);
    await v1.keep.flushed();
    v1.keep.close();

    const v2 = await visit(idb);
    await v2.keep.get(key({ version: 1, spec: 'a' }));     // one old set in memory too
    expect(await v2.keep.clearOlder(2)).toBe(2);
    expect(v2.keep.peek(key({ version: 1, spec: 'a' }))).toBeNull();
    expect(v2.keep.summary().store!.sets).toBe(1);
    expect(idb.count('sets')).toBe(1);
    expect((await v2.keep.get(key({ version: 2, spec: 'a' })))?.from).toBe('store');

    // a renderer bump: opening with version 3 drops version 2 from the store at once
    const v3 = await visit(idb, { version: 3 });
    expect(v3.keep.summary().store!.sets).toBe(0);
    expect(idb.count('meta')).toBe(0);
    expect(idb.count('sets')).toBe(0);
  });
});
