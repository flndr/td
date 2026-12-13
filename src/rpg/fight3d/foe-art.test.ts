// The pose library without a graphics chip: pose choice, the kinds, the collapse's vertex data, the shared pose
// layout and the thinned levels, the build in slices.
import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import {
  artIdOf, collapse, FOE_IDS, foeArtReady, FoeLibrary, foeSpec, layoutKey, partsOf, POSE_TEX_W, poseOf, thin, thinTarget,
} from './foe-art';
// @ts-ignore: plain ES module of the art kit, no declarations
import * as K from '../../../art/kit/index.js';

await foeArtReady;

describe('poseOf', () => {
  test('steps through the frames along the stride', () => {
    expect([0, 0.1, 0.2, 0.31, 0.39, 0.4, 0.5].map((w) => poseOf(w, 0.4, 4))).toEqual([0, 1, 2, 3, 3, 0, 1]);
  });
  test('one frame, a backwards walk, nonsense', () => {
    expect(poseOf(12.3, 1, 1)).toBe(0);
    expect(poseOf(-0.05, 0.4, 4)).toBe(3);
    expect(poseOf(NaN, 0.4, 4)).toBe(0);
    expect(poseOf(1, 0, 4)).toBe(0);
  });
});

describe('the kinds', () => {
  test('every id of the army has a model', () => {
    expect(FOE_IDS.length).toBe(23);
    for (const id of FOE_IDS) {
      const s = foeSpec(id);
      expect(s).not.toBeNull();
      expect(s!.frames).toBeGreaterThanOrEqual(1);
      expect(s!.stride).toBeGreaterThan(0);
    }
  });
  test('old kind names and the champion map to models', () => {
    expect(foeSpec('mite')!.id).toBe('grunt');
    expect(foeSpec('boss')!.id).toBe('harvester');
    expect(foeSpec('champion')!.id).toBe('bulwark');
    expect(foeSpec('nothing')).toBeNull();
    expect(artIdOf({ kind: 'swarmling' })).toBe('swarm');
    expect(artIdOf({ kind: 'mite', arch: 'medic' })).toBe('medic');
    expect(foeSpec('aegis')!.boss).toBe(true);
    expect(foeSpec('drone')!.size).toBe(0.17);
  });
});

/** A small model: a red box, a lit strip, a double-sided pane and a mirrored box. */
function model(): THREE.Group {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0x8c120b, roughness: 0.42, metalness: 0.45 });
  const lit = new THREE.MeshStandardMaterial({ color: 0xff2a12, emissive: 0xff2a12, emissiveIntensity: 4, roughness: 0.3, metalness: 0 });
  const pane = new THREE.MeshStandardMaterial({ color: 0x7a1810, side: THREE.DoubleSide, roughness: 0.1, metalness: 0.2 });
  const a = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), red); a.position.set(0, 0.3, 0);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.01), lit); b.position.set(0, 0.35, 0.11);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), pane); c.position.set(0.2, 0.3, 0);
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), red); d.position.set(-0.2, 0.05, 0); d.scale.set(-1, 1, 1);
  const sub = new THREE.Group(); sub.position.set(0, 0, 0); sub.add(d);
  g.add(a, b, c, sub);
  g.position.set(3, 0, 2); g.rotation.y = 1; // the collapse works in the model's own space
  return g;
}

describe('the collapse', () => {
  test('one geometry with the materials carried per vertex', () => {
    const c = collapse(model());
    const g = c.geometry;
    // 12 + 12 + 2 (twice: double-sided) + 12 triangles
    expect(c.triangles).toBe(40);
    expect(c.meshes).toBe(4);
    expect(c.materials).toBe(3);
    for (const name of ['position', 'normal', 'color', 'aEmit', 'aRM']) expect(g.getAttribute(name)).toBeDefined();
    expect(g.index).toBeNull();
    const col = g.getAttribute('color'), em = g.getAttribute('aEmit'), rm = g.getAttribute('aRM');
    // the first box: the material's linear colour, no light, its roughness and metalness
    const red = new THREE.Color(0x8c120b);
    expect(col.getX(0)).toBeCloseTo(red.r, 5);
    expect(em.getX(0)).toBe(0);
    expect(rm.getX(0)).toBeCloseTo(0.42, 5);
    expect(rm.getY(0)).toBeCloseTo(0.45, 5);
    // the strip: emission is colour times intensity
    const lit = new THREE.Color(0xff2a12);
    expect(em.getX(36)).toBeCloseTo(lit.r * 4, 4);
    expect(em.getY(36)).toBeCloseTo(lit.g * 4, 4);
    // the model's own space: the box stands where it was put, whatever the group's place
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(0.4, 5);
    expect(g.boundingBox!.min.x).toBeCloseTo(-0.25, 5);
  });
  test('a double-sided part gets a back turned the other way', () => {
    const parts = partsOf(model());
    expect(parts[2].look.double).toBe(true);
    const g = collapse(model()).geometry;
    const n = g.getAttribute('normal');
    // pane triangles 72..77 front, 78..83 back
    expect(n.getZ(72)).toBeCloseTo(1, 5);
    expect(n.getZ(78)).toBeCloseTo(-1, 5);
  });
  test('faces point the way of their normals, mirrored parts too', () => {
    const g = collapse(model()).geometry;
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), v = new THREE.Vector3();
    for (let t = 0; t < p.count; t += 3) {
      a.fromBufferAttribute(p, t); b.fromBufferAttribute(p, t + 1); c.fromBufferAttribute(p, t + 2);
      f.subVectors(b, a).cross(v.subVectors(c, a)).normalize();
      expect(f.dot(v.fromBufferAttribute(n, t))).toBeGreaterThan(0.99);
    }
  });
  test("the art's grime is read from its material", () => {
    const m = K.surface('plain', 0x8c120b, { rough: 0.42, metal: 0.45, grime: 0.3 });
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(0, 0.5, 0), m));
    const parts = partsOf(g);
    expect(parts[0].look.grime).toBeCloseTo(0.3, 5);
    // weathering darkens by grime * 0.07
    expect(parts[0].look.r).toBeCloseTo(new THREE.Color(0x8c120b).r * (1 - 0.3 * 0.07), 5);
  });
});

