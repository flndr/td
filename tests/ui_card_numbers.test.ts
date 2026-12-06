// UI: a pick card's number line reaches the card exactly as the simulation formatted it (one format per line).
import { expect, test } from 'bun:test';
import { cardSegments } from '../src/ui/ages/cardNumbers';

test('card numbers are left as the simulation sent them (no "10.0K -> 5,002")', () => {
  const segs = cardSegments('Payout 10,000 → 5,002 gold · Rate 4.8 → 12/s');
  expect(segs).toEqual([
    { kind: 'change', label: 'Payout', before: '10,000', after: '5,002 gold', dir: 'loss' },
    { kind: 'change', label: 'Rate', before: '4.8', after: '12/s', dir: 'gain' },
  ]);
});

test('suffixed and plain numbers keep their text; text segments pass through', () => {
  const segs = cardSegments('Dmg 12.4K → 32,300,000 · Every 8th shot: up to 24 enemies');
  expect(segs[0]).toEqual({ kind: 'change', label: 'Dmg', before: '12.4K', after: '32,300,000', dir: 'gain' });
  expect(segs[1]).toEqual({ kind: 'text', text: 'Every 8th shot: up to 24 enemies' });
});
