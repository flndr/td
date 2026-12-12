// A stable hash (CONFIG): the same text gives the same 16 hexadecimal digits on every machine and in every browser.
// Two independent 32-bit mixes (integer arithmetic only: Math.imul), so no platform's floating point enters it.
// Not cryptographic: it tells configurations apart, it does not protect them.

/** 16 hexadecimal digits of `text`. */
export function stableHash(text: string): string {
  let h1 = 0xdeadbeef ^ text.length, h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/** A number as text the same way everywhere (the shortest form that reads back as the same number). */
export const numberText = (v: number): string => (Object.is(v, -0) ? '0' : String(v));

/** The canonical text of a set of values: one `path=value` line per path, paths sorted by code unit. */
export function canonicalValues(values: Readonly<Record<string, number>>): string {
  return Object.keys(values).sort(byCodeUnit).map((p) => `${p}=${numberText(values[p])}`).join('\n');
}

/** Sorting by UTF-16 code units: the same order on every machine (localeCompare is not). */
export const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
