// The tower kit without a graphics chip: the camera arithmetic against the kit's own, the models (every
// combination builds, muzzles where the baked pictures have them), the aim in the square world, the sharpness rule.
import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
// @ts-ignore: plain ES module of the art kit, no declarations
import { CAM as KIT_CAM, SUN as KIT_SUN } from '../../../art/kit/core.js';
import { RPG_ART } from '../art/manifest';
import { kindKey, type TowerKind } from './index';
import { allKinds, buildStats, makeTower, makeTowerBases, makeTowerHeads, prepareTowers, sunDirection } from './kit';
import { boardToWorld, CAM, nextSharp, packShelves, projX, projY, SUN, stageScale, yawFor } from './math';
import { modelOf, PIVOT, SHADOW_LAYER } from './models';

describe('camera arithmetic', () => {
  test('CAM and SUN agree with art/kit/core.js', () => {
    expect(CAM).toEqual(KIT_CAM);
    expect(SUN).toEqual(KIT_SUN);
  });
  test('boardToWorld inverts the projection of ground points', () => {
    for (const [bx, by] of [[0, 0], [1, 0], [0, 1], [-2.5, 3.25]]) {
      const [x, z] = boardToWorld(bx, by);
      expect(projX(x, 0, z)).toBeCloseTo(bx, 9);
      expect(projY(x, 0, z)).toBeCloseTo(by, 9);
    }
  });
  test('yawFor turns the nose (+Z) toward the board direction', () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, y = yawFor(Math.cos(a), Math.sin(a));
      const nx = Math.sin(y), nz = Math.cos(y);
      const px = projX(nx, 0, nz), py = projY(nx, 0, nz);
      expect(Math.atan2(py, px)).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 9);
    }
  });
});

describe('sharpness', () => {
  test('two thresholds, no flipping', () => {
    expect(nextSharp(false, 1)).toBe(false);
    expect(nextSharp(false, 1.2)).toBe(false);
    expect(nextSharp(false, 1.25)).toBe(true);
    expect(nextSharp(true, 1.15)).toBe(true);
    expect(nextSharp(true, 1.1)).toBe(false);
    expect(nextSharp(true, 2, false)).toBe(false);
    expect(nextSharp(false, 1, true)).toBe(true);
  });
  test('at most 2 px a CSS px unless sharp', () => {
    expect(stageScale(false, 3)).toBeCloseTo(2 / 3, 9);
    expect(stageScale(false, 2)).toBe(1);
    expect(stageScale(true, 3)).toBe(1);
  });
  test('packShelves keeps rects apart', () => {
    const r = [{ w: 50, h: 40, x: 0, y: 0 }, { w: 60, h: 70, x: 0, y: 0 }, { w: 80, h: 30, x: 0, y: 0 }];
    const bottom = packShelves(r, 120, 10);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], b = r[j];
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
    expect(bottom).toBeGreaterThanOrEqual(10 + 70);
  });
});

describe('models', () => {
  test('every combination builds, with a turning part, muzzles and a shadow mesh', () => {
    const kinds = allKinds();
    expect(kinds.length).toBe(7 * 4 * 7); // seven guns, four heads each, none or one of six other second weapons
    prepareTowers(kinds);
    const st = buildStats();
    for (const k of kinds) {
      const s = st[kindKey(k)];
      expect(s).toBeDefined();
      expect(s.meshes).toBe(2); // one for the base, one for the turning part: one material for every tower
      expect(s.casters).toBe(2);
      expect(s.farTriangles).toBeLessThan(s.triangles);
      expect(s.shadowTriangles).toBeLessThan(s.shadowFull);
      expect(s.triangles).toBeGreaterThan(1000);
      expect(modelOf(k).muzzles.length).toBeGreaterThan(0);
    }
  }, 120000);

  test('muzzles at the 16 facings land where the baked pictures have them (within a pixel at 312 px a tile)', () => {
    let worst = 0;
    for (const key of ['gunner/plain', 'cannon/heavy', 'missile/plain', 'arc/chain', 'railgun/plain']) {
      const [weapon, spec] = key.split('/');
      const baked = RPG_ART.board.heads[key];
      if (!baked) continue;
      const m = modelOf({ weapon: weapon as 'gunner', spec, secondary: null });
      for (let f = 0; f < 16; f++) {
        const a = (f / 16) * Math.PI * 2, yaw = yawFor(Math.cos(a), Math.sin(a));
        const c = Math.cos(yaw), s = Math.sin(yaw);
        for (let b = 0; b < m.muzzles.length / 3; b++) {
          const lx = m.muzzles[b * 3], ly = m.muzzles[b * 3 + 1], lz = m.muzzles[b * 3 + 2];
          const x = PIVOT[0] + lx * c + lz * s, y = PIVOT[1] + ly, z = PIVOT[2] - lx * s + lz * c;
          const px = projX(x, y, z) * 312, py = projY(x, y, z) * 312;
          const [bx, by] = baked.muzzles[f][b];
          worst = Math.max(worst, Math.hypot(px - bx, py - by));
        }
      }
    }
    expect(worst).toBeLessThan(1);
  });
});

