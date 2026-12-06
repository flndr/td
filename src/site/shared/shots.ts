// Gameplay screenshots, if another agent has put them in src/site/assets/shots/ (WebP plus shots.json).
// Until then every lookup returns null and the pages fall back to the board images and sprites.
// Vite emits each found file as a hashed asset of the site build (no file: nothing emitted, no error).

export interface Shot {
  url: string;
  file: string;
  w: number;
  h: number;
  age?: string;
  alt: string;
}

const urls = import.meta.glob('../assets/shots/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const lists = import.meta.glob('../assets/shots/shots.json', { eager: true, import: 'default' }) as Record<string, unknown>;

function parse(): Shot[] {
  const byFile = new Map<string, string>();
  for (const [p, u] of Object.entries(urls)) byFile.set(p.slice(p.lastIndexOf('/') + 1), u);
  const meta = new Map<string, Record<string, unknown>>();
  const list = Object.values(lists)[0];
  const arr = Array.isArray(list) ? list : list && typeof list === 'object' && Array.isArray((list as { shots?: unknown }).shots) ? (list as { shots: unknown[] }).shots : [];
  for (const v of arr) {
    if (v && typeof v === 'object' && typeof (v as { file?: unknown }).file === 'string') {
      const f = (v as { file: string }).file;
      meta.set(f.slice(f.lastIndexOf('/') + 1), v as Record<string, unknown>);
    }
  }
  const out: Shot[] = [];
  for (const [file, url] of byFile) {
    const m = meta.get(file) ?? {};
    const size = m.size;
    let w = typeof m.w === 'number' ? m.w : typeof m.width === 'number' ? m.width : 0;
    let h = typeof m.h === 'number' ? m.h : typeof m.height === 'number' ? m.height : 0;
    if (Array.isArray(size) && size.length >= 2) { w = Number(size[0]) || w; h = Number(size[1]) || h; }
    else if (typeof size === 'string') { const s = /(\d+)\s*[x×]\s*(\d+)/.exec(size); if (s) { w = +s[1]; h = +s[2]; } }
    else if (size && typeof size === 'object') { const o = size as { w?: number; h?: number; width?: number; height?: number }; w = o.w ?? o.width ?? w; h = o.h ?? o.height ?? h; }
    const alt = typeof m.description === 'string' ? m.description : typeof m.alt === 'string' ? m.alt : 'A scene from the game';
    out.push({ url, file, w, h, age: typeof m.age === 'string' ? m.age : undefined, alt });
  }
  return out.sort((a, b) => a.file.localeCompare(b.file));
}

export const SHOTS: Shot[] = parse();

export function shot(file: string): Shot | null {
  return SHOTS.find((s) => s.file === file) ?? null;
}

export function shotsMatching(re: RegExp): Shot[] {
  return SHOTS.filter((s) => re.test(s.file));
}
