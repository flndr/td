// Portraits for the tower page: the same models, camera projection and light as the board, rendered large
// (PORTRAIT.size px square) at one fixed three-quarter aim, as registered layers on one canvas:
//   base.webp (with its ground shadow), <weapon>/<spec>.webp (head, cut by the base, with its shadows on the
//   base and the ground), <weapon>/<spec>+<secondary>.webp (hardware, cut by head and base, with its shadows).
// Draw them back to front at the same position and size.
import { yawFor, markOccluders } from '../kit/engine.js';
import { encode } from '../kit/pack.js';
import { render } from './render.js';
import { overLayer, withGround, toCanvas } from './layers.js';

/** Portrait canvas, window (screen tiles around the tile centre) and the aim of the head (board direction). */
export const PORTRAIT = { size: 1536, win: { x0: -0.62, z0: -1.18, w: 1.76, h: 1.76 }, aim: [1, 0.22] };
const PPT = PORTRAIT.size / PORTRAIT.win.w;
const SHADOW_K = 0.62;
const OPT = { quality: 1, ss: 2 };
const CMP = { quality: 1, ss: 1, glow: false };

async function T() { return import('./tower.js?' + Date.now()); }
const b64 = (s) => 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(s)));

function edgeCheck(s, name, errors) {
  const { W, H, rgba } = s;
  for (let x = 0; x < W; x++) for (const y of [0, 1, H - 2, H - 1]) if (rgba[(y * W + x) * 4 + 3] > 24) { errors.push(`${name}: touches the top or bottom edge of the portrait canvas`); return; }
  for (let y = 0; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) if (rgba[(y * W + x) * 4 + 3] > 24) { errors.push(`${name}: touches the left or right edge of the portrait canvas`); return; }
}
function emptyCheck(s, name, errors) { let n = 0; for (let i = 3; i < s.rgba.length; i += 4) if (s.rgba[i] > 8) n++; if (n < 200) errors.push(`${name}: empty layer`); }

export async function portraitBase() {
  const { assemble } = await T();
  const t0 = performance.now();
  const t = await assemble('gunner', 'plain', null); t.turn.visible = false;
  const S = render(t.root, PORTRAIT.win, PPT, OPT);
  const L = withGround(S, SHADOW_K), errors = [];
  edgeCheck(L, 'portrait base', errors); emptyCheck(L, 'portrait base', errors);
  const enc = encode(toCanvas(L), { format: 'png' });
  return {
    'public/art/rpg/portrait/base.webp': enc.url,
    'art/rpg/.cache/portrait-base.json': b64(JSON.stringify({ key: 'base', image: 'art/rpg/portrait/base.webp', bytes: enc.bytes })),
    errors, result: `portrait base ${(enc.bytes / 1024).toFixed(1)} KB, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** The head of weapon/spec and, for each secondary in the list, its hardware on that head. */
export async function portraitHead({ weapon = 'gunner', spec = 'plain', secondaries = [] } = {}) {
  const { assemble } = await T();
  const t0 = performance.now();
  const yaw = yawFor(...PORTRAIT.aim);
  const out = {}, errors = [];
  const make = async (sec, o) => { const t = await assemble(weapon, spec, sec); t.turn.rotation.y = yaw; if (o) o(t); return t; };
  // head over base
  const S = render((await make(null, (t) => { t.turn.visible = false; })).root, PORTRAIT.win, PPT, CMP);
  const A = render((await make(null, (t) => markOccluders(t.base, true))).root, PORTRAIT.win, PPT, OPT);
  const B = render((await make(null, (t) => markOccluders(t.turn, true))).root, PORTRAIT.win, PPT, CMP);
  const head = overLayer(A, S, B, { k: SHADOW_K });
  edgeCheck(A, `portrait ${weapon}/${spec}`, errors); emptyCheck(head, `portrait ${weapon}/${spec}`, errors);
  const eh = encode(toCanvas(head), { format: 'png' });
  out[`public/art/rpg/portrait/${weapon}/${spec}.webp`] = eh.url;
  const entries = [{ key: `${weapon}/${spec}`, image: `art/rpg/portrait/${weapon}/${spec}.webp`, bytes: eh.bytes }];
  // hardware over head and base
  if (secondaries.length) {

    for (const sec of secondaries) {
      // S2: base and head with the hardware present but invisible (same bounds, same shadow maps as B2)
      const S2 = render((await make(sec, (t) => { t.hw.visible = false; })).root, PORTRAIT.win, PPT, CMP);
      const A2 = render((await make(sec, (t) => { markOccluders(t.base, true); markOccluders(t.head, true); })).root, PORTRAIT.win, PPT, OPT);
      const B2 = render((await make(sec, (t) => markOccluders(t.hw, true))).root, PORTRAIT.win, PPT, CMP);
      const hw = overLayer(A2, S2, B2, { k: SHADOW_K });
      edgeCheck(A2, `portrait ${weapon}/${spec}+${sec}`, errors); emptyCheck(hw, `portrait ${weapon}/${spec}+${sec}`, errors);
      const e = encode(toCanvas(hw), { format: 'png' });
      out[`public/art/rpg/portrait/${weapon}/${spec}+${sec}.webp`] = e.url;
      entries.push({ key: `${weapon}/${spec}+${sec}`, image: `art/rpg/portrait/${weapon}/${spec}+${sec}.webp`, bytes: e.bytes });
    }
  }
  out[`art/rpg/.cache/portrait-${weapon}-${spec}.json`] = b64(JSON.stringify(entries));
  out.errors = errors;
  out.result = `portraits ${weapon}/${spec} (+${secondaries.join(',') || 'none'}): ${entries.map((e) => (e.bytes / 1024).toFixed(0) + ' KB').join(', ')}, ${Math.round(performance.now() - t0)} ms`;
  return out;
}