describe('aiming with turn and tip', () => {
  const KINDS: TowerKind[] = [
    { weapon: 'gunner', spec: 'plain', secondary: null }, { weapon: 'gunner', spec: 'rapid', secondary: 'arc' },
    { weapon: 'cannon', spec: 'heavy', secondary: null }, { weapon: 'missile', spec: 'swarm', secondary: null },
    { weapon: 'railgun', spec: 'multi', secondary: 'plasma' }, { weapon: 'arc', spec: 'chain', secondary: null },
    { weapon: 'beam', spec: 'focus', secondary: 'missile' }, { weapon: 'plasma', spec: 'flurry', secondary: null },
  ];
  test('the line from each muzzle along the barrel passes the target within that muzzle\'s own offset', () => {
    let checked = 0, worstExcess = 0;
    const dir = new THREE.Vector3(), c = new THREE.Vector3(), r = new THREE.Vector3(), w = new THREE.Vector3();
    for (const k of KINDS) for (const grow of [1, 1.3]) {
      const t = makeTower(k);
      t.object.position.set(4.5, 0, 6.5);
      t.setGrow(grow);
      for (const dist of [1.2, 2, 3.5, 6]) for (const height of [0, 0.25, 0.6]) for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2 + 0.3;
        const target = new THREE.Vector3(4.5 + Math.cos(ang) * dist, height, 6.5 + Math.sin(ang) * dist);
        const left = t.aimAt(target);
        if (left > 1e-9) continue; // out of the tip's limits: not a solution to check
        const ms = t.muzzles();
        t.barrelDirection(dir);
        c.set(0, 0, 0); for (const m of ms) c.add(m); c.multiplyScalar(1 / ms.length);
        for (const m of ms) {
          // the target's distance from this muzzle's line, against the muzzle's own offset from the centre line
          r.copy(target).sub(m); const miss = r.sub(dir.clone().multiplyScalar(r.dot(dir))).length();
          w.copy(m).sub(c); const own = w.sub(dir.clone().multiplyScalar(w.dot(dir))).length();
          worstExcess = Math.max(worstExcess, miss - own);
          expect(miss).toBeLessThanOrEqual(own + 1e-4);
          // the target lies ahead of the muzzle, not behind it
          expect(target.clone().sub(m).dot(dir)).toBeGreaterThan(0);
        }
        expect(t.onTarget(target, 1e-3)).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(worstExcess).toBeLessThan(1e-4);
  });
  test('turning and tipping at a rate: on target after enough time, and the tip stays in its limits', () => {
    const t = makeTower({ weapon: 'cannon', spec: 'plain', secondary: null });
    t.object.position.set(2.5, 0, 2.5);
    const target = new THREE.Vector3(2.5 - 2, 0, 2.5 + 1);
    let left = t.aimAt(target, { dt: 1 / 60 });
    expect(left).toBeGreaterThan(0.05);
    for (let i = 0; i < 120 && left > 1e-6; i++) left = t.aimAt(target, { dt: 1 / 60 });
    expect(left).toBeLessThan(1e-6);
    expect(t.onTarget(target, 1e-3)).toBe(true);
    // straight under its own barrel: aimed as at the nearest it can reach, tip within the limit
    t.aimAt(new THREE.Vector3(2.5, 0, 2.5));
    expect(t.tip).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(t.near()).toBeGreaterThan(0.2);
  });
  test('setAim keeps the tip; setTurn sets both; the angle reads back', () => {
    const t = makeTower({ weapon: 'gunner', spec: 'plain', secondary: null });
    t.setTurn(1, 0.2);
    expect(t.angle).toBeCloseTo(1, 9);
    expect(t.tip).toBeCloseTo(0.2, 9);
    t.setAim(-2);
    expect(t.angle).toBeCloseTo(-2, 9);
    expect(t.tip).toBeCloseTo(0.2, 9);
    const d = t.barrelDirection();
    expect(d.y).toBeCloseTo(-Math.sin(0.2), 6);
    expect(Math.atan2(d.z, d.x)).toBeCloseTo(-2, 6);
  });
});

describe('instanced heads', () => {
  test('towers of a combination share one batch; each instance has its own pose; the handle still answers', () => {
    const kinds: TowerKind[] = [{ weapon: 'gunner', spec: 'plain', secondary: null }, { weapon: 'gunner', spec: 'plain', secondary: null }, { weapon: 'arc', spec: 'plain', secondary: null }];
    const ts = kinds.map((k, i) => { const t = makeTower(k); t.object.position.set(i + 0.5, 0, 0.5); t.setTurn(i, 0.1 * i); return t; });
    const heads = makeTowerHeads(1);
    heads.update(ts);
    expect(heads.calls()).toEqual({ drawn: 2, shadow: 2 });
    for (const t of ts) expect(t.head.visible).toBe(false);
    const batch = heads.object.children.find((o) => o.name.endsWith('gunner/plain') && (o as THREE.InstancedMesh).layers.mask === 1) as THREE.InstancedMesh;
    expect(batch.count).toBe(2);
    const mx = new THREE.Matrix4();
    batch.getMatrixAt(1, mx);
    mx.elements.forEach((e, i) => expect(e).toBeCloseTo(ts[1].head.matrixWorld.elements[i], 5));
    ts[1].setGhost(0.5);
    heads.update(ts);
    expect(ts[1].head.visible).toBe(true);
    expect(heads.calls().drawn).toBe(2);
    heads.dispose();
    for (const t of ts) expect(t.head.visible).toBe(true);
  });
});

describe('a tower in the square world', () => {
  test('aim 0 points east (+x), aim a quarter turn points south (+z); growth, lift and recoil move the muzzle', () => {
    const t = makeTower({ weapon: 'cannon', spec: 'plain', secondary: null });
    t.object.position.set(3.5, 0, 4.5);
    t.setAim(0);
    let [m] = t.muzzles();
    expect(m.x).toBeGreaterThan(3.5 + 0.3);
    expect(Math.abs(m.z - 4.5)).toBeLessThan(0.05);
    t.setAim(Math.PI / 2);
    [m] = t.muzzles();
    expect(m.z).toBeGreaterThan(4.5 + 0.3);
    expect(Math.abs(m.x - 3.5)).toBeLessThan(0.05);
    const reach = m.z - 4.5, h = m.y;
    t.setGrow(1.3);
    [m] = t.muzzles();
    expect(m.z - 4.5).toBeCloseTo(reach * 1.3, 5);
    expect(m.y).toBeCloseTo(h * 1.3, 5);
    t.setLift(0.1);
    [m] = t.muzzles();
    expect(m.y).toBeCloseTo(h * 1.3 + 0.1, 5);
    t.setRecoil(0.05);
    [m] = t.muzzles();
    expect(m.z - 4.5).toBeCloseTo(reach * 1.3 - 0.05, 5);
  });
  test('box: the foot at y 0, the top above the pivot, the barrel inside', () => {
    const t = makeTower({ weapon: 'railgun', spec: 'plain', secondary: 'missile' });
    t.setAim(0.7);
    const b = t.box();
    expect(b.min.y).toBeLessThan(0.02);
    expect(b.max.y).toBeGreaterThan(PIVOT[1]);
    for (const m of t.muzzles()) expect(b.containsPoint(m)).toBe(true);
  });
  test('a ghost is see-through and casts nothing; solid again after', () => {
    const t = makeTower({ weapon: 'beam', spec: 'plain', secondary: null });
    t.setGhost(0.4);
    let n = 0;
    t.object.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      if (me.layers.mask === 1 << SHADOW_LAYER) expect(me.visible).toBe(false);
      else { const mat = me.material as THREE.Material; expect(mat.transparent).toBe(true); expect(mat.opacity).toBeCloseTo(0.4, 6); n++; }
    });
    expect(n).toBe(2);
    t.setGhost(null);
    expect(t.ghost).toBe(false);
    t.object.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && me.layers.mask !== 1 << SHADOW_LAYER) expect((me.material as THREE.Material).transparent).toBe(false); });
  });
  test('instanced bases take over the towers\' own bases', () => {
    const a = makeTower({ weapon: 'gunner', spec: 'plain', secondary: null }), b = makeTower({ weapon: 'arc', spec: 'plain', secondary: null });
    b.object.position.set(2, 0, 3);
    const bases = makeTowerBases(8);
    bases.update([a, b]);
    expect(a.base.visible).toBe(false);
    const im = bases.object.children[0] as THREE.InstancedMesh;
    expect(im.count).toBe(2);
    const mx = new THREE.Matrix4();
    im.getMatrixAt(1, mx);
    expect(new THREE.Vector3().setFromMatrixPosition(mx).toArray()).toEqual([2, 0, 3]);
    bases.update([b]);
    expect(a.base.visible).toBe(true);
  });
  test('the sun comes from the board\'s north-west, 46 degrees high', () => {
    const d = sunDirection();
    expect(d.y).toBeCloseTo(Math.sin((46 * Math.PI) / 180), 9);
    expect(d.x).toBeLessThan(0);
    expect(d.z).toBeLessThan(0);
  });
});
