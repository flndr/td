// The shared parts of a preview page (src/site/preview/<id>/): the page's frame (head, fonts, a bar back to the
// site, the footer, the lane engine), the text filters, pictures with their sizes, the game's own sprites, and the
// sections every preview of a gun, an enemy or a feature can use: the hero, the variations with a lane each, the
// real size, the rhythm strip, the enemies' grades, the cost, the open choices, the decision.
// A preview's own module (<id>/preview.ts) composes them; the build (build.ts) writes the page. Build time only:
// runs in Bun at site assembly, never in the browser. How to add a preview: concept/docs/PREVIEWS.md.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WORLD_ART as WORLD, type WorldArt, type WorldUnit } from '../../rpg/art/world';

/** From a preview page (preview/<id>/) to the site root. */
export const ROOT = '../../';
/** The game's folder (rpg/): the fonts and the world art the game ships, loaded from there. */
const GAME = ROOT + 'rpg/';

// ---------------------------------------------------------------- words
/**
 * The page speaks to the owner directly: "the owner" in the design data becomes "you". `extra` runs first, for a
 * preview's own sentences that need more than the swap of two words (a verb that changes with them).
 */
export function you(t: string, extra: [RegExp, string][] = []): string {
  for (const [a, b] of extra) t = t.replace(a, b);
  return t
    .replace(/The owner['’]s specification/g, 'Your specification').replace(/the owner['’]s specification/g, 'your specification')
    .replace(/The owner['’]s/g, 'Your').replace(/the owner['’]s/g, 'your')
    .replace(/The owner/g, 'You').replace(/the owner/g, 'you');
}

/** A text filter for one page: its own replacements, then `you()`, then HTML escaping. */
export function textFilter(pre: (s: string) => string = (s) => s, extra: [RegExp, string][] = []): (s: unknown) => string {
  return (s) => you(pre(String(s ?? '')), extra).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------- colours
export type Tint = { core: string; main: string; deep: string };
const HEX = /^#[0-9a-f]{6}$/i;
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
}
/** A glow colour as the lane draws it: a near-white core, the colour, a darker edge. */
export function tint(main: string): Tint {
  if (!HEX.test(main)) throw new Error(`not a colour: ${main}`);
  return { core: mix(main, '#ffffff', 0.88), main: main.toUpperCase(), deep: mix(main, '#000000', 0.3) };
}

// ---------------------------------------------------------------- pictures
/** Width and height of a WebP file, read from its header (no image tool needed). */
export function webpSize(file: string): { w: number; h: number } | null {
  const b = readFileSync(file);
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  return null;
}

/** The pictures of one preview folder (img/...), with their sizes, as HTML. */
export function pictures(dir: string, esc: (s: unknown) => string) {
  const has = (rel: string | null): rel is string => !!rel && existsSync(join(dir, rel));
  const size = (rel: string) => webpSize(join(dir, rel));
  const dims = (rel: string): string => { const s = size(rel); return s ? ` width="${s.w}" height="${s.h}"` : ''; };
  return {
    has, size,
    /** The picture if it is in the folder, else null (its section leaves it out). */
    pick: (rel: string): string | null => (has(rel) ? rel : null),
    img(rel: string | null, alt: string, o: { cls?: string; lazy?: boolean; style?: string } = {}): string {
      if (!has(rel)) return '';
      return `<img src="${rel}" alt="${esc(alt)}"${dims(rel)}${o.style ? ` style="${o.style}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${o.lazy === false ? '' : ' loading="lazy"'} decoding="async">`;
    },
  };
}
export type Pictures = ReturnType<typeof pictures>;

// ---------------------------------------------------------------- the game's own sprites
/** The game's world art (src/rpg/art/world.ts); null only before it is baked. */
const world = (): WorldArt => { if (!WORLD) throw new Error('the game has no world art'); return WORLD; };
const unit = (id: string): WorldUnit => {
  const u = (world().units as Record<string, WorldUnit | undefined>)[id];
  if (!u) throw new Error(`no world art for the unit ${id}`);
  return u;
};
/** Every file of the game's art the page names (the build checks the game ships each one). */
export const gameFiles = new Set<string>();
const gameArt = (p: string): string => { gameFiles.add(p); return GAME + p; };

