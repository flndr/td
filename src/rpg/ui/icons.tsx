// Small line icons for the app's controls and states (states are never shown by colour alone).
import type { JSX } from 'preact';

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
type I = { size?: number };
const svg = (size: number, body: JSX.Element): JSX.Element => <svg class="rp-ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{body}</svg>;

export const IcBack = ({ size = 22 }: I) => svg(size, <path {...P} d="M15 5L8 12L15 19" />);
export const IcNext = ({ size = 18 }: I) => svg(size, <path {...P} d="M9 5L16 12L9 19" />);
export const IcStar = ({ size = 16 }: I) => svg(size, <path fill="currentColor" d="M12 2.5L14.9 8.6L21.5 9.3L16.6 13.8L17.9 20.4L12 17.1L6.1 20.4L7.4 13.8L2.5 9.3L9.1 8.6Z" />);
export const IcLock = ({ size = 16 }: I) => svg(size, <g {...P}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8A4 4 0 0 1 16 8V11" /></g>);
export const IcCheck = ({ size = 16 }: I) => svg(size, <path {...P} d="M5 12.5L10 17L19 7" />);
export const IcCross = ({ size = 16 }: I) => svg(size, <path {...P} d="M6 6L18 18M18 6L6 18" />);
export const IcPlus = ({ size = 22 }: I) => svg(size, <path {...P} d="M12 5V19M5 12H19" />);
export const IcMinus = ({ size = 22 }: I) => svg(size, <path {...P} d="M5 12H19" />);
export const IcReset = ({ size = 18 }: I) => svg(size, <g {...P}><path d="M4 12A8 8 0 1 0 7 5.8" /><path d="M4 4V9H9" /></g>);
export const IcTree = ({ size = 22 }: I) => svg(size, <g {...P}><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="19" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="M12 7.5V12M12 12L6 17M12 12L18 17" /></g>);
export const IcInfo = ({ size = 18 }: I) => svg(size, <g {...P}><circle cx="12" cy="12" r="9" /><path d="M12 11V17M12 7.5V8" /></g>);
export const IcBolt = ({ size = 16 }: I) => svg(size, <path fill="currentColor" d="M13 2L4 14H11L10 22L20 9H13Z" />);
export const IcDot = ({ size = 16 }: I) => svg(size, <circle {...P} cx="12" cy="12" r="5" />);
/** Gold: a coin with a milled rim and a struck mark (never the letter g). */
export const IcCoin = ({ size = 16 }: I) => svg(size, <g><circle cx="12" cy="12" r="9.5" fill="#f2b630" stroke="#8a5a08" stroke-width="1.5" /><circle cx="12" cy="12" r="6.3" fill="none" stroke="#fff1b8" stroke-width="1.3" opacity="0.85" /><path d="M12 8.2L13.2 11H16L13.8 12.8L14.6 15.8L12 14L9.4 15.8L10.2 12.8L8 11H10.8Z" fill="#fff1b8" /></g>);
export const IcCopy = ({ size = 18 }: I) => svg(size, <g {...P}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4H5.5A1.5 1.5 0 0 0 4 5.5V14.5A1.5 1.5 0 0 0 5.5 16H8" /></g>);
