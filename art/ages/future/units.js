// Future Age swarm: seven ordinary kinds, the champion (a two-legged walker) and the boss (the Harvester).
// Builders take a walk phase in [0, 1) and return a Group with its nose to +Z. All red team: red armour
// panels and red lights; graphite and dark glass for the parts between.
import * as K from '../../kit/index.js';
const { THREE, TEAM, TEAM_DARK, TEAM_LIGHT } = K;

const redA = () => K.paint(TEAM, { panels: 0, rough: 0.45, wear: 0.3 });
const redP = () => K.paint(TEAM, { panels: 0.1, rough: 0.45, wear: 0.3 });
const redD = () => K.paint(TEAM_DARK, { panels: 0, rough: 0.5, wear: 0.2 });
const gph = () => K.surface('plain', 0x2a2d31, { rough: 0.5, metal: 0.3, grime: 0.2, edge: 1.1, wear: 0 });
const visor = () => K.glass(0x1a2128);
const redL = (i = 2.2) => K.glow(0xff3a24, i);

/** Full helmet with a dark wrap-around visor (the trooper's head). */
function suitHelmet(mat) {
  return (head) => {
    const h = K.sphere(0.047, mat, 0, 0.006, -0.002, 16); h.scale.set(1, 0.95, 1.05); head.add(h);
    const v = K.box(0.07, 0.022, 0.03, visor(), 0.008, 0, -0.004, 0.03); head.add(v);
    head.add(K.box(0.014, 0.034, 0.05, mat, 0.006, 0, 0.03, -0.004)); // crest ridge
  };
}
/** Compact pulse carbine in the right hand. */
function carbine(hand, len = 0.2) {
  const r = K.group(); r.position.set(0, -0.01, 0.02); r.rotation.x = 1.0; hand.add(r);
  r.add(K.box(0.03, 0.04, len, gph(), 0.008, 0, -0.01, len * 0.2));
  r.add(K.box(0.032, 0.012, len * 0.4, redD(), 0.003, 0, 0.026, len * 0.1));
  r.add(K.at(K.sphere(0.011, redL(2.4)), 0, 0.01, len * 0.72));
  return r;
}

// mite: trooper in a light suit
export function trooper(phase = 0) {
  const h = K.humanoid({ phase, pose: 'carry', pack: false, headgear: suitHelmet(redA()), mats: { boots: gph(), gear: gph() } });
  // chest plate and a small power pack with a red light
  h.body.add(K.box(0.11, 0.07, 0.03, redP(), 0.012, 0, 0.03, 0.03));
  h.body.add(K.box(0.075, 0.08, 0.04, gph(), 0.012, 0, 0.02, -0.06));
  h.body.add(K.at(K.sphere(0.01, redL(2.6)), 0, 0.09, -0.08));
  carbine(h.handR, 0.2);
  return h.g;
}

export const UNITS = {
  mite: { name: 'Trooper', build: trooper, frames: 4, stride: 0.42, size: 0.27 },
};
export const BOSS = null;