/** A unit walking west along the lane: its atlas in the game's folder, the frames of that facing, its shadow. */
export function laneUnit(id: string) {
  const u = unit(id);
  const f = u.facings === 16 ? 8 : 4;
  return {
    src: gameArt(u.image), sh: gameArt(u.shadowImage),
    frames: Array.from({ length: u.frames }, (_, i) => u.sprites[f * u.frames + i]),
    shadow: u.shadow.frames[f], shScale: u.shadow.scale, ppt: u.ppt, stride: u.stride,
    top: u.tops ? u.tops[f] : u.top, radius: u.radius,
  };
}

/** A small picture of an enemy (facing the viewer, first frame), cut from the game's atlas by CSS, fitted to `box` px. */
export function enemyIcon(id: string, box = 64): string {
  const u = (WORLD?.units as Record<string, WorldUnit | undefined> | undefined)?.[id];
  if (!u) return '<span class="ei" aria-hidden="true"></span>';
  const fr = u.sprites[(u.facings === 16 ? 2 : 1) * u.frames];
  const k = Math.min(box / fr[2], box / fr[3], 1);
  const n = (v: number) => +(v * k).toFixed(2);
  return `<span class="ei" aria-hidden="true"><i style="width:${n(fr[2])}px;height:${n(fr[3])}px;background-image:url(${gameArt(u.image)});background-size:${n(u.atlas[0])}px ${n(u.atlas[1])}px;background-position:${-n(fr[0])}px ${-n(fr[1])}px"></i></span>`;
}

/** A piece of the game's board, tiles x0..x1 by y0..y1, as the lane's background. */
export function boardPiece(x0: number, x1: number, y0: number, y1: number) {
  const B = world().board, p = B.ppt;
  return { src: gameArt(B.image), rect: [Math.round(x0 * p), Math.round((y0 + 0.5) * p), Math.round((x1 - x0) * p), Math.round((y1 - y0) * p)], tiles: [x1 - x0, y1 - y0] };
}

// ---------------------------------------------------------------- small pieces
export const list = (esc: (s: unknown) => string, a: string[], cls = ''): string => `<ul${cls ? ` class="${cls}"` : ''}>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
export const PROPOSED = '<span class="prop">proposed</span>';

/** A section of the page: a band with a heading. */
export function section(id: string, title: string, body: string, o: { alt?: boolean; narrow?: boolean; sub?: string; cls?: string } = {}): string {
  return `<section class="band${o.alt ? ' alt' : ''}${o.cls ? ' ' + o.cls : ''}" id="${id}" aria-labelledby="h-${id}"><div class="wrap${o.narrow ? ' narrow' : ''}">
  <h2 id="h-${id}">${title}</h2>${o.sub ? `\n  <p class="sub">${o.sub}</p>` : ''}
  ${body}
</div></section>`;
}

// ---------------------------------------------------------------- the hero
export interface Hero { kicker: string; name: string; status: string; identity: string; notice: string; jump: [string, string][]; picture: string }
export function hero(h: Hero): string {
  return `<header class="band hero">
  <div class="wrap herogrid">
    <div class="htext">
      <p class="kicker">${h.kicker}</p>
      <h1>${h.name}</h1>
      <p class="notin">${h.status}</p>
      <p class="ident">${h.identity}</p>
      <p class="notice">${h.notice}</p>
      <nav class="jump" aria-label="Sections">${h.jump.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}</nav>
    </div>
    <div class="hpic">${h.picture}</div>
  </div>
