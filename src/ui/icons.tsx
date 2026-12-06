// Inline SVG icons (no emoji, no files).
import type { JSX } from 'preact';

type P = { size?: number; color?: string };
const svg = (size: number, vb: string, children: JSX.Element | JSX.Element[]) => (
  <svg width={size} height={size} viewBox={vb} aria-hidden="true" focusable="false">{children}</svg>
);

export const GoldIcon = ({ size = 12, color = 'var(--gold)' }: P) =>
  svg(size, '0 0 12 12', <path d="M6 1L11 6L6 11L1 6Z" fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" />);

export const HeartIcon = ({ size = 12, color = 'var(--life)' }: P) =>
  svg(size, '0 0 12 12', <path d="M6 10.5L1.5 6A2.6 2.6 0 0 1 6 3A2.6 2.6 0 0 1 10.5 6Z" fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" />);

/** The gate (gate strength in the HUD): a small fortified arch. */
export const GateIcon = ({ size = 12, color = 'currentColor' }: P) =>
  svg(size, '0 0 12 12', [
    <path key="a" d="M1.5 11V3.5H3V2H5V3.5H7V2H9V3.5H10.5V11" fill="none" stroke={color} stroke-width="1.5" stroke-linejoin="round" />,
    <path key="b" d="M4.5 11V8A1.5 1.5 0 0 1 7.5 8V11" fill="none" stroke={color} stroke-width="1.5" />,
  ]);

export const ShardIcon = ({ size = 12, color = 'var(--shard)' }: P) =>
  svg(size, '0 0 12 12', [
    <path key="a" d="M6 0.8L10 4.5L6 11.2L2 4.5Z" fill="none" stroke={color} stroke-width="1.6" stroke-linejoin="round" />,
    <path key="b" d="M2 4.5H10M6 0.8V11.2" stroke={color} stroke-width="1" opacity="0.7" />,
  ]);

export const PauseIcon = ({ size = 16, color = 'currentColor' }: P) =>
  svg(size, '0 0 16 16', <path d="M4.5 2.5V13.5M11.5 2.5V13.5" stroke={color} stroke-width="3" stroke-linecap="round" />);

export const PlayIcon = ({ size = 16, color = 'currentColor' }: P) =>
  svg(size, '0 0 16 16', <path d="M4 2.5L13.5 8L4 13.5Z" fill={color} stroke={color} stroke-width="1.5" stroke-linejoin="round" />);

export const CloseIcon = ({ size = 14, color = 'currentColor' }: P) =>
  svg(size, '0 0 14 14', <path d="M2 2L12 12M12 2L2 12" stroke={color} stroke-width="2.4" stroke-linecap="round" />);

export const SendIcon = ({ size = 14, color = 'currentColor' }: P) =>
  svg(size, '0 0 14 14', <path d="M2 2.5L7 7L2 11.5M7.5 2.5L12.5 7L7.5 11.5" fill="none" stroke={color} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />);

export const SkullIcon = ({ size = 14, color = 'var(--boss)' }: P) =>
  svg(size, '0 0 14 14', [
    <path key="a" d="M7 1.5C3.8 1.5 2 3.6 2 6.2C2 8 3 9.1 4 9.6V12H10V9.6C11 9.1 12 8 12 6.2C12 3.6 10.2 1.5 7 1.5Z" fill="none" stroke={color} stroke-width="1.6" stroke-linejoin="round" />,
    <circle key="b" cx="5" cy="6.5" r="1.2" fill={color} />,
    <circle key="c" cx="9" cy="6.5" r="1.2" fill={color} />,
  ]);

export const SoundIcon = ({ size = 18, color = 'currentColor', on = true }: P & { on?: boolean }) =>
  svg(size, '0 0 18 18', [
    <path key="a" d="M2.5 6.5H5.5L9.5 3V15L5.5 11.5H2.5Z" fill="none" stroke={color} stroke-width="1.8" stroke-linejoin="round" />,
    on
      ? <path key="b" d="M12.5 6C13.5 7.2 13.5 10.8 12.5 12M14.8 4C16.6 6.4 16.6 11.6 14.8 14" fill="none" stroke={color} stroke-width="1.8" stroke-linecap="round" />
      : <path key="b" d="M12.5 7L16 10.5M16 7L12.5 10.5" stroke={color} stroke-width="1.8" stroke-linecap="round" />,
  ]);

export const GfxIcon = ({ size = 18, color = 'currentColor' }: P) =>
  svg(size, '0 0 18 18', [
    <path key="a" d="M9 1.5L15.5 5.25V12.75L9 16.5L2.5 12.75V5.25Z" fill="none" stroke={color} stroke-width="1.8" stroke-linejoin="round" />,
    <circle key="b" cx="9" cy="9" r="2.4" fill={color} />,
  ]);

export const BackIcon = ({ size = 14, color = 'currentColor' }: P) =>
  svg(size, '0 0 14 14', <path d="M9 2L4 7L9 12" fill="none" stroke={color} stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />);
