// Medieval swarm: seven ordinary kinds, the champion (Mounted Knight) and the boss (Siege Tower).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team: red
// tunics, red shields, red banners; skin, wood, iron and steel stay natural.
import * as K from '../../kit/index.js';
import * as L from './lib.js';
const { THREE, TEAM, TEAM_DARK, TEAM_LIGHT } = K;

const tunic = () => K.cloth(TEAM, { grime: 0.2, side: THREE.FrontSide, edge: 0.5 });
const hose = () => K.cloth(TEAM_DARK, { grime: 0.25, side: THREE.FrontSide });
const redPaint = () => K.paint(TEAM, { panels: 0, rough: 0.6 });
const redDark = () => K.paint(TEAM_DARK, { panels: 0, rough: 0.65 });
const steelM = () => K.steel(0x7d8288, { rough: 0.35 });
const ironHat = () => K.steel(0x5a5e63, { rough: 0.45 });
const boots = () => K.surface('plain', 0x3a2a1c, { rough: 0.8, grime: 0.3 });
const shaft = () => L.oak(0x7a5a38, 'y');

/** Kettle hat: iron dome with a broad brim. */
const kettle = (mat) => (head) => {
  const d = K.dome(0.042, mat, 14, 0.5); d.position.y = 0.006; head.add(d);
  head.add(K.cyl(0.064, 0.064, 0.008, mat, 18, 0, 0.002, 0));
};
/** Great helm: flat-topped iron pot over the whole head, a dark eye slit. */
const greatHelm = (mat) => (head) => {
  head.add(K.cyl(0.044, 0.046, 0.08, mat, 14, 0, -0.04, 0));
  head.add(K.cyl(0.03, 0.044, 0.014, mat, 14, 0, 0.04, 0));
  head.add(K.box(0.06, 0.008, 0.012, K.surface('plain', 0x0e0e0e, { grime: 0 }), 0.002, 0, 0.0, 0.04));
};

/** Spear held upright in the right hand (carry pose), point up and slightly forward. */
function spear(hand, len = 0.5) {
  const s = K.group(); s.rotation.set(0.95, 0, 0.35); hand.add(s);
  s.add(K.cyl(0.0075, 0.0075, len, shaft(), 6, 0, -len * 0.3, 0));
  s.add(K.cyl(0.0, 0.016, 0.06, steelM(), 4, 0, len * 0.7, 0));
  return s;
}

// mite: footman with a spear, kettle hat and a small red shield on the left arm
export function footman(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', headgear: kettle(ironHat()), mats: { top: tunic(), bottom: hose(), boots: boots(), gear: K.hide(0x5a4028) } });
  spear(h.handR, 0.52);
  const sh = L.heater(0.085, 0.1, redPaint(), K.paint(0xd8d0bc, { panels: 0 }), 0.012);
  sh.position.set(-0.012, 0.0, 0.03); sh.rotation.set(0.95, -0.2, 0.3); h.handL.add(sh);
  return h.g;
}

export const UNITS = {
  mite: { name: 'Footman', build: footman, frames: 4, stride: 0.4, size: 0.27 },
};
export const BOSS = null;
