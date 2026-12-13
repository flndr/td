import { test, expect } from 'bun:test';
import { createLateFight, bodyHeight } from './fight';
import { Guns } from './guns';
import { Shots } from './shots';
import * as THREE from 'three';

test('the real late fight: every shot leaves its barrel on the line to where it goes', () => {
  const late = createLateFight();
  const shots = new Shots();
  shots.begin(new THREE.PerspectiveCamera(36, 0.5, 0.1, 100), 700);
  const guns = new Guns(late.fight, shots, (e) => bodyHeight(e.r * 2.4));
  let worst = 0, fired = 0, cases: string[] = [];
  for (let i = 0; i < 600; i++) {
    const evs = late.step(1 / 60);
    guns.update(1 / 60, evs);
    shots.end(1 / 60);
    fired += guns.stats.fired;
    if (guns.stats.worstAim > 0.02) cases.push(`${(guns.stats.worstAim * 180 / Math.PI).toFixed(1)} ${guns.stats.worstCase}`);
    worst = Math.max(worst, guns.stats.worstAim);
    guns.stats = { fired: 0, worstAim: 0, worstMiss: 0, other: 0, under: 0, second: 0 };
  }
  console.log('fired', fired, 'worst degrees', (worst * 180 / Math.PI).toFixed(3), cases.slice(0, 12));
  expect(fired).toBeGreaterThan(100);
  expect((worst * 180) / Math.PI).toBeLessThan(0.5);
  let leavingOff = 0;
  for (const b of guns.flying()) if (b.leaving) leavingOff = Math.max(leavingOff, b.offBarrelDegrees);
  expect(leavingOff).toBeLessThan(0.5);
});
