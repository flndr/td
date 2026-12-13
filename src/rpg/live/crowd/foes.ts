// The enemies the simple way, behind the same calls as CROWD's crowd (src/rpg/fight3d/crowd.ts): used while the
// crowd is still a stub, and as a comparison. Each pose of a kind is merged into one mesh per material and drawn as
// one instanced batch per (kind, pose, material): more draw calls than the crowd's one per kind, far fewer than a
// copy per enemy. The dying sink and fade for 0.4 s where they were; extra copies stand 0.3 tiles to the sides.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CrowdFoe, CrowdFrame, CrowdInfo } from '../../fight3d/crowd';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { trooper, drone, hoverBike, walker, harvester } from '../../../../art/rpg/world/units.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { juggernaut, bulwarkNext, sentinel, revenant, phantom, medicNext } from '../../../../art/rpg/world/next/heavy-energy.js';
// @ts-ignore: plain ES module of the enemy art, no declarations
import { ART_B } from '../../../../art/rpg/world/next/spawner-support.js';

/** What the page needs of whoever draws the enemies (the crowd's own calls). */
export interface FoeDrawer {
  readonly object: THREE.Group;
  prepare(ids: Iterable<string>): void;
  update(foes: ArrayLike<CrowdFoe> | Iterable<CrowdFoe>, camera: THREE.Camera, f: CrowdFrame): void;
  thin(on: boolean): void;
  topOf(e: CrowdFoe): number;
  info(): CrowdInfo;
}

type Build = (phase: number) => THREE.Object3D;
interface Spec { build: Build; frames: number; stride: number }
const B = ART_B as Record<string, Spec>;
const SPECS: Record<string, Spec> = {
  grunt: { build: trooper, frames: 4, stride: 0.42 },
  swarm: { build: drone, frames: 4, stride: 0.36 },
  runner: { build: () => hoverBike(), frames: 1, stride: 1 },
  juggernaut: { build: juggernaut, frames: 4, stride: 0.5 },
  bulwark: { build: bulwarkNext, frames: 4, stride: 0.44 },
  sentinel: { build: (p) => sentinel(p, { pane: 'blue' }), frames: 4, stride: 0.4 },
  revenant: { build: revenant, frames: 4, stride: 0.42 },
  phantom: { build: phantom, frames: 4, stride: 0.6 },
  medic: { build: medicNext, frames: 4, stride: 0.42 },
  splitter: B.splitter, splitling: B.splitling, carrier: B.carrier, drone: B.drone, broodmother: B.broodmother,
  hatchling: B.hatchling, spark: B.spark, guardian: B.guardian,
  champion: { build: walker, frames: 4, stride: 0.7 },
  harvester: { build: harvester, frames: 4, stride: 1.1 },
};
const ALIAS: Record<string, string> = { mite: 'grunt', swarmling: 'swarm', brute: 'bulwark', shield: 'sentinel', healer: 'medic', boss: 'harvester' };
const BOSSES = new Set(['harvester', 'leviathan', 'aegis', 'hive', 'overlord', 'colossus']);
const TIER = (t?: string): number => (t === 'elite' ? 1.2 : t === 'champion' ? 1.35 : 1);
/** The 2D view's size factors (the crowd's default). */
const SCALE = (id: string): number => (BOSSES.has(id) ? 1.7 : id === 'bulwark' ? 1.55 : id === 'splitter' ? 1.5 : 1.6);
const idOf = (e: CrowdFoe): string => {
  const a = e.arch ?? ALIAS[e.kind] ?? e.kind;
  return SPECS[a] ? a : BOSSES.has(a) ? 'harvester' : 'grunt';
};

interface Batch { mesh: THREE.InstancedMesh; geo: THREE.BufferGeometry; mat: THREE.Material; n: number }
interface Kind { spec: Spec; poses: Batch[][]; top: number }
interface Gone { id: string; pose: number; x: number; y: number; yaw: number; s: number; t: number }

function buckets(root: THREE.Object3D): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  root.updateMatrixWorld(true);
  const by = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry || Array.isArray(m.material)) return;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    let b = by.get(m.material.uuid);
    if (!b) { b = { mat: m.material, geos: [] }; by.set(m.material.uuid, b); }
    b.geos.push(g);
  });
  const out: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  for (const b of by.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (geo) out.push({ geo, mat: b.mat });
  }
  return out;
}

