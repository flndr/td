// The one number formatter of the interface: the game's own `fmt` (src/config.ts): "9,999", "12.4K",
// "1.24M" ... "999Qi", then a short exponent form ("5.77e29") so prices and gold always fit their boxes.
// Only guarded here against NaN (never on screen).
import { fmt as gameFmt } from '../config';

export function fmt(n: number): string {
  if (n !== n) return '0';
  return gameFmt(n);
}
