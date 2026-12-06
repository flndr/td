// HAND-MADE EXAMPLE ENTRY (format illustration only; the images do not exist yet).
// art/bake.ts overwrites this file with the real data when the Modern Age is baked.
import type { AgeArt, Frame, UnitKind } from '../manifest';

const f = (x: number, y: number, w: number, h: number, ax: number, ay: number): Frame => [x, y, w, h, ax, ay];
const walker = (kind: UnitKind['kind'], name: string, row: number): UnitKind => ({
  kind, name, facings: 8, frames: 4, stride: 0.5,
  sprites: Array.from({ length: 32 }, (_, i) => f(i * 32, row * 40, 32, 40, 16, 34)),
  shadow: { scale: 2, frames: Array.from({ length: 8 }, (_, i) => f(i * 20, 400 + row * 12, 20, 12, 6, 4)) },
  top: 30, radius: 9,
});

export const modern: AgeArt | null = {
  age: 'modern',
  name: 'Modern Age',
  board: { image: 'art/modern/board.webp', w: 780, h: 1170, ppt: 78, origin: [0, 39], bytes: 0 },
  towers: {
    shooter: {
      id: 'machine-gun-nest', name: 'Machine-Gun Nest', family: 'shooter', age: 'modern',
      image: 'art/modern/tower-shooter.webp', bytes: 0,
      base: f(0, 0, 76, 70, 38, 42),
      turret: {
        frames: Array.from({ length: 16 }, (_, i) => f(76 + i * 60, 0, 60, 56, 30, 40)),
        muzzles: Array.from({ length: 16 }, (_, i) => [[Math.cos(i * Math.PI / 8) * 24, Math.sin(i * Math.PI / 8) * 18 - 22] as const]),
      },
      shadow: { scale: 2, frames: Array.from({ length: 16 }, (_, i) => f(i * 44, 80, 44, 36, 18, 18)) },
      top: 52,
    },
  },
  units: {
    image: 'art/modern/units.webp', bytes: 0,
    kinds: {
      mite: walker('mite', 'Rifleman', 0), runner: walker('runner', 'Motorbike Scout', 1),
      swarmling: walker('swarmling', 'Drone', 2), brute: walker('brute', 'Heavy Trooper', 3),
      shield: walker('shield', 'Shield Carrier', 4), splitter: walker('splitter', 'Light Truck', 5),
      healer: walker('healer', 'Medic', 6), champion: { ...walker('champion', 'Armoured Car', 7), facings: 16, frames: 1 },
    },
  },
  boss: { ...walker('boss', 'Tank', 8), facings: 16, frames: 1, image: 'art/modern/boss.webp', bytes: 0 },
};
