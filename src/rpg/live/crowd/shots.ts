// The shots, plain but right: every streak of light (a bolt in flight, a ray, a beam held on its target) is one
// instance of ONE instanced batch, every flash one instance of another: two draw calls for all shots of the fight.
// A streak lies on a line from a muzzle along the barrel. Never thinner than about two pixels of the screen where
// it is, so that it can be seen leaving the barrel even from high above (the owner: "straight bullets from the
// barrel also in birds eye view").
import * as THREE from 'three';

interface Ray { live: boolean; from: THREE.Vector3; dir: THREE.Vector3; len: number; thick: number; colour: number; life: number; max: number }
interface Flash { live: boolean; at: THREE.Vector3; size: number; colour: THREE.Color; life: number }

const MAX_STREAKS = 2000, MAX_FLASHES = 600, FLASH_LIFE = 0.14;
const Z = new THREE.Vector3(0, 0, 1);

export class Shots {
  readonly object = new THREE.Group();
  private streakMesh: THREE.InstancedMesh;
  private flashMesh: THREE.InstancedMesh;
  private rays: Ray[] = [];
  private flashes: Flash[] = [];
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private cam = new THREE.Vector3();
  /** World size of one CSS pixel per unit of distance from the camera (set by begin). */
  private pxPerDist = 0;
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

  /** Starts a frame: the camera and the CSS height of the view (for the thinnest a streak may be). */
  begin(camera: THREE.PerspectiveCamera, cssHeight: number): void {
    this.n = 0;
    this.cam.setFromMatrixPosition(camera.matrixWorld);
    this.pxPerDist = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(200, cssHeight);
  }
  /** The thinnest a streak may be at this point: about two CSS pixels. */
  minThick(at: THREE.Vector3): number { return 2 * this.pxPerDist * at.distanceTo(this.cam); }

  /** One streak this frame: from `from` along `dir` (unit), the part between `a` and `b` tiles along. */
  streak(from: THREE.Vector3, dir: THREE.Vector3, a: number, b: number, thick: number, colour: number, alpha = 1): void {
    if (this.n >= MAX_STREAKS || b <= a) return;
    this.p.copy(from).addScaledVector(dir, a);
    const th = Math.max(thick, this.minThick(this.p));
    // a streak is always clearly longer than it is thick, so that its direction can be read
    if (b - a < th * 4) b = a + th * 4;
    this.q.setFromUnitVectors(Z, dir);
    this.s.set(th, th, Math.max(0.01, b - a));
    this.streakMesh.setMatrixAt(this.n, this.m.compose(this.p, this.q, this.s));
    this.streakMesh.setColorAt(this.n, this.c.setHex(colour).multiplyScalar(alpha));
    this.n++;
  }
  /** A ray: the whole line at once, fading over `life` seconds (drawn by end()). */
  ray(from: THREE.Vector3, dir: THREE.Vector3, len: number, thick: number, colour: number, life: number): void {
    let r = this.rays.find((x) => !x.live);
    if (!r) { if (this.rays.length >= 400) return; r = { live: false, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, thick: 0, colour: 0, life: 0, max: 1 }; this.rays.push(r); }
    r.live = true; r.from.copy(from); r.dir.copy(dir); r.len = len; r.thick = thick; r.colour = colour; r.life = r.max = life;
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
  /** Rays live now. */
  rayCount(): number { let n = 0; for (const r of this.rays) if (r.live) n++; return n; }

  /** Ends the frame: rays and flashes age by dt; everything is written into the two batches. */
  end(dt: number): void {
    for (const r of this.rays) {
      if (!r.live) continue;
      r.life -= dt;
      if (r.life <= 0) { r.live = false; continue; }
      this.streak(r.from, r.dir, 0, r.len, r.thick, r.colour, r.life / r.max);
    }
    const n = this.n;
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
      this.s.setScalar(Math.max(f.size, this.minThick(f.at) * 1.5) * (1 + (1 - a) * 0.8));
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
}
