// The light geometry of a tower part for the overview (part of the 3D chunk). The art's parts are three.js
// geometries that keep their own parameters (a cylinder its radius and segments, a lathe its profile, an extrusion
// its outline and bevel); each is made again with fewer segments around and no bevel, and put where the original
// stands: the original was made from those parameters and then moved, turned or scaled (geometry.translate,
// rotateX ...), which is an affine map from the freshly made one to it, found by least squares over the vertices.
// A part whose vertices were changed otherwise (a taper, a lumpy surface) keeps its geometry. art/ is not edited.
import * as THREE from 'three';

/** Segments around a round part at the light level: about one per this many tiles of its circumference, at least
 *  MIN_ROUND and at most MAX_ROUND (and never more than it had). A barrel of radius 0.03 gets 6, of 0.08 gets 10. */
const ROUND_STEP = 0.05, MIN_ROUND = 6, MAX_ROUND = 10;
const roundSegs = (r: number, had: number): number => Math.min(had, Math.max(MIN_ROUND, Math.min(MAX_ROUND, Math.ceil((2 * Math.PI * Math.abs(r)) / ROUND_STEP))));

type P = Record<string, unknown>;
/** The same kind of geometry made again from (changed) parameters, or null for kinds not known here. */
function remake(geo: THREE.BufferGeometry, light: boolean): THREE.BufferGeometry | null {
  const p = (geo as unknown as { parameters?: P }).parameters;
  if (!p) return null;
  const n = (k: string): number => p[k] as number;
  switch (geo.type) {
    case 'CylinderGeometry': {
      const segs = light ? roundSegs(Math.max(n('radiusTop'), n('radiusBottom')), n('radialSegments')) : n('radialSegments');
      return new THREE.CylinderGeometry(n('radiusTop'), n('radiusBottom'), n('height'), segs, light ? 1 : n('heightSegments'), p.openEnded as boolean, n('thetaStart'), n('thetaLength'));
    }
    case 'LatheGeometry': {
      const pts = p.points as THREE.Vector2[];
      const r = pts.reduce((m, v) => Math.max(m, Math.abs(v.x)), 0);
      return new THREE.LatheGeometry(pts, light ? roundSegs(r, n('segments')) : n('segments'), n('phiStart'), n('phiLength'));
    }
    case 'CircleGeometry':
      return new THREE.CircleGeometry(n('radius'), light ? roundSegs(n('radius'), n('segments')) : n('segments'), n('thetaStart'), n('thetaLength'));
    case 'SphereGeometry': {
      const w = light ? roundSegs(n('radius'), n('widthSegments')) : n('widthSegments');
      const h = light ? Math.max(3, Math.min(n('heightSegments'), Math.ceil(w / 2))) : n('heightSegments');
      return new THREE.SphereGeometry(n('radius'), w, h, n('phiStart'), n('phiLength'), n('thetaStart'), n('thetaLength'));
    }
    case 'TorusGeometry': {
      const ts = light ? Math.max(6, Math.min(n('tubularSegments'), Math.ceil(n('tubularSegments') / 2))) : n('tubularSegments');
      return new THREE.TorusGeometry(n('radius'), n('tube'), light ? Math.min(n('radialSegments'), 5) : n('radialSegments'), ts, n('arc'));
    }
    case 'TubeGeometry': {
      const ts = light ? Math.max(4, Math.ceil(n('tubularSegments') / 3)) : n('tubularSegments');
      return new THREE.TubeGeometry(p.path as THREE.Curve<THREE.Vector3>, ts, n('radius'), light ? Math.min(n('radialSegments'), 5) : n('radialSegments'), p.closed as boolean);
    }
    case 'ExtrudeGeometry': {
      const o = { ...(p.options as THREE.ExtrudeGeometryOptions) };
      if (light) {
        // no bevel: the same block, its sides straight (the chamfered outline stays)
        const b = o.bevelEnabled === false ? 0 : (o.bevelThickness ?? 0.2);
        if (b > 0) { o.depth = (o.depth ?? 1) + 2 * b; o.bevelEnabled = false; }
        o.curveSegments = Math.max(2, Math.ceil((o.curveSegments ?? 12) / 2));
        const g = new THREE.ExtrudeGeometry(p.shapes as THREE.Shape[], o);
        if (b > 0) g.translate(0, 0, -b);
        return g;
      }
      return new THREE.ExtrudeGeometry(p.shapes as THREE.Shape[], o);
    }
    default: return null;
  }
}

/** The affine map that takes `from` (vertex by vertex) onto `to`, or null when there is none (vertex counts
 *  differ, or the fit leaves more than a hundredth of a millimetre of a tile). */
