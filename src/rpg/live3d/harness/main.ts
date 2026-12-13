// The tower kit's own harness (dev server only: /src/rpg/live3d/harness/index.html). A square-tile 3D board with
// towers at given tiles and aims under the light rig, the counts per frame, the build times of every combination,
// and stills beside the baked portraits. Query: ?n=8|24 towers, ?turn=0 still heads, ?every=0 shadow pass only
// when something turned, ?stills=0 no stills, ?all=0 skip building every combination.
import * as THREE from 'three';
import { loadStage3, loadTowerKit, type TowerKind } from '../index';
import { RPG_ART } from '../../art/manifest';
import { LATE_TOWERS } from '../../live/page/late-towers';

const q = new URLSearchParams(location.search);
const out = document.getElementById('out')!;
const log: string[] = [];
const say = (s: string): void => { log.push(s); out.textContent = log.join('\n'); };
const H: Record<string, unknown> = {};
(window as unknown as { __h: unknown }).__h = H;

const FIRST: TowerKind[] = [
  { weapon: 'gunner', spec: 'plain', secondary: null },
  { weapon: 'gunner', spec: 'rapid', secondary: 'arc' },
  { weapon: 'cannon', spec: 'heavy', secondary: null },
  { weapon: 'missile', spec: 'plain', secondary: null },
  { weapon: 'railgun', spec: 'plain', secondary: null },
  { weapon: 'arc', spec: 'plain', secondary: null },
  { weapon: 'beam', spec: 'plain', secondary: null },
  { weapon: 'plasma', spec: 'plain', secondary: null },
];

