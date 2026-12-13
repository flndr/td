// Build every enemy and boss pose without a browser and print what the models cost: triangles, meshes and
// materials of the full model, triangles after each level of detail, whether the poses share one vertex layout,
// and build time per kind (concept/docs/next/WORLD3D_PHASE0.md, CROWD).
//
//   bun scripts/foe-tris.ts            every kind
//   bun scripts/foe-tris.ts grunt aegis   only these
//   bun scripts/foe-tris.ts --json     the same as JSON
import { FOE_IDS, FoeLibrary, foeArtReady, foeSpec } from '../src/rpg/fight3d/foe-art';

const args = process.argv.slice(2);
const json = args.includes('--json');
const ids = args.filter((a) => !a.startsWith('--'));
await foeArtReady;
const lib = new FoeLibrary();
const rows: Record<string, unknown>[] = [];
for (const id of ids.length ? ids : FOE_IDS) {
  const s = foeSpec(id);
  if (!s) { rows.push({ id, error: 'no model' }); continue; }
  // the first build of a module pays for its materials: build pose 0 once untimed
  const t0 = performance.now();
  const a = lib.build(id)!;
  const ms = performance.now() - t0;
  const perPose = [] as number[];
  for (let p = 0; p < s.frames; p++) { const t1 = performance.now(); s.build(p / s.frames); perPose.push(performance.now() - t1); }
  rows.push({
    id: a.id, frames: s.frames, boss: s.boss,
    meshes: a.source.meshes, materials: a.source.materials, tris: a.source.triangles,
    lod0: a.lods[0].triangles, lod1: a.lods[1].triangles, lod2: a.lods[2].triangles,
    shared: a.posesShared, height: +a.height.toFixed(3), radius: +a.radius.toFixed(3),
    buildMs: +ms.toFixed(1), poseMs: +(perPose.reduce((x, y) => x + y, 0) / perPose.length).toFixed(1),
    texKB: Math.round(a.lods.reduce((x, l) => x + (l.poseTex ? (l.poseTex.image.data as Float32Array).byteLength : 0), 0) / 1024),
  });
}
if (json) console.log(JSON.stringify(rows, null, 1));
else {
  const cols = ['id', 'frames', 'meshes', 'materials', 'tris', 'lod0', 'lod1', 'lod2', 'shared', 'height', 'radius', 'buildMs', 'poseMs', 'texKB'];
  console.log(cols.map((c) => c.padStart(c === 'id' ? 12 : 8)).join(''));
  for (const r of rows) console.log(cols.map((c) => String(r[c] ?? r.error ?? '').padStart(c === 'id' ? 12 : 8)).join(''));
  const ok = rows.filter((r) => !r.error) as { lod0: number; lod1: number; lod2: number; buildMs: number }[];
  console.log(`\n${ok.length} kinds; build ${ok.reduce((a, r) => a + r.buildMs, 0).toFixed(0)} ms in all`);
}