</header>`;
}

// ---------------------------------------------------------------- the variations, each with a lane
export interface Variation {
  id: string; name: string; best: string; lead: string;
  /** Its large picture (img/...), or null. */
  look: string | null; lookAlt: string;
  /** The artist's words for its shape, or ''. */
  artist: string;
  /** What the lane shows; a lane is drawn only when the scene's tower head has art. */
  caption: string; lane: boolean;
  /** The columns under the lane: [title (HTML), body (HTML)]. */
  cols: [string, string][];
}
export function variations(v: Variation[], pics: Pictures, esc: (s: unknown) => string, o: { label: string; aspect: string }): string {
  const maxW = Math.max(1, ...v.map((x) => (x.look ? pics.size(x.look)?.w ?? 0 : 0)));
  // every look at the same scale: the widest fills its box
  const scale = (rel: string | null) => { const w = rel ? pics.size(rel)?.w ?? 0 : 0; return w ? `width:${((w / maxW) * 100).toFixed(1)}%` : ''; };
  const tiles = v.map((x, i) => `<button type="button" class="tile" id="pick-${x.id}" data-v="${x.id}" aria-pressed="${i === 0}" aria-controls="v-${x.id}">
  ${x.look ? `<span class="tpic">${pics.img(x.look, '', { style: scale(x.look), lazy: false })}</span>` : '<span class="noart" aria-hidden="true"></span>'}
  <b>${esc(x.name)}</b><small>${esc(x.best)}</small></button>`).join('');
  const panels = v.map((x, i) => `<article class="var" id="v-${x.id}" data-v="${x.id}"${i ? ' hidden' : ''} aria-label="${esc(x.name)}">
  <div class="vhead">
    <div class="vpic">${pics.img(x.look, x.lookAlt, { cls: 'big', lazy: i !== 0, style: scale(x.look) })}</div>
    <div class="vintro">
      <h3>${esc(x.name)}</h3>
      <p class="lead">${esc(x.lead)}</p>
      ${x.artist ? `<p class="artist">The shape, in the artist’s words: ${esc(x.artist)}</p>` : ''}
    </div>
  </div>
  ${x.lane ? `<figure class="lane" data-v="${x.id}">
    <div class="cv"><canvas style="aspect-ratio:${o.aspect}" aria-label="${esc(`${x.name} firing on a piece of lane`)}" role="img"></canvas>
      <button type="button" class="playbtn" id="play-${x.id}" aria-label="Pause the demonstration">Pause</button></div>
    <figcaption><p>${esc(x.caption)}</p><p class="fine">An illustration of how it would look, not a simulation of its strength.</p></figcaption>
  </figure>` : ''}
  <div class="cols">${x.cols.map(([t, b]) => `<section><h4>${t}</h4>${b}</section>`).join('')}</div>