export class SimpleFoes implements FoeDrawer {
  readonly object = new THREE.Group();
  private kinds = new Map<string, Kind>();
  private seen = new Map<number, Gone>();
  private next = new Map<number, Gone>();
  private gone: Gone[] = [];
  private last = 0;
  private stats = { alive: 0, drawn: 0, dying: 0, copies: 1, ms: 0 };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  private kind(id: string): Kind {
    let k = this.kinds.get(id);
    if (k) return k;
    const spec = SPECS[id];
    const poses: Batch[][] = [];
    let top = 0.3;
    for (let i = 0; i < spec.frames; i++) {
      const root = spec.build(i / spec.frames);
      if (i === 0) top = new THREE.Box3().setFromObject(root).max.y;
      poses.push(buckets(root).map(({ geo, mat }) => {
        const mesh = new THREE.InstancedMesh(geo, mat, 16);
        mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
        this.object.add(mesh);
        return { mesh, geo, mat, n: 0 };
      }));
    }
    k = { spec, poses, top };
    this.kinds.set(id, k);
    return k;
  }
  private put(b: Batch, m: THREE.Matrix4): void {
    if (b.n >= b.mesh.instanceMatrix.count) {
      const bigger = new THREE.InstancedMesh(b.geo, b.mat, b.mesh.instanceMatrix.count * 2);
      bigger.frustumCulled = false; bigger.castShadow = false; bigger.receiveShadow = true;
      for (let i = 0; i < b.n; i++) { b.mesh.getMatrixAt(i, this.m); bigger.setMatrixAt(i, this.m); }
      this.object.remove(b.mesh); b.mesh.dispose();
      this.object.add(bigger);
      b.mesh = bigger;
    }
    b.mesh.setMatrixAt(b.n++, m);
  }
  private draw(id: string, pose: number, x: number, y: number, yaw: number, s: number, sink: number): void {
    const k = this.kind(id);
    this.q.setFromAxisAngle(this.up, yaw);
    this.p.set(x, -sink, y);
    this.s.setScalar(Math.max(0.001, s));
    this.m.compose(this.p, this.q, this.s);
    for (const b of k.poses[pose % k.poses.length]) this.put(b, this.m);
  }

  prepare(ids: Iterable<string>): void { for (const id of ids) { const a = ALIAS[id] ?? id; if (SPECS[a]) this.kind(a); } }
  thin(_on: boolean): void { /* the simple way has no levels of detail */ }
  topOf(e: CrowdFoe): number { const id = idOf(e); return this.kind(id).top * SCALE(id) * TIER(e.tier ?? e.rank); }

  update(foes: ArrayLike<CrowdFoe> | Iterable<CrowdFoe>, _camera: THREE.Camera, f: CrowdFrame): void {
    const t0 = performance.now();
    const dt = this.last ? Math.min(0.1, Math.max(0, f.now - this.last)) : 0;
    this.last = f.now;
    const copies = Math.max(1, Math.min(3, Math.round(f.copies ?? 1)));
    for (const k of this.kinds.values()) for (const p of k.poses) for (const b of p) b.n = 0;
    const list = (Symbol.iterator in Object(foes) ? foes : Array.from(foes as ArrayLike<CrowdFoe>)) as Iterable<CrowdFoe>;
    let alive = 0, drawn = 0;
    for (const e of list) {
      if (e.alive === false) continue;
      alive++;
      const id = idOf(e), k = this.kind(id);
      const sp = k.spec, n = sp.frames;
      const pose = n > 1 ? Math.floor((e.walk / sp.stride) * n) % n : 0;
      const yaw = Math.atan2(e.hx, e.hy), s = SCALE(id) * TIER(e.tier ?? e.rank);
      for (let c = 0; c < copies; c++) {
        const side = c === 0 ? 0 : c === 1 ? 0.3 : -0.3;
        this.draw(id, pose, e.x - e.hy * side, e.y + e.hx * side, yaw, s, 0);
        drawn++;
      }
      let g = this.seen.get(e.id);
      if (!g) g = { id, pose, x: 0, y: 0, yaw: 0, s: 1, t: 0 };
      g.id = id; g.pose = pose; g.x = e.x; g.y = e.y; g.yaw = yaw; g.s = s;
      this.next.set(e.id, g);
      this.seen.delete(e.id);
    }
    // whoever was here last frame and is not now has died (or reached the gate): it sinks and fades where it was
    for (const g of this.seen.values()) { g.t = 0; this.gone.push(g); }
    this.seen.clear();
    const swap = this.seen; this.seen = this.next; this.next = swap;
    for (let i = this.gone.length - 1; i >= 0; i--) {
      const g = this.gone[i];
      g.t += dt;
      if (g.t >= 0.4) { this.gone[i] = this.gone[this.gone.length - 1]; this.gone.pop(); continue; }
      const k = g.t / 0.4;
      this.draw(g.id, g.pose, g.x, g.y, g.yaw, g.s * (1 - 0.6 * k), k * 0.25);
      drawn++;
    }
    for (const k of this.kinds.values()) for (const p of k.poses) for (const b of p) { b.mesh.count = b.n; b.mesh.visible = b.n > 0; if (b.n) b.mesh.instanceMatrix.needsUpdate = true; }
    this.stats = { alive, drawn, dying: this.gone.length, copies, ms: performance.now() - t0 };
  }

  info(): CrowdInfo {
    let calls = 0, triangles = 0;
    for (const k of this.kinds.values()) for (const p of k.poses) for (const b of p) {
      if (!b.n) continue;
      calls++;
      const g = b.geo, n = g.index ? g.index.count : g.attributes.position.count;
      triangles += (n / 3) * b.n;
    }
    const s = this.stats;
    return { alive: s.alive, drawn: s.drawn, dying: s.dying, copies: s.copies, calls, triangles, byLod: [s.drawn, 0, 0], standIns: 0, kinds: this.kinds.size, pending: 0, ms: s.ms, buildMs: 0, lod: false, culled: 0 };
  }
}
