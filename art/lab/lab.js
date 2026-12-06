import * as K from '../kit/index.js';
import { renderSprite, spriteCanvas, shadowCanvas } from '../kit/engine.js';
const { THREE } = K;

export function testNest(aim = 0.5) {
  const root = K.group();
  const conc = K.concrete();
  root.add(K.octagon(0.44, 0.05, conc, 0.012));
  root.add(K.at(K.bcyl(0.32, 0.03, K.surface('stone', 0x6e6451, { grime: 0.6 })), 0, 0.05, 0));
  root.add(K.at(K.sackRing(0.335, 3, 14, [K.sandbagCloth(0xb6a57c), K.sandbagCloth(0xa8976e), K.sandbagCloth(0x9c8c66)], 7, -Math.PI / 2), 0, 0.05, 0));
  const gun = K.group(); gun.position.set(0, 0.08, 0); gun.rotation.y = aim; gun.scale.setScalar(1.35); root.add(gun);
  const dark = K.gunmetal(), cy = K.paint(K.ROLE_PAINT.shooter);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; gun.add(K.rod([0, 0.15, 0], [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], 0.011, dark)); }
  gun.add(K.box(0.075, 0.065, 0.2, K.steel(), 0.012, 0, 0.17, 0));
  const jacket = K.barrel(0.028, 0.22, dark, 16); jacket.position.set(0, 0.2, 0.1); gun.add(jacket);
  const muz = K.barrel(0.014, 0.08, dark); muz.position.set(0, 0.2, 0.32); gun.add(muz);
  gun.add(K.box(0.075, 0.08, 0.1, cy, 0.01, -0.085, 0.13, 0.01));
  const shield = K.box(0.26, 0.14, 0.018, cy, 0.008, 0, 0.13, 0.17); shield.rotation.x = -0.12; gun.add(shield);
  gun.add(K.at(K.stencil('number', 0.06, 0.04, 0xe8e2cc, { text: '27' }), 0.07, 0.21, 0.18));
  return root;
}

export function lab(a) {
  const t0 = performance.now();
  const s = renderSprite(testNest(), { x0: -0.9, z0: -1.4, w: 1.8, h: 1.9 }, 78, { quality: 1, ss: 3 });
  const s4 = renderSprite(testNest(), { x0: -0.9, z0: -1.4, w: 1.8, h: 1.9 }, 312, { quality: 1, ss: 2 });
  const ms = Math.round(performance.now() - t0);
  const c = document.createElement('canvas'); c.width = 600 + 140; c.height = 600;
  const x = c.getContext('2d'); x.fillStyle = '#3b4a33'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(shadowCanvas(s4, [12, 16, 22], 0.8), 0, 0); x.drawImage(spriteCanvas(s4), 0, 0);
  x.drawImage(shadowCanvas(s, [12, 16, 22], 0.8), 600, 40); x.drawImage(spriteCanvas(s), 600, 40);
  return { 'lab.png': c.toDataURL('image/png'), ms };
}