describe('the library', () => {
  const lib = new FoeLibrary();
  const a = lib.build('grunt')!;
  test('a walker: four poses in one layout, three levels', () => {
    expect(a.posesShared).toBe(true);
    expect(a.lods.length).toBe(3);
    expect(a.lods[0].poses).toBe(4);
    expect(a.height).toBeGreaterThan(0.3);
    expect(a.lods[0].triangles).toBe(a.source.triangles);
    expect(a.lods[1].triangles).toBeLessThanOrEqual(thinTarget(a.spec, 0) * 1.05);
    expect(a.lods[2].triangles).toBeLessThanOrEqual(thinTarget(a.spec, 1) * 1.05);
    expect(a.lods[2].triangles).toBeLessThan(a.lods[1].triangles);
  });
  test('the pose texture holds every pose, position then normal', () => {
    const L = a.lods[0], tex = L.poseTex!;
    expect(tex.image.width).toBe(POSE_TEX_W);
    const data = tex.image.data as Float32Array;
    expect(data.length).toBeGreaterThanOrEqual(L.poses * L.vertices * 2 * 4);
    // pose 0 in the texture is the geometry's own
    const P = L.geometry.getAttribute('position');
    for (const v of [0, 7, L.vertices - 1]) {
      expect(data[v * 8]).toBeCloseTo(P.getX(v), 6);
      expect(data[v * 8 + 2]).toBeCloseTo(P.getZ(v), 6);
    }
    // pose 2 is another pose of the same parts: built again it matches
    const parts2 = partsOf(a.spec.build(2 / 4));
    const o = ((2 * L.vertices + 0) * 2) * 4;
    expect(data[o]).toBeCloseTo(parts2[0].pos[0], 6);
    expect(data[o + 1]).toBeCloseTo(parts2[0].pos[1], 6);
    // and the legs moved between poses
    let moved = 0;
    for (let v = 0; v < L.vertices; v++) if (Math.abs(data[v * 8 + 2] - data[(2 * L.vertices + v) * 8 + 2]) > 1e-3) moved++;
    expect(moved).toBeGreaterThan(L.vertices * 0.05);
  });
  test('poses of every kind share a layout', () => {
    for (const id of ['juggernaut', 'splitter', 'aegis']) {
      const s = foeSpec(id)!;
      const keys = Array.from({ length: s.frames }, (_, i) => layoutKey(partsOf(s.build(i / s.frames))));
      expect(new Set(keys).size).toBe(1);
    }
  });
  test('the thinned levels keep the lights', () => {
    const s = foeSpec('medic')!;
    const parts = partsOf(s.build(0));
    const T = thin(parts, 80, 0.2, 0.05);
    let lit = 0;
    for (let i = 0; i < T.count; i++) { const l = parts[T.partOf[i]].look; if (l.er + l.eg + l.eb > 0.05) lit++; }
    expect(lit).toBeGreaterThan(0);
  });
  test('built in slices: one builder call or one level a step', () => {
    const L = new FoeLibrary();
    L.need(['swarmling', 'swarm', 'nothing']);
    expect(L.pending()).toEqual(['swarm']);
    let steps = 0;
    while (!L.ready('swarm')) { L.step(0); steps++; }
    // 4 poses, 3 levels, the finish
    expect(steps).toBe(8);
    expect(L.pending()).toEqual([]);
    expect(L.get('swarmling')!.id).toBe('swarm');
  });
});