async function main(): Promise<void> {
  const t0 = performance.now();
  const K = await loadTowerKit();
  const stage = await loadStage3();
  say(`chunk loaded in ${Math.round(performance.now() - t0)} ms`);
  const kinds = K.allKinds();
  const n = Number(q.get('n') ?? 8);
  const list: TowerKind[] = [];
  if (n === 24) for (const t of LATE_TOWERS) list.push({ ...t });
  else for (let i = 0; i < n; i++) list.push(i < 8 ? FIRST[i] : kinds[(i * 7) % kinds.length]);
  if (q.get('far') === '1') K.setTowerDetail('far');
  if (q.get('far') === '2') K.setTowerDetail('least');
  if (q.get('shadowfull') === '1') K.setShadowDetail('full');

  // ---- the scene: square tiles, 10 x 14 board
  const W = 900, Hh = 700;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, Hh);
  document.getElementById('scene')!.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a111e);
  const hz = Number(q.get('hz') ?? 0);
  const rig = K.addLightRig(scene, renderer, hz ? { shadowHz: hz } : {});
  const every = q.get('every') !== '0' && !hz;
  if (!hz) rig.shadowEveryFrame(every);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 14).rotateX(-Math.PI / 2).translate(5, 0, 7), new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.GridHelper(14, 14, 0x2a3850, 0x2a3850);
  grid.position.set(5, 0.002, 7);
  scene.add(grid);
  const camera = new THREE.PerspectiveCamera(34, W / Hh, 0.1, 100);
  camera.position.set(5, 13, 19);
  camera.lookAt(5, 0, 7.5);
  const tb = performance.now();
  K.prepareTowers(list);
  const tPrep = performance.now() - tb;
  const towers = list.map((k, i) => {
    const t = K.makeTower(k);
    const c = (i * 3) % 10, r = 1 + Math.floor((i * 3) / 10) * (n > 8 ? 1 : 2);
    t.object.position.set(c + 0.5, 0, r + 0.5);
    t.setGrow(1 + 0.3 * ((i % 4) / 3));
    scene.add(t.object);
    return t;
  });
  const inst = Number(q.get('inst') ?? 0);
  const bases = inst >= 1 ? K.makeTowerBases() : null;
  if (bases) scene.add(bases.object);
  const heads = inst >= 2 ? K.makeTowerHeads() : null;
  if (heads) scene.add(heads.object);
  say(`${n} towers: models built in ${Math.round(tPrep)} ms`);

  // ---- frames: heads turn toward a wandering point; counts per frame; our own JavaScript time
  const turning = q.get('turn') !== '0';
  renderer.info.autoReset = true;
  let frames = 0, jsMs = 0;
  const target = new THREE.Vector3();
  const mv: THREE.Vector3[] = [];
  const counts: { calls: number; triangles: number }[] = [];
  await new Promise<void>((done) => {
    const step = (): void => {
      const a = performance.now();
      const tt = frames * 0.05;
      target.set(5 + Math.cos(tt) * 4, 0.3, 7 + Math.sin(tt * 1.3) * 6);
      if (turning) {
        for (const t of towers) t.aimAt(target, { dt: 1 / 30 });
        if (!every) rig.moved();
      }
      rig.update((frames * 1000) / 60); // as if at 60 frames a second
      for (const t of towers) t.muzzles(mv);
      bases?.update(towers);
      heads?.update(towers);
      const b = performance.now();
      renderer.render(scene, camera);
      const c = performance.now();
      jsMs += b - a;
      counts.push({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
      void c;
      if (++frames < 20) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  const last = counts[counts.length - 1];
  H.scene = { instancedBases: !!bases, instancedHeads: !!heads, detail: K.towerDetail(), shadow: K.shadowDetail(), shadowHz: hz, shadowDraws: rig.shadowDraws(), towers: n, calls: last.calls, triangles: last.triangles, jsMsPerFrame: jsMs / frames, turning, every };
  // without the shadow pass: one render with the sun's shadow switched off
  rig.sun.castShadow = false; renderer.render(scene, camera);
  H.noShadow = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  rig.sun.castShadow = true; rig.moved(); renderer.render(scene, camera);
  say(`frame: ${last.calls} draw calls, ${Math.round(last.triangles / 1000)}k triangles (shadow pass included); without the shadow pass ${(H.noShadow as { calls: number }).calls} calls; our JavaScript ${(jsMs / frames).toFixed(2)} ms a frame`);
  const per = towers.map((t) => t.box());
  H.tops = per.map((b) => Math.round(b.max.y * 1000) / 1000);
  H.muzzles = towers.slice(0, 3).map((t) => t.muzzles().map((v) => v.toArray().map((x) => Math.round(x * 1000) / 1000)));

  // ---- stills beside the baked portraits
  if (q.get('stills') !== '0') {
    const row = document.getElementById('stills')!;
    const P = RPG_ART.portrait;
    const stills: Record<string, unknown> = {};
    for (const k of [...FIRST, { weapon: 'cannon', spec: 'plain', secondary: 'missile' } as TowerKind]) {
      const a = performance.now();
      const s = stage.portrait(k, 512);
      const ms = performance.now() - a;
      const key = `${k.weapon}/${k.spec}`;
      const hw = k.secondary ? P.layers[`${key}+${k.secondary}`] : undefined;
      const head = P.layers[key];
      const pair = document.createElement('div'); pair.className = 'pair';
      const lab = document.createElement('span'); lab.textContent = `${key}${k.secondary ? '+' + k.secondary : ''} (${ms.toFixed(0)} ms)`;
      const two = document.createElement('div');
      const baked = document.createElement('div'); baked.className = 'stack';
      for (const L of [P.base, head, hw]) if (L) { const im = document.createElement('img'); im.src = '/' + L.image; baked.appendChild(im); }
      s.canvas.className = 'p';
      two.append(baked, s.canvas);
      pair.append(lab, two);
      row.appendChild(pair);
      const sc = 512 / P.size;
      const bb = head?.box;
      stills[key + (k.secondary ? '+' + k.secondary : '')] = { ms: Math.round(ms), box: s.box, ring: s.ring, bakedHeadBox: bb ? { x: bb.x * sc, y: bb.y * sc, w: bb.w * sc, h: bb.h * sc } : null, bakedRing: P.base?.box ? { x: P.base.box.x * sc, y: P.base.box.y * sc, w: P.base.box.w * sc, h: P.base.box.h * sc } : null };
    }
    H.stills = stills;
    say('stills made (left: baked, right: live)');
  }

  // ---- every combination's build time
  if (q.get('all') !== '0') {
    const a = performance.now();
    K.prepareTowers(kinds);
    const total = performance.now() - a;
    const st = K.buildStats();
    const v = Object.values(st);
    const ms = v.map((x) => x.ms).sort((x, y) => x - y);
    H.builds = { combos: v.length, totalMs: Math.round(total), medianMs: ms[ms.length >> 1], p90Ms: ms[Math.floor(ms.length * 0.9)], maxMs: ms[ms.length - 1], meshes: [Math.min(...v.map((x) => x.meshes)), Math.max(...v.map((x) => x.meshes))], triangles: [Math.min(...v.map((x) => x.triangles)), Math.max(...v.map((x) => x.triangles))], perKind: st };
    say(`every combination (${v.length}): median ${ms[ms.length >> 1]} ms, 90th ${ms[Math.floor(ms.length * 0.9)]} ms, slowest ${ms[ms.length - 1]} ms`);
  }
  H.done = true;
}
main().catch((e) => { say('failed: ' + String(e)); H.error = String(e); H.done = true; });
