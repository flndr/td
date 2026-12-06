// Industrial Age swarm (around 1880): red coats and red flags. Seven ordinary kinds, the champion
// (an armoured steam tractor) and the boss (the Ironclad Locomotive). Builders take a walk phase in
// [0, 1) and return a Group with its nose to +Z.
import * as K from '../../kit/index.js';
import { M, ironWheel, chimney, smokePuff } from './lib.js';
const { THREE, TEAM, TEAM_DARK } = K;

const red = (o = {}) => K.paint(TEAM, { panels: 0, rough: 0.6, ...o });
const redP = () => K.paint(TEAM, { panels: 0.12, rough: 0.5 });
const redD = () => K.paint(TEAM_DARK, { panels: 0.1, rough: 0.55 });
const trousers = () => K.paint(0x2c2a30, { panels: 0, rough: 0.75, wear: 0.1 });
const white = () => K.paint(0xd8d2c2, { panels: 0, rough: 0.7 });
const blackM = () => K.paint(0x1e1c1b, { panels: 0, rough: 0.55 });

/** Shako: a tall, slightly flared black cap with a red band and a short peak (our own simple design). */
function shako(head) {
  const b = blackM();
  head.add(K.cyl(0.042, 0.036, 0.06, b, 14, 0, 0.0, 0));
  head.add(K.cyl(0.043, 0.043, 0.012, red(), 14, 0, 0.044, 0));
  const pk = K.box(0.06, 0.008, 0.035, b, 0.003, 0, 0.004, 0.032); pk.rotation.x = 0.25; head.add(pk);
}
/** Crossbelts (white) on the coat: two bands crossing on the chest. */
function crossbelts(body) {
  for (const s of [-1, 1]) { const b = K.box(0.016, 0.15, 0.084, white(), 0.003, 0, -0.07, 0); b.rotation.z = s * 0.55; body.add(b); }
}
/** Rifle with a bayonet, held in the carry pose. */
function rifle(hand, len = 0.24) {
  const r = K.group(); r.position.set(0.0, -0.01, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(K.box(0.02, 0.026, len, K.wood(0x5a3d26, { axis: 'z' }), 0.006, 0, -0.01, len * 0.15));
  r.add(K.box(0.014, 0.016, len * 0.6, K.gunmetal(), 0.004, 0, 0.012, len * 0.32));
  r.add(K.box(0.008, 0.01, 0.07, K.steel(0xb8bcc0), 0.002, 0, 0.012, len * 0.62 + 0.03));
  return r;
}

// mite: line rifleman — red coat, white crossbelts, black shako, rifle with a bayonet
export function rifleman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', pack: true, headgear: shako, mats: { bottom: trousers(), gear: K.cloth(0x4a3a28, { side: THREE.FrontSide }) } });
  crossbelts(h.body);
  rifle(h.handR);
  return h.g;
}

export const UNITS = {
  mite: { name: 'Line Rifleman', build: rifleman, frames: 4, stride: 0.42, size: 0.27 },
};
export const BOSS = null;
