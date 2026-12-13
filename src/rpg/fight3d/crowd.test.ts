// The crowd without a graphics chip: who is shown (the dying kept), the look of an instance, the levels of detail,
// the instance bookkeeping of update().
import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import {
  Crowd, DEATH_S, fullCutoff, LOD_PX, lodFor, lookOf, pxPerUnit, Roster, ST_FROZEN, ST_HIDDEN, ST_WARN, tierIndex,
  type CrowdFoe, type FoeLook,
} from './crowd';
import { foeArtReady, FoeLibrary } from './foe-art';

await foeArtReady;

interface F { id: number; alive?: boolean; x: number; y: number; hx: number; hy: number; walk: number; kind: string; arch?: string; tier?: string; rank?: string; flash: number; status: number; hidden?: number }
const foe = (id: number, o: Partial<F> = {}): F => ({ id, alive: true, x: 5, y: 7, hx: 0, hy: 1, walk: 0, kind: 'mite', flash: 0, status: 0, ...o });
const look = (): FoeLook => ({ flash: 0, fade: 0, tint: 0, r: 0, g: 0, b: 0 });

describe('rules', () => {
  test('tiers', () => {
    expect(tierIndex({ tier: 'champion' })).toBe(3);
    expect(tierIndex({ tier: 'elite' })).toBe(2);
    expect(tierIndex({ rank: 'elite' })).toBe(2);
    expect(tierIndex({ kind: 'champion' })).toBe(3);
    expect(tierIndex({})).toBe(0);
  });
  test('the look of an instance', () => {
    const o = look();
    lookOf(foe(1, { flash: 1 }), 0, 0, Infinity, -1, false, o);
    expect(o.flash).toBe(0.5); expect(o.fade).toBe(0); expect(o.tint).toBe(0);
    lookOf(foe(1, { flash: 1 }), 0, 0, Infinity, -1, true, o);
    expect(o.flash).toBe(0.28);
    lookOf(foe(1, { flash: 1, status: ST_FROZEN }), 0, 0, Infinity, -1, false, o);
    expect(o.flash).toBe(0); expect(o.tint).toBeGreaterThan(0.5); expect(o.b).toBe(1);
    lookOf(foe(1, { status: ST_HIDDEN }), 0, 0, Infinity, -1, false, o);
    expect(o.fade).toBeCloseTo(0.85, 5);
    lookOf(foe(1, { hidden: 1 }), 0, 0, Infinity, -1, false, o);
    expect(o.fade).toBeCloseTo(0.85, 5);
    // the warning blinks, but not on a boss
    lookOf(foe(1, { status: ST_WARN }), 0, 0.05, Infinity, -1, false, o);
    expect(o.fade).toBeGreaterThan(0);
    lookOf(foe(1, { status: ST_WARN }), 0, 0.05, Infinity, -1, true, o);
    expect(o.fade).toBe(0);
    // a newcomer fades in, the dying fade out and do not flash
    lookOf(foe(1), 0, 0, 0, -1, false, o);
    expect(o.fade).toBeCloseTo(0.8, 5);
    lookOf(foe(1, { flash: 1 }), 0, 0, Infinity, DEATH_S / 2, false, o);
    expect(o.fade).toBeCloseTo(0.5, 5); expect(o.flash).toBe(0);
  });
  test('levels of detail by size on screen', () => {
    expect(lodFor(LOD_PX[0] + 1, true)).toBe(0);
    expect(lodFor(LOD_PX[1] + 1, true)).toBe(1);
    expect(lodFor(LOD_PX[1] - 1, true)).toBe(2);
    expect(lodFor(1, false)).toBe(0);
    const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    // 1 unit at distance d fills viewH / (2 tan(fov / 2) d)
    expect(pxPerUnit(cam, 10, 1000)).toBeCloseTo(1000 / (2 * Math.tan((18 * Math.PI) / 180) * 10), 5);
  });
  test('at most so many at full detail, the largest', () => {
    const px = new Float32Array([500, 300, 900, 100, 250, 400]), tmp = new Float32Array(6);
    expect(fullCutoff(px, 6, 10, tmp)).toBe(LOD_PX[0]);
    expect(fullCutoff(px, 6, 2, tmp)).toBe(500);
    expect(fullCutoff(px, 6, 0, tmp)).toBe(Infinity);
  });
});

