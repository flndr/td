// Kept tower pictures made on the device: the shapes. Owner: KEEP. Brief: concept/docs/next/LIVE_TOWERS_BUILD.md.

/** What makes a picture the same picture. */
export interface KeepKey {
  /** 'gunner' */
  weapon: string;
  /** 'plain' | 'rapid' | 'heavy' | 'precision' */
  spec: string;
  /** null or a second weapon id */
  secondary: string | null;
  kind: 'board' | 'portrait';
  /** board: pixels a tile; portrait: the portrait's size in px */
  ppt: number;
  /** board: 16, 32 or 64; portrait: 1 */
  facings: number;
  /** The renderer's quality options; key order does not matter. */
  quality: Record<string, string | number | boolean>;
  /** The renderer's version: bumped when the pictures change. */
  version: string | number;
}

/** A picture as handed to the store: a drawable image, a blob, or both (the store makes the missing one). */
export interface KeepPicture {
  name: string;
  width: number;
  height: number;
  image?: CanvasImageSource;
  blob?: Blob;
}

/** What the caller's make function returns. D must survive structured cloning (plain data, no functions). */
export interface MadeSet<D> {
  data: D;
  pictures: KeepPicture[];
}

export interface KeptPicture {
  name: string;
  width: number;
  height: number;
  image: CanvasImageSource;
}

/** What the store gives back: every picture decoded and drawable. */
export interface KeptSet<D> {
  id: string;
  key: KeepKey;
  data: D;
  pictures: KeptPicture[];
  picture(name: string): CanvasImageSource | null;
  /** The same pictures by name (as RENDER's LiveBoardSet.images: the drawing functions' `images` argument). */
  images: Record<string, CanvasImageSource>;
  /** Decoded bytes of the pictures (width x height x 4 each). */
  bytes: number;
  /** Where this answer came from: made now, this visit's memory, or the browser's store. */
  from: 'made' | 'memory' | 'store';
}

export interface KeepCodec {
  /** Picture to blob for the browser's store. */
  encode(image: CanvasImageSource, width: number, height: number): Promise<Blob>;
  /** Blob from the browser's store to a drawable picture. */
  decode(blob: Blob, width: number, height: number): Promise<CanvasImageSource>;
}

export interface KeepOptions {
  /** IndexedDB database name, default 'bfg-live-towers'. */
  name?: string;
  /** The current renderer version: sets of any other version are dropped from the store on open. */
  version?: string | number;
  /** Limit for decoded pictures in memory (width x height x 4 each), default 96 MB. */
  memoryBytes?: number;
  /** Limit for blobs in the browser's store, default 192 MB. */
  storeBytes?: number;
  /** Default globalThis.indexedDB; null = memory only. */
  indexedDB?: IDBFactory | null;
  /** An open that never answers (some frames) counts as no store, default 2000 ms. */
  openTimeoutMs?: number;
  /** For tests: how pictures become blobs and back (default: PNG through a canvas, createImageBitmap). */
  codec?: KeepCodec;
  /** For tests: the clock (ms). */
  now?: () => number;
}

export interface KeepSummary {
  mode: 'store' | 'memory';
  why: string | null;
  memory: { sets: number; pictures: number; bytes: number; limit: number; pinnedSets: number; pinnedBytes: number };
  /** null without a store */
  store: { sets: number; blobBytes: number; dataBytes: number; limit: number } | null;
  counts: { made: number; fromMemory: number; fromStore: number; shared: number; dropped: number; writeErrors: number };
}

export interface Keep<D> {
  /** 'memory' when the browser gives no usable IndexedDB, or it failed. */
  readonly mode: 'store' | 'memory';
  /** In plain words, why it is a memory store (null in 'store' mode). */
  readonly why: string | null;
  /** Memory only, at once. */
  peek(key: KeepKey): KeptSet<D> | null;
  /** Memory, then the browser's store; never makes (waits for a make already running for this key). */
  get(key: KeepKey): Promise<KeptSet<D> | null>;
  /** Memory, then the store, then make(); two callers asking for the same key at once share one make().
   *  If make() rejects, every waiting caller gets that rejection and nothing is kept. */
  getOrMake(key: KeepKey, make: () => Promise<MadeSet<D>>): Promise<KeptSet<D>>;
  /** A set on the board: never dropped from memory or the store while pinned. Call the returned function to
   *  release (pins count; releasing twice is harmless). A key may be pinned before its set exists. */
  pin(key: KeepKey): () => void;
  /** Drops least recently used sets at once if over. */
  setLimits(limits: { memoryBytes?: number; storeBytes?: number }): void;
  /** Memory and the store, every version (pinned sets stay in memory). */
  clear(): Promise<void>;
  /** Drops every set whose key.version differs from this one, in memory (unpinned) and in the store;
   *  returns how many distinct sets were dropped. */
  clearOlder(version: string | number): Promise<number>;
  summary(): KeepSummary;
  /** Resolves when writes to the browser's store have finished. */
  flushed(): Promise<void>;
  close(): void;
}
