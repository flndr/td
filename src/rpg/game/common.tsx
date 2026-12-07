// Small pieces the game's screens share: numbers, names from the data, icons.
import type { JSX } from 'preact';
import { PATHS, type TreeId, type WeaponId } from '../contract';
import { WEAPONS } from '../data';
import { formatNumber } from '../model';

export const wname = (w: WeaponId): string => WEAPONS[w].name;
/** For the tray and the bars: a long name loses its second word ("Missile Launcher" -> "Missile"). */
export const wshort = (w: WeaponId): string => { const n = WEAPONS[w].name; return n.length > 8 ? n.split(' ')[0] : n; };
/** What the weapon does, in the data's own words. */
export const wline = (w: WeaponId): string => { const l = WEAPONS[w].line; const i = l.indexOf('. '); return i > 0 ? l.slice(0, i + 1) : l; };

/** A path's name from the data: PATHS for a primary tree, the secondary's own paths for s:<w>. */
export function pathNameOf(tree: TreeId, path: string): string | null {
  const [kind, rest] = tree.split(':');
  if (kind === 'p') return PATHS[rest as WeaponId]?.find((p) => p.id === path)?.name ?? null;
  if (kind === 's') return WEAPONS[rest as WeaponId]?.secondary.paths.find((p) => p.id === path)?.name ?? null;
  return null;
}

export const gold = (n: number): string => formatNumber(Math.floor(n));
export function big(n: number): string {
  if (n >= 1e9) return formatNumber(n / 1e9, 1) + 'B';
  if (n >= 1e6) return formatNumber(n / 1e6, 1) + 'M';
  if (n >= 1e4) return formatNumber(n / 1e3, 1) + 'k';
  return formatNumber(Math.round(n));
}
/** Short for small buttons: 950, 1.6k, 12k, 1.2M. */
export function short(n: number): string {
  if (n >= 1e6) return formatNumber(n / 1e6, 1) + 'M';
  if (n >= 1e4) return formatNumber(n / 1e3, 0) + 'k';
  if (n >= 1e3) return formatNumber(n / 1e3, 1) + 'k';
  return formatNumber(Math.round(n));
}
/** The gate's strength as a whole number: never 0 while it still stands (0.3 shows as 1). */
export function gateNum(n: number): string { return String(n <= 0 ? 0 : Math.max(1, Math.ceil(n - 1e-6))); }
/** A small amount that may be fractional, as a whole number of at least 1 (a leak of 0.3 still costs "1"). */
export function atLeast1(n: number): string { return String(Math.max(1, Math.round(n))); }
/** One decimal only when needed: 3, 2.4. */
export function tenths(n: number): string {
  const v = Math.round(n * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
export function clock(s: number): string {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
type I = { size?: number };
const svg = (size: number, body: JSX.Element): JSX.Element => <svg class="rg-ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{body}</svg>;

export const IcPause = ({ size = 22 }: I) => svg(size, <g fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></g>);
export const IcPlay = ({ size = 22 }: I) => svg(size, <path fill="currentColor" d="M7 4.5L19.5 12L7 19.5Z" />);
export const IcCoin = ({ size = 16 }: I) => svg(size, <g><circle cx="12" cy="12" r="9" fill="#ffc940" /><circle cx="12" cy="12" r="5.5" fill="none" stroke="#9a6a00" stroke-width="2" /></g>);
export const IcGate = ({ size = 16 }: I) => svg(size, <path fill="currentColor" d="M12 2.5L20 6V12C20 16.5 16.6 20.3 12 21.5C7.4 20.3 4 16.5 4 12V6Z" />);
export const IcWave = ({ size = 16 }: I) => svg(size, <path {...P} d="M3 15C6 9 9 9 12 15S18 21 21 15M3 9C6 3 9 3 12 9" />);
export const IcStar = ({ size = 16 }: I) => svg(size, <path fill="currentColor" d="M12 2.5L14.9 8.6L21.5 9.3L16.6 13.8L17.9 20.4L12 17.1L6.1 20.4L7.4 13.8L2.5 9.3L9.1 8.6Z" />);
export const IcCross = ({ size = 20 }: I) => svg(size, <path {...P} d="M6 6L18 18M18 6L6 18" />);
export const IcGear = ({ size = 22 }: I) => svg(size, <g {...P}><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8V5.2M12 18.8V21.2M2.8 12H5.2M18.8 12H21.2M5.5 5.5L7.2 7.2M16.8 16.8L18.5 18.5M5.5 18.5L7.2 16.8M16.8 7.2L18.5 5.5" /></g>);
export const IcTree = ({ size = 20 }: I) => svg(size, <g {...P}><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="19" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="M12 7.5V12M12 12L6 17M12 12L18 17" /></g>);
export const IcMove = ({ size = 18 }: I) => svg(size, <g {...P}><path d="M12 3V21M3 12H21" /><path d="M9 6L12 3L15 6M9 18L12 21L15 18M6 9L3 12L6 15M18 9L21 12L18 15" /></g>);
export const IcUp = ({ size = 16 }: I) => svg(size, <path {...P} d="M6 14L12 8L18 14" />);
export const IcTarget = ({ size = 18 }: I) => svg(size, <g {...P}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 1.5V5M12 19V22.5M1.5 12H5M19 12H22.5" /></g>);
export const IcNext = ({ size = 16 }: I) => svg(size, <path {...P} d="M9 5L16 12L9 19" />);
export const IcSound = ({ size = 20, off = false }: I & { off?: boolean }) => svg(size, <g {...P}><path d="M4 9H8L13 5V19L8 15H4Z" />{off ? <path d="M17 9L22 15M22 9L17 15" /> : <path d="M16.5 8.5A5 5 0 0 1 16.5 15.5M19 6A8.5 8.5 0 0 1 19 18" />}</g>);
export const IcCheck = ({ size = 16 }: I) => svg(size, <path {...P} d="M5 12.5L10 17.5L19 7" />);
export const IcBolt = ({ size = 16 }: I) => svg(size, <path fill="currentColor" d="M13 2L4 14H11L10 22L20 9H13Z" />);
