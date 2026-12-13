// The shots, plain but right: every streak of light (a bolt in flight, a ray that is there at once, a beam held on
// its target) is one instance of ONE instanced batch, every flash one instance of another: two draw calls for all
// shots of the fight. A streak starts at a muzzle and lies along the barrel's line.
import * as THREE from 'three';

interface Streak { live: boolean; from: THREE.Vector3; dir: THREE.Vector3; len: number; gone: number; speed: number; body: number; thick: number; colour: THREE.Color; life: number; max: number; beam: boolean }
interface Flash { live: boolean; at: THREE.Vector3; size: number; colour: THREE.Color; life: number }

const MAX_STREAKS = 1500, MAX_FLASHES = 500, FLASH_LIFE = 0.14;
const Z = new THREE.Vector3(0, 0, 1);

export class Shots {
  readonly object = new THREE.Group();
  private streakMesh: THREE.InstancedMesh;
  private flashMesh: THREE.InstancedMesh;
  private streaks: Streak[] = [];
  private flashes: Flash[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  /** Streaks and flashes drawn in the last frame. */
  drawn = { streaks: 0, flashes: 0 };

  constructor() {
    const mat = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.streakMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), mat(), MAX_STREAKS);
    this.flashMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat(), MAX_FLASHES);
    for (const im of [this.streakMesh, this.flashMesh]) {
      im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.count = 0;
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      this.object.add(im);
    }
  }

  private streak(): Streak | null {
    let s = this.streaks.find((x) => !x.live);
    if (!s) {
      if (this.streaks.length >= MAX_STREAKS) return null;
      s = { live: false, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, gone: 0, speed: 0, body: 0, thick: 0, colour: new THREE.Color(), life: 0, max: 0, beam: false };
      this.streaks.push(s);
    }
    s.live = true;
    return s;
  }
  /** A bolt: leaves `from` along `dir` (unit) at `speed` tiles a second, `body` long, and ends `len` away. */
  bolt(from: THREE.Vector3, dir: THREE.Vector3, len: number, speed: number, body: number, thick: number, colour: number): void {
    const s = this.streak(); if (!s) return;
    s.from.copy(from); s.dir.copy(dir); s.len = len; s.gone = 0; s.speed = speed; s.body = body; s.thick = thick; s.colour.setHex(colour); s.life = s.max = 0; s.beam = false;
  }
  /** A ray: the whole line at once, fading over `life` seconds. */
  ray(from: THREE.Vector3, dir: THREE.Vector3, len: number, thick: number, colour: number, life: number): void {
    const s = this.streak(); if (!s) return;
    s.from.copy(from); s.dir.copy(dir); s.len = len; s.gone = len; s.speed = 0; s.body = len; s.thick = thick; s.colour.setHex(colour); s.life = s.max = life; s.beam = false;
  }
  /** A beam held for this frame only. */
  beam(from: THREE.Vector3, dir: THREE.Vector3, len: number, thick: number, colour: number): void {
    const s = this.streak(); if (!s) return;
    s.from.copy(from); s.dir.copy(dir); s.len = len; s.gone = len; s.speed = 0; s.body = len; s.thick = thick; s.colour.setHex(colour); s.life = s.max = 0; s.beam = true;
  }
  flash(at: THREE.Vector3, size: number, colour: number): void {
    let f = this.flashes.find((x) => !x.live);
    if (!f) {
      if (this.flashes.length >= MAX_FLASHES) return;
      f = { live: false, at: new THREE.Vector3(), size: 0, colour: new THREE.Color(), life: 0 };
      this.flashes.push(f);
    }
    f.live = true; f.at.copy(at); f.size = size; f.colour.setHex(colour); f.life = FLASH_LIFE;
  }

  /** Moves everything on by dt seconds and writes the instances. `struck` is told where each bolt ended. */
  step(dt: number, struck?: (at: THREE.Vector3, s: { colour: THREE.Color; thick: number }) => void): void {
    let n = 0;
    for (const s of this.streaks) {
      if (!s.live) continue;
      let fade = 1;
      if (s.beam) {
        s.live = false; // drawn this frame, gone the next unless held again
      } else if (s.speed > 0) {
        s.gone += s.speed * dt;
        if (s.gone >= s.len) {
          s.live = false;
          this.p.copy(s.from).addScaledVector(s.dir, s.len);
          if (struck) struck(this.p, s);
          continue;
        }
      } else {
        s.life -= dt;
        if (s.life <= 0) { s.live = false; continue; }
        fade = s.life / s.max;
      }
      const head = Math.min(s.gone, s.len), tail = Math.max(0, head - s.body);
      this.p.copy(s.from).addScaledVector(s.dir, tail);
      this.q.setFromUnitVectors(Z, s.dir);
      this.s.set(s.thick, s.thick, Math.max(0.02, head - tail));
      this.streakMesh.setMatrixAt(n, this.m.compose(this.p, this.q, this.s));
      this.streakMesh.setColorAt(n, this.c.copy(s.colour).multiplyScalar(fade));
      n++;
    }
    this.streakMesh.count = n;
    this.streakMesh.instanceMatrix.needsUpdate = true;
    if (this.streakMesh.instanceColor) this.streakMesh.instanceColor.needsUpdate = true;
    this.drawn.streaks = n;
    let k = 0;
    this.q.identity();
    for (const f of this.flashes) {
      if (!f.live) continue;
      f.life -= dt;
      if (f.life <= 0) { f.live = false; continue; }
      const a = f.life / FLASH_LIFE;
      this.s.setScalar(f.size * (1 + (1 - a) * 0.8));
      this.flashMesh.setMatrixAt(k, this.m.compose(f.at, this.q, this.s));
      this.flashMesh.setColorAt(k, this.c.copy(f.colour).multiplyScalar(a));
      k++;
    }
    this.flashMesh.count = k;
    this.flashMesh.instanceMatrix.needsUpdate = true;
    if (this.flashMesh.instanceColor) this.flashMesh.instanceColor.needsUpdate = true;
    this.drawn.flashes = k;
    this.streakMesh.visible = n > 0;
    this.flashMesh.visible = k > 0;
  }
  /** Bolts in flight now. */
  flying(): number { let n = 0; for (const s of this.streaks) if (s.live && s.speed > 0) n++; return n; }
}
