import * as K from '../kit/index.js';
import { renderSprite, spriteCanvas, shadowCanvas } from '../kit/engine.js';
export function swatch() {
  const mats = [
    ['paint', K.paint(0x4a72cf)], ['steel', K.steel()], ['iron', K.iron()], ['bronze', K.bronze()], ['copper', K.copper()], ['brass', K.brass()], ['gold', K.gold()],
    ['concrete', K.concrete()], ['wood', K.wood()], ['planks', K.planks()], ['bark', K.bark()], ['brick', K.brick()], ['mudBrick', K.mudBrick()], ['masonry', K.masonry()],
    ['stone', K.stone()], ['hide', K.hide()], ['fur', K.fur()], ['thatch', K.thatch()], ['cloth', K.cloth(0x8b2a1f)], ['rope', K.rope()], ['plaster', K.plaster()],
    ['ceramic', K.ceramic()], ['terracotta', K.terracotta()], ['bone', K.bone()], ['glass', K.glass()], ['shell', K.shell()], ['graphite', K.graphite()], ['crystal', K.crystal(0x7fe3e0, { glow: 0x2a8a88 })],
  ];
  const ppt = 156, cw = 150, ch = 170, cols = 7;
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = Math.ceil(mats.length / cols) * ch;
  const x = c.getContext('2d'); x.fillStyle = '#3d4a33'; x.fillRect(0, 0, c.width, c.height);
  mats.forEach(([name, m], i) => {
    const g = K.group(K.box(0.36, 0.3, 0.36, m, 0.02, -0.12, 0, 0.05), K.at(K.cyl(0.13, 0.13, 0.4, m, 24), 0.2, 0, -0.1), K.at(K.sphere(0.1, m), 0.22, 0.1, 0.25));
    const s = renderSprite(g, { x0: -0.48, z0: -0.75, w: 0.96, h: 1.0 }, ppt, { quality: 0, ss: 2 });
    const px = (i % cols) * cw, py = Math.floor(i / cols) * ch;
    x.drawImage(shadowCanvas(s, [12, 16, 22], 0.8), px, py + 10); x.drawImage(spriteCanvas(s), px, py + 10);
    x.fillStyle = '#fff'; x.font = '600 13px sans-serif'; x.fillText(name, px + 6, py + 16);
  });
  return { 'swatch.png': c.toDataURL('image/png') };
}
