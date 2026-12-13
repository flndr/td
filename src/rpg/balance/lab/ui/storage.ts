// Remembering the last scenario and candidate in localStorage, where the browser allows it (owner: LAB). The page
// works the same without: every call is guarded, and a refusal or a missing store is quietly ignored.
const PREFIX = 'bfg-balance-lab:';

export function load<T>(name: string): T | null {
  try {
    const s = globalThis.localStorage?.getItem(PREFIX + name);
    return s ? (JSON.parse(s) as T) : null;
  } catch { return null; }
}

export function save(name: string, value: unknown): void {
  try { globalThis.localStorage?.setItem(PREFIX + name, JSON.stringify(value)); } catch { /* no store: nothing kept */ }
}