describe('the roster', () => {
  test('the gone sink for DEATH_S, then their records are reused', () => {
    const R = new Roster();
    R.begin(); R.see(foe(1), 0); R.see(foe(2), 0); R.end(0);
    expect(R.recs.get(1)!.born).toBe(-Infinity);
    R.begin(); R.see(foe(1), 0.1); R.end(0.1);
    expect(R.recs.get(2)!.died).toBe(0.1);
    expect(R.recs.get(1)!.died).toBe(-1);
    R.begin(); R.see(foe(1), 0.1 + DEATH_S); R.end(0.1 + DEATH_S);
    expect(R.recs.has(2)).toBe(false);
    const old = R.recs.get(1);
    // a newcomer after the start fades in from when it was first seen, and takes a pooled record
    R.begin(); R.see(foe(1), 1); R.see(foe(3, { x: 2 }), 1); R.end(1);
    expect(R.recs.get(3)!.born).toBe(1);
    expect(R.recs.get(3)!.x).toBe(2);
    expect(R.recs.get(1)).toBe(old!);
  });
});

describe('update', () => {
  const lib = new FoeLibrary();
  lib.build('grunt'); lib.build('swarm');
  const cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.05, 200);
  cam.position.set(5, 15, 19); cam.lookAt(5, 0, 7.5); cam.updateMatrixWorld();
  const kinds = ['grunt', 'swarm'];
  const foes: F[] = Array.from({ length: 100 }, (_, i) => foe(i + 1, { arch: kinds[i % 2], x: 1 + (i % 10) * 0.8, y: 2 + Math.floor(i / 10), walk: i * 0.11 }));

  test('one instanced batch per kind and level, poses as instance data', () => {
    const c = new Crowd({ library: lib });
    c.update(foes as CrowdFoe[], cam, { now: 0, viewH: 720 });
    const i = c.info();
    expect(i.alive).toBe(100);
    expect(i.drawn).toBe(100);
    expect(i.standIns).toBe(0);
    const meshes = c.object.children.filter((o) => (o as THREE.InstancedMesh).isInstancedMesh && o.visible) as THREE.InstancedMesh[];
    // the batches drawn and the blob shadows
    expect(meshes.length).toBe(i.calls);
    expect(i.calls).toBeLessThanOrEqual(2 * 3 + 1);
    const blobs = meshes.find((m) => m.name === 'crowd-blobs')!;
    expect(blobs.count).toBe(100);
    let n = 0, tris = 0;
    for (const m of meshes) if (m !== blobs) { n += m.count; tris += m.count * m.geometry.getAttribute('position').count / 3; }
    expect(n).toBe(100);
    expect(i.triangles).toBe(tris + 200);
    // the pose of an instance is the walk's
    const g = meshes.find((m) => m.name.startsWith('crowd-grunt'))!;
    const poses = g.geometry.getAttribute('iPose').array as Float32Array;
    for (let k = 0; k < g.count; k++) expect([0, 1, 2, 3]).toContain(poses[k]);
    expect(new Set(Array.from(poses.subarray(0, g.count))).size).toBeGreaterThan(1);
  });
  test('copies, the dying, levels off, the unknown drawn as stand-ins', () => {
    const c = new Crowd({ library: lib });
    c.update(foes as CrowdFoe[], cam, { now: 0, viewH: 720, copies: 3 });
    expect(c.info().drawn).toBe(300);
    c.update(foes.slice(0, 90) as CrowdFoe[], cam, { now: 0.1, viewH: 720, copies: 3 });
    // 90 living three times, 10 dying once
    expect(c.info().dying).toBe(10);
    expect(c.info().drawn).toBe(280);
    c.update(foes.slice(0, 90) as CrowdFoe[], cam, { now: 0.1 + DEATH_S + 0.01, viewH: 720 });
    expect(c.info().dying).toBe(0);
    expect(c.info().drawn).toBe(90);
    c.thin(false);
    c.update(foes.slice(0, 90) as CrowdFoe[], cam, { now: 1, viewH: 720 });
    expect(c.info().byLod).toEqual([90, 0, 0]);
    const c2 = new Crowd({ library: new FoeLibrary(), buildMs: 0 });
    c2.update([foe(1, { arch: 'phantom' }), foe(2, { kind: 'brute', alive: false })] as CrowdFoe[], cam, { now: 0 });
    expect(c2.info().alive).toBe(1);
    expect(c2.info().standIns).toBe(1);
    expect(c2.info().pending).toBe(1);
  });
  test('out of view: not drawn', () => {
    const c = new Crowd({ library: lib });
    c.update([foe(1, { arch: 'grunt', x: 5, y: 7 }), foe(2, { arch: 'grunt', x: 5, y: 40 })] as CrowdFoe[], cam, { now: 0 });
    expect(c.info().drawn).toBe(1);
    expect(c.info().culled).toBe(1);
  });
  test('the top of an enemy grows with its tier', () => {
    const c = new Crowd({ library: lib });
    const a = c.topOf(foe(1, { arch: 'grunt' })), b = c.topOf(foe(1, { arch: 'grunt', tier: 'champion' }));
    expect(a).toBeCloseTo(lib.get('grunt')!.height * 1.6, 5);
    expect(b / a).toBeCloseTo(1.35, 5);
  });
});
