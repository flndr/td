// Bake an enemy with more facings or walk frames than its model's registry says, without touching the registry's
// file: the entry is changed in memory for this one bake and put back afterwards. Used by art/rpg/world/bake.ts
// (`unit <id> --facings N --frames N`) and so by the bake runner's enemy options (art/rpg/pool.ts --unit-facings,
// --unit-frames). Every module is imported by the same URL its baker uses, so the baker sees the changed entry.
//
// What can change: facings and frames of every id baked by bakeunits.js bakeKind (army.js ARMY) and by
// next/spawner-support.js bakeB (ART_B); frames only for the bosses of next/bosses.js bakeBoss (their facing count is
// a constant in that file, 8).
export async function bakeWith({ mod, fn, arg, facings = null, frames = null }) {
  const A = await import('./army.js');
  const id = arg.kind ?? arg.id;
  const key = A.ALIAS[id] ?? id;
  const undo = [];
  const set = (o, f, v) => { if (o && v != null && o[f] !== undefined && o[f] !== v) { undo.push([o, f, o[f]]); o[f] = v; } };
  const e = A.ARMY[key];
  // a kind with one frame (a hovering vehicle, an overlay) has no walk to divide
  const fr = (o) => (o && o.frames > 1 ? frames : null);
  if (e) { set(e, 'facings', facings); set(e, 'frames', fr(e)); }
  if (fn === 'bakeB' || e?.reg) {
    const B = await import('./next/spawner-support.js');
    const r = B.ART_B[key];
    set(r, 'facings', facings); set(r, 'frames', fr(r));
  }
  if (fn === 'bakeBoss') {
    const N = await import('./next/bosses.js');
    const r = N.NEXT_BOSSES[key];
    if (facings != null && facings !== r.facings) throw new Error(`${key}: the facings of next/bosses.js are fixed at ${r.facings} (F8 in that file); only --frames can change`);
    set(r, 'frames', fr(r));
  }
  try {
    const M = await import(mod);
    return await M[fn](arg);
  } finally { for (const [o, f, v] of undo.reverse()) o[f] = v; }
}
