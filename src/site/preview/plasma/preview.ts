// The Plasma preview: a possible seventh gun, its three forms, each firing on a piece of lane.
// Data: concept/docs/next/data/plasma.json (the proposal, concept/docs/next/PLASMA_PREVIEW.md; its `status` is the
// line under the name). Pictures: img/ and art.json, the artist's renders cut by scripts/site-preview-art.ts from
// art/rpg/next/preview.js. The enemies, the board and the fonts come from the game's own folder (rpg/).
// The shared parts are in ../layout.ts, the lane engine in ../lane.js; what is Plasma's own is here: the sections,
// the words, and the four scenes (which enemies walk, what each shot does).
import D from '../../../../concept/docs/next/data/plasma.json';
import ART from './art.json';
import { PREVIEWS } from '../index';
import {
  boardPiece, choices, costTable, enemyGrades, hero, laneUnit, list, mix, pictures, PROPOSED, rhythmStrip,
  section, textFilter, tint, variations, words, type Page, type Variation,
} from '../layout';

const CARD = PREVIEWS.find((p) => p.id === 'plasma')!;
const HEADS = ['plain', 'lance', 'field', 'storm'] as const;
type Head = (typeof HEADS)[number];

/** The artist chose a pink, not the design's magenta: the design's words follow the picture. */
const recolour = (t: string): string => t.replace(/deep magenta \(#C0148C\)/g, 'deep pink').replace(/lighter pink-magenta \(#FF8FE0\)/g, 'lighter pink')
  .replace(/magenta \(#FF5FD2\)/g, 'pink').replace(/white-magenta/g, 'white-pink').replace(/magenta/g, 'pink').replace(/Magenta/g, 'Pink');
const esc = textFilter(recolour, [
  [/The owner decided on 12 December 2026 to keep six guns and drop the Plasma column\. This page does not change that: it shows what a seventh gun would be if the owner says yes\./g,
    'On 12 December 2026 you decided to keep six guns and drop the Plasma column. This page does not change that: it shows what a seventh gun would be if you say yes.'],
  [/; the lead rules\./g, '. Say so if you want another name.'],
]);

/** A small fixed random, the lane engine's own, so the swarm is the same film every loop. */
function rng(seed: number): () => number { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export default function plasma(dir: string): Page {
  const pics = pictures(dir, esc);
  const artist = ART.artist;
  const colour = tint(artist.glow?.chosen ?? D.colour.main);
  const colourAlt = artist.glow?.alternative ? tint(artist.glow.alternative) : null;
  const stormTint = { core: '#FFFFFF', main: mix(colour.main, '#ffffff', 0.35), deep: colour.main };
  const heads = artist.heads as Record<string, string | undefined>;
  const variety = artist.variety as Record<string, string | undefined>;
  const looks = Object.fromEntries(HEADS.map((h) => [h, pics.pick(`img/look-${h}.webp`)])) as Record<Head, string | null>;
  const B = D.base, N = B.numbers;
  const forms = Object.fromEntries(D.forms.map((f) => [f.id, f])) as Record<string, (typeof D.forms)[number]>;

  // ---------------------------------------------------------------- the four scenes (staged: numbers chosen to read well)
  const swarm: [number, string, number][] = [];
  { const r = rng(7); for (let p = 0; p < 4; p++) for (let i = 0; i < 7; i++) swarm.push([p * 2.2 + i * 0.13 + r() * 0.08, 'swarm', (r() - 0.5) * 0.6]); }
  const scenes = {
    plain: { head: 'plain', rate: 2, speed: 7, range: 3.5, dmg: 240, mult: 2.5, dis: 2, kind: 'shot', size: 0.18, tail: 0.3, flash: 0.3, still: 2.4, recoil: 0.05,
      spawn: [[0, 'sentinel', 0], [2.2, 'sentinel', 0.06], [4.4, 'sentinel', -0.05], [6.6, 'sentinel', 0.04]], hp: { sentinel: [1100, 1100, 1] } },
    lance: { head: 'lance', rate: 0.9, speed: 5, range: 4.4, dmg: 1104, mult: 3, dis: 4, kind: 'lance', gather: 0.25, still: 3.05, recoil: 0.09,
      spawn: [[0, 'guardian', 0], [3.4, 'sentinel', 0.05]], hp: { guardian: [3700, 1800, 0.85], sentinel: [1500, 1500, 1] } },
    field: { head: 'field', rate: 0.6, speed: 3, range: 4, dmg: 360, kind: 'orb', reach: 3.3, fieldR: 0.75, fieldT: 3, fieldDps: 288, still: 5.2, recoil: 0.06,
      spawn: [[0, 'grunt', -0.08], [0.55, 'grunt', 0.12], [1.1, 'phantom', -0.02], [1.9, 'grunt', 0.06], [2.6, 'phantom', 0.1], [3.2, 'grunt', -0.1], [3.9, 'grunt', 0.08], [4.6, 'phantom', -0.06]],
      hp: { grunt: [1000, 0, 1], phantom: [1250, 0, 1] } },
    storm: { head: 'storm', rate: 1.6, speed: 9, range: 2.6, dmg: 108, kind: 'fan', fan: 5, spread: 10, blast: 0.4, blastR: 0.4, still: 2.9, recoil: 0.05,
      spawn: swarm, hp: { swarm: [260, 0, 1] } },
  };
  const kinds: Record<string, { speed: number; bar?: number; r?: number; cloak?: boolean }> = {
    sentinel: { speed: 0.62 }, guardian: { speed: 0.42, bar: 0.62, r: 1.25 }, grunt: { speed: 0.72 },
    phantom: { speed: 0.78, cloak: true }, swarm: { speed: 1.05, bar: 0.4 },
  };
  const used = [...new Set(Object.values(scenes).flatMap((s) => s.spawn.map((x) => x[1] as string)))];
  // a piece of the dark board: columns 2.5 to 6.5, rows 3.45 to 6.45; the tower on tile (4, 4), the lane on row 5
  const X0 = 2.5, X1 = 6.5, Y0 = 3.45, Y1 = 6.45;
  const board = boardPiece(X0, X1, Y0, Y1);
  const lane = {
    id: 'plasma', colour, stormTint, board, laneY: 5.5 - Y0,
    tower: { at: [4.5 - X0, 4.5 - Y0], base: ART.board.base, heads: ART.board.heads, facings: ART.facings },
    units: Object.fromEntries(used.map((k) => [k, laneUnit(k)])), kinds, scenes, words: { disrupted: 'Disrupted' },
  };
  const hasLane = (h: string) => !!(ART.board.heads as Record<string, unknown>)[h];

  // ---------------------------------------------------------------- the variations
  const plainNumbers = [
    `${N.damage} damage a shot, ${N.rate} shots a second: ${B.directDps} a second on one target`,
    `Its band: ${D.bands.plain.min} to ${D.bands.plain.max} shots a second`,
    `Range ${N.rangeTiles} tiles`,
    `Shields x${N.shieldMult}; a shield it breaks stays down ${N['plasma.disrupt']} s (Disrupted)`,
    `Shot speed ${B.shotSpeedTiles} tiles a second, aimed at where the target will be`,
    `Critical hits: ${N.crit}% chance, x${N.critMult}`,
    `Targets: ${B.defaultTargeting}`,
  ];
  const captions: Record<Head, string> = {
    plain: 'Watch the shields. Each shot flashes a Sentinel’s shield pink; when the shield breaks, the enemy carries the broken pink ring and its shield cannot come back for 2 s. The gun turns to the next shielded Sentinel and the broken ones walk on bare.',
    lance: 'Watch the muzzle gather its glow, then one heavy shot. The Guardian’s shield cracks into shards and stays down 4 s: the flickering broken ring and the Disrupted timer show it. The next shots go straight into its health.',
    field: 'Watch the slow orb arc onto the lane and burst into a field that lies there 3 s. Every enemy walking in glows at its feet and loses health. A Phantom that fades out cannot be aimed at, yet the field keeps burning it.',
    storm: 'Watch each fan of five shots spread into the swarm. Every shot pops on the first enemy it meets, and its small blast hurts the ones around it. Shots that meet nobody fade at the end of their range.',
  };
  const cols = (id: Head, changes: string, look: string, numbers: string[], good: string[], weak: string[], upsTitle: string, ups: { name: string; text: string }[]): [string, string][] => [
    [id === 'plain' ? 'How it shoots' : 'What changes against the plain gun', `<p>${esc(changes)}</p><details><summary>The look, as designed</summary><p class="fine">${esc(look)}</p></details>`],
    [`Numbers ${PROPOSED}`, list(esc, numbers, 'nums') + (id === 'plain' ? `<details><summary>Why these numbers</summary><p class="fine">${esc(B.derivation)}</p></details>` : '')],
    ['Good against', `${list(esc, good, 'good')}<h4>Weak against</h4>${list(esc, weak, 'weak')}`],
    [esc(upsTitle), `<ol class="ups">${ups.map((u) => `<li><b>${esc(u.name)}</b><span>${esc(u.text)}</span></li>`).join('')}</ol>${id === 'plain' ? `<p class="fine">${esc(B.shape)}</p>` : ''}`],
  ];
  const V: Variation[] = HEADS.map((id) => {
    const f = id === 'plain' ? null : forms[id];
    const name = f?.name ?? D.name;
    return {
      id, name, best: f?.best ?? 'Shields', lead: f?.tagline ?? B.line,
      look: looks[id], lookAlt: `${name}: the tower, a gunmetal base with the ${name} head and its pink glow`,
      artist: heads[id] ?? '', caption: captions[id], lane: hasLane(id),
      cols: f
        ? cols(id, f.whatChanges, f.look, f.numbers, f.goodAgainst, f.weakAgainst, 'Its three upgrades (3 ranks each)', f.upgrades)
        : cols(id, B.deliveryNote, D.plainLook, plainNumbers, [D.identityLong.forWhat], [D.identityLong.badAt], 'Its four lanes (10 steps each)', D.lanes.map((l) => ({ name: l.name, text: l.rule }))),
    };
  });

  // ---------------------------------------------------------------- the other sections
  const boardSize = pics.pick('img/board-size.webp'), boardPhone = pics.pick('img/board-size-phone.webp');
  const half = (rel: string) => Math.round((pics.size(rel)?.w ?? 0) / 2);
  const size = boardSize ? section('size', 'At real size', `${boardPhone ? `<div class="sizephone">${pics.img(boardPhone, 'The four Plasma towers at real phone size on the dark board, four facings each', { style: `width:${half(boardPhone)}px` })}</div>` : ''}
  <details${boardPhone ? '' : ' open'}><summary>Both tile sizes, with labels</summary><div class="sizepic">${pics.img(boardSize, 'The four Plasma towers on the game board at real size, in four facings, at two tile sizes', { style: `width:${half(boardSize)}px;max-width:none` })}</div></details>`,
  { alt: true, narrow: true, sub: 'This is how small the four towers are on a phone: the game’s phone tile is 39 CSS px. The picture is shown at its true size, rows Plasma, Lance, Field and Storm, in four facings.' }) : '';

  const lineup = pics.pick('img/lineup.webp'), lineupPlasma = pics.pick('img/lineup-plasma.webp');
  const family = section('family', 'In the family of guns', `${lineup ? `<div class="lineup">${pics.img(lineup, 'The seven guns side by side: Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam and Plasma')}</div>` : ''}
  ${lineupPlasma ? `<div class="lineup">${pics.img(lineupPlasma, 'The four Plasma towers side by side: Plasma, Plasma Lance, Plasma Field and Plasma Storm')}</div>` : ''}
  <h3>Seven rhythms on one scale</h3>
  <p class="sub">Shots a second, slow on the left, fast on the right (each step of the scale multiplies). Each bar is the gun’s band: the range it always stays in, whatever is bought. ${esc(D.bands.why)}</p>
  ${rhythmStrip(D.compare.map((c) => ({ weapon: c.weapon, rhythm: c.rhythm, band: c.band ?? null, me: c.weapon === D.name })), esc)}
  <h3>How it differs from the six</h3>
  <ul class="cmp">${D.compare.filter((c) => c.vsPlasma).map((c) => `<li><b>${esc(c.weapon)}</b> <span class="sx">shields x${esc(c.shields.replace('x', ''))}</span><p>${esc(c.role)}</p><p class="vs">${esc(c.vsPlasma)}</p></li>`).join('')}</ul>`);

  const forWhat = section('for', 'What it is for: the 13 enemies', enemyGrades(D.table, esc), {
    alt: true, sub: 'Your table of guns against enemies, its Plasma column. ++ very good, + good, ~ workable only with the right form. Each grade comes from a mechanic of the gun, never from a bonus against a named enemy.',
  });

  const gunName: Record<string, string> = { plasma: 'Plasma', gunner: 'Gunner', cannon: 'Cannon', missile: 'Missile Launcher', railgun: 'Railgun', arc: 'Arc', beam: 'Beam' };
  type Pairing = (typeof D.pairings)[number];
  const pairing = (p: Pairing) => `<li class="pr${p.highlight ? ' hi' : ''}"><p class="pn"><b>${esc(p.name)}</b><span>${esc(gunName[p.primary] ?? p.primary)} with ${esc(gunName[p.secondary] ?? p.secondary)} as second weapon</span></p><p>${esc(p.text)}</p>${p.whyFun ? `<p class="fun">${esc(p.whyFun)}</p>` : ''}
  <p class="fine">Gateway: ${esc(p.gateway)}. Lane: ${esc(p.lane)}.</p>
  <ul class="syn">${p.synergies.map((s) => `<li><b>${esc(s.name)}</b> <span class="best">${esc(s.best)}</span> ${esc(s.text)}</li>`).join('')}</ul></li>`;
  const EL: Record<string, string> = { Fire: '#FF5A2A', Frost: '#5FD8FF', Poison: '#5FE05A', Corrosion: '#C8E02A', Electricity: '#FFF07A', Gravity: '#A07BFF', Radiation: '#FFA12A', Void: '#8A7BFF' };
  const elements = D.elements.map((e) => `<li class="el${e.highlight ? ' hi' : ''}" style="--ec:${EL[e.element] ?? '#ccc'}"><p class="eh"><i aria-hidden="true"></i><b>${esc(e.element)}</b>${e.highlight ? '<span class="tag">a showpiece to try first</span>' : ''}</p>
  <p class="show">Showpiece: ${esc(e.showpiece)}</p><p>${esc(e.text)}</p>
  <details><summary>On each form</summary><dl>${HEADS.map((k) => `<dt>${esc(k === 'plain' ? D.name : forms[k].name)}</dt><dd>${esc((e.forms as Record<string, string>)[k])}</dd>`).join('')}</dl></details></li>`).join('');
  const chip = (t: { main: string }, label: string) => `<span class="chip"><i style="background:${t.main}"></i>${esc(label)} ${esc(t.main)}</span>`;
  const lookAlt = pics.pick('img/look-plain-alt.webp'), lookArc = pics.pick('img/look-plain-arc.webp'), lookGunner = pics.pick('img/look-gunner-rapid-plasma.webp');
  const second = D.secondLane;
  const seconds = [
    lookArc && `<figure>${pics.img(lookArc, 'The Plasma tower carrying the Arc as its second weapon')}<figcaption>${esc(variety['look-plain+arc.webp'] ?? 'Plasma carrying the Arc as its second weapon')}</figcaption></figure>`,
    lookGunner && `<figure>${pics.img(lookGunner, 'The Gatling carrying Plasma as its second weapon')}<figcaption>${esc(variety['look-gunner-rapid+plasma.webp'] ?? 'A Gunner carrying Plasma as its second weapon')}</figcaption></figure>`,
  ].filter(Boolean);
  const more = section('more', 'More variety', `${lookAlt && looks.plain ? `<h3>Two colours for the glow</h3>
  <div class="two"><figure>${pics.img(looks.plain, 'The Plasma tower in the chosen glow')}<figcaption>${chip(colour, 'Chosen, rose-pink:')}</figcaption></figure>
  <figure>${pics.img(lookAlt, 'The Plasma tower in the second colour candidate')}<figcaption>${colourAlt ? chip(colourAlt, 'Second candidate, mint:') : 'Second candidate'}</figcaption></figure></div>
  <p class="fine">${esc(artist.glow?.why || D.colour.note)}</p>` : ''}
  <h3>As a second weapon, both ways</h3>
  <p>${esc(second.signature)} ${esc(second.gateway.name)}, from level ${esc(second.gateway.level)} for ${esc(second.gateway.cost)} points: ${esc(second.gateway.text)}.</p>
  ${seconds.length ? `<div class="two">${seconds.join('')}</div>` : ''}
  <p class="fine">${esc(second.how)}</p>
  <h3>Twelve pairings: three to try first</h3>
  <ul class="pairs">${D.pairings.filter((p) => p.highlight).map(pairing).join('')}</ul>
  <details class="all"><summary>Show all twelve pairings</summary><ul class="pairs">${D.pairings.map(pairing).join('')}</ul><p class="fine">${esc(D.pairingWords)}</p></details>
  <h3>The eight elements on Plasma</h3>
  <p class="fine">${esc(D.elementsRule)}</p>
  <ul class="els">${elements}</ul>`);

  const cost = section('cost', 'What adding it would take', `${costTable(D.cost, esc)}
  <h3>What it would not need</h3>
  ${list(esc, D.notNeeded, 'nope')}
  <h3>Three open choices</h3>
  ${choices(D.choices, esc)}
  ${words(D.words, esc)}`, { alt: true, sub: 'About one gun built from scratch: roughly 2,500 to 3,000 new lines and 2.7 hours of baking art.' });

  // `decided` in the data: the owner's decision once it is made (the page then stands as the record of the proposal)
  const decide = section('decide', 'The decision', `<p class="big1">${D.decided ? esc(D.decided) : 'Your call. Reply with one of two: <b>“add Plasma”</b> or <b>“leave it”</b>.'}</p>
  <p class="fine">${esc(D.decisionNote)}</p>`, { narrow: true, cls: 'decide' });

  const top = hero({
    kicker: `BFG · ${esc(CARD.kicker.toLowerCase())}`, name: esc(D.name), status: esc(D.status), identity: esc(D.identity),
    notice: `<b>Every number on this page is ${D.decided ? 'the proposal’s, not the game’s measured value' : 'proposed, not measured'}.</b> ${esc(D.decisionNote)}`,
    jump: [['variations', 'Variations'], ...(boardSize ? [['size', 'Real size'] as [string, string]] : []), ['family', 'Family'], ['for', 'What it is for'], ['more', 'More variety'], ['cost', 'What it takes'], ['decide', 'Decision']],
    picture: pics.img(looks.plain, 'The Plasma tower: a gunmetal base and head with two pink-lit barrels', { cls: 'big', lazy: false }),
  });
  const vars = section('variations', 'Four towers: the gun and its three forms', variations(V, pics, esc, { label: 'Choose a variation', aspect: `${X1 - X0}/${Y1 - Y0}` }), {
    sub: 'At level 12 a Plasma tower takes one of three forms. Tap one to see it fire.',
  });

  return {
    title: `${esc(D.name)} gun preview · BFG`,
    description: esc(`A preview of ${D.name}, ${D.decided ? 'the seventh gun of BFG as it was proposed' : 'a possible seventh gun for BFG'}, and its three forms: ${D.forms.map((f) => f.name).join(', ')}. Each fires on a piece of lane, with its proposed numbers, the enemies it is good against and what adding it would take.`),
    colour, preload: looks.plain, credits: 'BFG design preview. Pictures made in the game’s own art pipeline; enemies and board from the game.',
    body: `${top}\n<main>\n${vars}\n${size}\n${family}\n${forWhat}\n${more}\n${cost}\n${decide}\n</main>`,
    lane,
  };
}