function affine(from: THREE.BufferAttribute, to: THREE.BufferAttribute): THREE.Matrix4 | null {
  const N = from.count;
  if (N !== to.count || N < 4) return null;
  // normal equations: A (4x4) = sum p p^T, B (4x3) = sum p q^T, with p = (x, y, z, 1)
  const A = new Float64Array(16), B = new Float64Array(12);
  for (let i = 0; i < N; i++) {
    const p = [from.getX(i), from.getY(i), from.getZ(i), 1], q = [to.getX(i), to.getY(i), to.getZ(i)];
    for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) A[r * 4 + c] += p[r] * p[c]; for (let c = 0; c < 3; c++) B[r * 3 + c] += p[r] * q[c]; }
  }
  const m = new THREE.Matrix4().set(A[0], A[1], A[2], A[3], A[4], A[5], A[6], A[7], A[8], A[9], A[10], A[11], A[12], A[13], A[14], A[15]);
  if (Math.abs(m.determinant()) < 1e-18) return null; // a flat part (a disc): solved below with a made-up depth
  m.invert();
  const e = m.elements; // column-major
  const X = new Float64Array(12);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 4; k++) s += e[k * 4 + r] * B[k * 3 + c]; X[r * 3 + c] = s; }
  const out = new THREE.Matrix4().set(X[0], X[3], X[6], X[9], X[1], X[4], X[7], X[10], X[2], X[5], X[8], X[11], 0, 0, 0, 1);
  const v = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    v.set(from.getX(i), from.getY(i), from.getZ(i)).applyMatrix4(out);
    if (Math.abs(v.x - to.getX(i)) + Math.abs(v.y - to.getY(i)) + Math.abs(v.z - to.getZ(i)) > 1e-5) return null;
  }
  return out;
}

/** A flat part (a disc): the plane's own map from two in-plane directions and its normal. */
function affineFlat(from: THREE.BufferAttribute, to: THREE.BufferAttribute): THREE.Matrix4 | null {
  // CircleGeometry lies in z = 0: add the normal as the third direction on both sides
  const N = from.count;
  if (N !== to.count || N < 3) return null;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  a.fromBufferAttribute(to, 0); b.fromBufferAttribute(to, 1); c.fromBufferAttribute(to, 2);
  const nTo = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  a.fromBufferAttribute(from, 0); b.fromBufferAttribute(from, 1); c.fromBufferAttribute(from, 2);
  const nFrom = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
  if (nTo.lengthSq() < 1e-20 || nFrom.lengthSq() < 1e-20) return null;
  nTo.normalize(); nFrom.normalize();
  const f2 = new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3), t2 = new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3);
  for (let i = 0; i < N; i++) { f2.setXYZ(i, from.getX(i), from.getY(i), from.getZ(i)); t2.setXYZ(i, to.getX(i), to.getY(i), to.getZ(i)); }
  f2.setXYZ(N, from.getX(0) + nFrom.x, from.getY(0) + nFrom.y, from.getZ(0) + nFrom.z);
  // the scale across the plane is taken as the in-plane scale (between the first two vertices)
  const sf = Math.hypot(from.getX(1) - from.getX(0), from.getY(1) - from.getY(0), from.getZ(1) - from.getZ(0));
  const st = Math.hypot(to.getX(1) - to.getX(0), to.getY(1) - to.getY(0), to.getZ(1) - to.getZ(0));
  const k = sf > 0 ? st / sf : 1;
  t2.setXYZ(N, to.getX(0) + nTo.x * k, to.getY(0) + nTo.y * k, to.getZ(0) + nTo.z * k);
  return affine(f2, t2);
}

/** The light geometry of an art part (positions and normals, indexed or not as the original was), or null when
 *  it cannot be made lighter (then the original is used). */
export function lightPart(geo: THREE.BufferGeometry): THREE.BufferGeometry | null {
  let canon: THREE.BufferGeometry | null, low: THREE.BufferGeometry | null;
  try { canon = remake(geo, false); low = canon ? remake(geo, true) : null; } catch { return null; }
  if (!canon || !low) return null;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  // the original may have been made flat (toNonIndexed) after it was made: compare the same way
  const cpos = (geo.index || !canon.index ? canon : canon.toNonIndexed()).attributes.position as THREE.BufferAttribute;
  const M = affine(cpos, pos) ?? (geo.type === 'CircleGeometry' ? affineFlat(cpos, pos) : null);
  canon.dispose();
  if (!M) { low.dispose(); return null; }
  const lowN = low.index ? low.index.count : low.attributes.position.count;
  const hadN = geo.index ? geo.index.count : pos.count;
  if (lowN >= hadN) { low.dispose(); return null; }
  low.applyMatrix4(M);
  for (const k of Object.keys(low.attributes)) if (k !== 'position' && k !== 'normal') low.deleteAttribute(k);
  if (!geo.index) {
    // the art's flat solids: every facet its own plane, as the original
    const flat = low.index ? low.toNonIndexed() : low;
    flat.computeVertexNormals();
    return flat;
  }
  return low;
}