</article>`).join('');
  return `<div class="tiles" role="group" aria-label="${esc(o.label)}">${tiles}</div>\n${panels}`;
}

// ---------------------------------------------------------------- the rhythm strip (shots a second, log scale)
export interface Rhythm { weapon: string; rhythm: string; band: { min: number; max: number } | null; me?: boolean }
export function rhythmStrip(rows: Rhythm[], esc: (s: unknown) => string): string {
  const LMIN = 0.4, LMAX = 40;
  const pos = (r: number) => ((Math.log(r) - Math.log(LMIN)) / (Math.log(LMAX) - Math.log(LMIN))) * 100;
  const li = rows.map((c) => {
    if (!c.band) return `<li class="rh cont"><span class="rn">${esc(c.weapon)}</span><span class="rt"><i class="rb" style="left:${pos(30).toFixed(1)}%;right:0"></i></span><span class="rv">${esc(c.rhythm)}</span></li>`;
    const a = pos(c.band.min), b = pos(c.band.max);
    const pulse = c.band.min <= 2 ? ` style="--p:${(1 / c.band.min).toFixed(3)}s"` : '';
    return `<li class="rh${c.me ? ' me' : ''}"><span class="rn">${esc(c.weapon)}</span><span class="rt"><i class="rb" style="left:${a.toFixed(1)}%;width:${Math.max(1.5, b - a).toFixed(1)}%"><em class="${pulse ? 'pl' : 'st'}"${pulse}></em></i></span><span class="rv">${esc(c.rhythm)}</span></li>`;
  }).join('');
  const ticks = [0.5, 1, 2, 5, 10, 20].map((t) => `<span style="left:${pos(t).toFixed(1)}%">${t}</span>`).join('');
  return `<div class="rhythm"><div class="axis" aria-hidden="true">${ticks}</div><ul>${li}</ul></div>
  <p class="fine">A blinking dot keeps the gun’s slowest rhythm; faster guns are shown as a steady light.</p>`;
}

// ---------------------------------------------------------------- the enemies' grades
export interface Grade { enemy: string; grade: string; why: string; forms?: string }
const GRADE: Record<string, [string, string]> = { '++': ['very good', 'g2'], '+': ['good', 'g1'], '~': ['workable only with the right form', 'g0'], '-': ['poor', 'g0'] };
export function enemyGrades(rows: Grade[], esc: (s: unknown) => string): string {
  return `<ul class="etable">${rows.map((r) => {
    const [word, cls] = GRADE[r.grade] ?? [r.grade, 'g0'];
    return `<li class="er ${cls}">${enemyIcon(r.enemy.toLowerCase())}
  <div><p class="en"><b>${esc(r.enemy)}</b><span class="gr" aria-label="grade ${esc(r.grade)}, ${esc(word)}">${esc(r.grade)}</span><span class="gw">${esc(word)}</span></p>
  <p>${esc(r.why)}</p>${r.forms ? `<p class="fm">Forms: ${esc(r.forms)}</p>` : ''}</div></li>`;
  }).join('')}</ul>`;
}

// ---------------------------------------------------------------- what it would take, the open choices, the decision
export interface Cost { what: string; size: string; note: string }
export interface Choice { question: string; options: string[]; recommendation: string }
export function costTable(rows: Cost[], esc: (s: unknown) => string): string {
  const cls = (s: string) => /^None/.test(s) ? 's0' : /Large/.test(s) ? 's3' : /Medium/.test(s) ? 's2' : /Small/.test(s) ? 's1' : 'sx';
  return `<div class="tw"><table class="cost"><thead><tr><th scope="col">Part</th><th scope="col">Size</th><th scope="col">What it means</th></tr></thead><tbody>${rows.map((c) =>
    `<tr class="${c.what === 'In all' ? 'all' : ''}"><th scope="row">${esc(c.what)}</th><td><span class="sz ${cls(c.size)}">${esc(c.size)}</span></td><td>${esc(c.note)}</td></tr>`).join('')}</tbody></table></div>`;
}
export function choices(rows: Choice[], esc: (s: unknown) => string): string {
  return `<ol class="choices">${rows.map((c) => `<li class="ch"><h3>${esc(c.question)}</h3><ol class="opt">${c.options.map((o) => `<li>${esc(o)}</li>`).join('')}</ol><p class="rec"><b>Recommended:</b> ${esc(c.recommendation)}</p></li>`).join('')}</ol>`;
}
export function words(rows: { word: string; use: string }[], esc: (s: unknown) => string): string {
  return `<details><summary>Words, one meaning each</summary><dl class="words">${rows.map((w) => `<dt>${esc(w.word)}</dt><dd>${esc(w.use)}</dd>`).join('')}</dl></details>`;
}

// ---------------------------------------------------------------- the page
export interface Page {
  /** For the browser tab: '<name> preview · BFG'. */
  title: string;
  description: string;
  /** The preview's glow: the page's accent colours (--pm, --pc, --pd). */
  colour: Tint;
  /** A picture to fetch first (the hero's), or null. */
  preload: string | null;
  /** The hero and the sections, in order. */
  body: string;
  /** The footer's line. */
  credits: string;
  /** The lane engine's data (lane.js), or null for a page without lanes. */
  lane: Record<string, unknown> | null;
}

const FONTS = [500, 600, 700].map((w) => `@font-face{font-family:'Chakra Petch';font-style:normal;font-weight:${w};font-display:swap;src:url(${GAME}fonts/ChakraPetch-${w}-latin.woff2) format('woff2')}`).join('\n');

export function page(p: Page): string {
  const css = readFileSync(join(import.meta.dir, 'style.css'), 'utf8');
  const js = p.lane ? readFileSync(join(import.meta.dir, 'lane.js'), 'utf8') : '';
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>${p.title}</title>
<meta name="description" content="${p.description}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#070c17">
<link rel="icon" href="${ROOT}icons/favicon-32.png" sizes="32x32" type="image/png">
${p.preload ? `<link rel="preload" as="image" href="${p.preload}">` : ''}
<style>
${FONTS}
:root{--pm:${p.colour.main};--pc:${p.colour.core};--pd:${p.colour.deep}}
${css}
</style>
</head>
<body>
<nav class="site" aria-label="Site"><a class="home" href="${ROOT}">BFG</a><span class="where">Preview</span><a href="${ROOT}#workshop">Workshop</a></nav>
${p.body}
<footer class="band foot"><div class="wrap"><p class="fine">${p.credits} Font: Chakra Petch, SIL Open Font License (<a href="${GAME}fonts/OFL.txt">its licence</a>).</p>
<p class="back"><a href="${ROOT}">The BFG site</a><a href="${ROOT}#workshop">The workshop</a><a href="${GAME}">Play</a></p></div></footer>
${p.lane ? `<script>
{
const LANE = ${JSON.stringify(p.lane)};
${js}
}
</script>` : ''}
</body>
</html>
`;
}
