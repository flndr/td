// Chapters 1 to 4: the idea and the rules, the roster, and per weapon its primary tree and its tree as a
// secondary mastery.
import type { JSX } from 'preact';
import { LATER_WEAPONS, type NodeKind, type WeaponId } from '../../contract';
import { DELIVERY_WORDS, KIND_LABEL, NODES, PATHS, RULES, W, WEAPON_IDS, fmt, isStub, mechText, modText, nodeCost, primaryTree, secondaryTree, STATS, wname } from '../derive';
import { OWNER_ROSTER, PILLARS, VISION_LINE, ruling } from '../owner';
import { Chip, Mechanics, Pending, TreeAndList } from './common';
import { KindIcon } from './tree';

/* ---------- 1. idea and rules ---------- */

const KIND_RULE: Record<NodeKind, { what: string; cost: string }> = {
  attribute: { what: 'A number goes up.', cost: '1 point per rank' },
  mechanic: { what: 'Adds or changes a behaviour of the attack.', cost: '1 to 3 points per rank' },
  gateway: { what: 'First node of a secondary tree: opens that mastery and gives the pairing\'s inherited mechanic at once.', cost: '2 points' },
  keystone: { what: 'Specialization: transforms the weapon (primary tree) or the lent mechanic (secondary tree). Has a trade-off.', cost: '4 to 5 points' },
  hybrid: { what: 'In a pairing\'s tree: needs points in both trees and ties them together.', cost: '2 to 5 points' },
  hybridKeystone: { what: 'In a pairing\'s tree: the big transformation of the combined attack, with a trade-off.', cost: '4 to 5 points' },
};

const OPEN: { topic: string; question: string }[] = [
  { topic: 'Points', question: 'Level cap 40, one point per level: is that the right size for a tower?' },
  { topic: 'Experience', question: 'Towers learn by fighting, and gold can buy experience: is that how a tower should grow?' },
  { topic: 'Reset', question: 'May a player take a tower\'s points back in the game, and at what price?' },
  { topic: 'Setting', question: 'One science-fiction world for the whole game: yes?' },
  { topic: 'Name', question: 'What is the game called?' },
];
const ALSO = ['First roster', 'Secondary mastery', 'Keystones'];

export function RulesChapter(): JSX.Element {
  const cap = RULES.levelCap;
  let xpAll = 0;
  const xp: { lv: number; v: number }[] = [];
  try {
    for (let l = 1; l < cap; l++) { const v = RULES.xpToNext(l); xpAll += v; if ([1, 5, 10, 20, 30, cap - 1].includes(l)) xp.push({ lv: l, v }); }
  } catch { /* shown as unknown */ }
  const observed = (k: NodeKind): string => {
    const costs = [...NODES.values()].filter((n) => n.def.kind === k).flatMap((n) => n.def.cost ?? []);
    if (!costs.length) return 'none yet';
    const lo = Math.min(...costs), hi = Math.max(...costs);
    const count = [...NODES.values()].filter((n) => n.def.kind === k).length;
    return `${count} node${count === 1 ? '' : 's'}, ${lo === hi ? lo : `${lo}–${hi}`} per rank`;
  };
  return (
    <section id="rules" class="bk-chapter">
      <p class="bk-kicker">Chapter 1</p>
      <h2>The idea and the rules</h2>
      <p class="bk-lead">{VISION_LINE}</p>
      <ol class="bk-pillars">
        {PILLARS.map((p, i) => <li key={i}><b>{p.title}</b> {p.text}</li>)}
      </ol>

      <h3 id="rules-points">Levels and points</h3>
      <div class="bk-facts">
        <div><span class="bk-fact-n">{cap}</span><span>level cap</span></div>
        <div><span class="bk-fact-n">{RULES.pointsPerLevel}</span><span>point per level</span></div>
        <div><span class="bk-fact-n">{cap * RULES.pointsPerLevel}</span><span>points at level {cap}</span></div>
        <div><span class="bk-fact-n">{xpAll ? Math.round(xpAll).toLocaleString('en-US') : '?'}</span><span>experience to reach level {cap}</span></div>
      </div>
      <p>A new tower is level 1 with 1 point; the root of its tree is already owned. Every level also gives, by itself: <b>{RULES.perLevel.map(modText).join(', ') || 'nothing'}</b>, on every weapon, so a level with an unspent point is never a dead level.</p>
      {xp.length ? <p class="bk-small">Experience to the next level: {xp.map((x) => `level ${x.lv}: ${x.v.toLocaleString('en-US')}`).join(' · ')}.</p> : null}

      <h3 id="rules-kinds">Node kinds and costs</h3>
      <div class="bk-kinds">
        {(Object.keys(KIND_RULE) as NodeKind[]).map((k) => (
          <div key={k} class="bk-kindrow">
            <KindIcon kind={k} tone={k.startsWith('hybrid') ? 'x' : k === 'gateway' ? 's' : 'p'} size={30} />
            <div>
              <p><b>{KIND_LABEL[k]}</b> · <span class="bk-cost">{KIND_RULE[k].cost}</span></p>
              <p>{KIND_RULE[k].what}</p>
              <p class="bk-small">In the data now: {observed(k)}.</p>
            </div>
          </div>
        ))}
      </div>
      <p>A node can have 1 to 5 ranks; each rank costs its own points and its text is the node's whole effect at that rank.</p>

      <h3 id="rules-gates">When things open</h3>
      <ul class="bk-bullets">
        <li><b>Secondary mastery:</b> from tower level {RULES.gateway.level}, through its gateway node for {RULES.gateway.cost} points. A tower picks one secondary weapon for life; the gateway gives that pairing's inherited mechanic at once.</li>
        <li><b>Specialization keystones</b> (primary tree, and the optional ones of a secondary tree): from level {RULES.keystoneLevel}, and only with 8 points in the keystone's own path.</li>
        <li><b>Hybrid keystones</b> (a pairing's tree): from level {RULES.hybridKeystoneLevel}.</li>
        <li>Hybrid nodes need points in <b>both</b> trees: the primary (often one path of it) and the secondary.</li>
      </ul>

      <h3 id="rules-excl">What excludes what</h3>
      <ul class="bk-bullets">
        <li>One secondary mastery per tower; no third mastery and no separate element system.</li>
        <li>The three keystones of a primary tree exclude each other: one specialization per tower.</li>
        <li>The keystones of a secondary tree, where it has two, exclude each other.</li>
        <li>The hybrid keystones of one pairing exclude each other: one synergy per tower.</li>
        <li>Ordinary nodes never exclude anything: a tower that follows one path may still buy the ordinary nodes of the others.</li>
        <li>Pairings are directional: the primary's attack carries the secondary's mechanic, so A + B is a different tower from B + A.</li>
      </ul>

      <h3 id="rules-open">Open decisions for the owner</h3>
      <p>The lead ruled these provisionally (VISION.md). Each is a question only the owner can answer.</p>
      <div class="bk-open">
        {OPEN.map((o) => (
          <div key={o.topic} class="bk-q">
            <p class="bk-q-q"><span class="bk-q-tag">{o.topic}</span>{o.question}</p>
            <p class="bk-q-r"><span class="bk-lbl">Ruled for now</span>{ruling(o.topic) ?? 'No ruling found in VISION.md.'}</p>
          </div>
        ))}
      </div>
      <p class="bk-small">Also provisional: {ALSO.map((t) => `${t.toLowerCase()} (${ruling(t) ?? '—'})`).join(' ')}</p>
    </section>
  );
}

/* ---------- 2. roster ---------- */

export function RosterChapter(): JSX.Element {
  return (
    <section id="roster" class="bk-chapter">
      <p class="bk-kicker">Chapter 2</p>
      <h2>The roster</h2>
      <p>Six weapons for the first roster: thirty directional pairings. Each lends one signature mechanic when another tower takes it as its secondary mastery.</p>
      <div class="bk-roster">
        {WEAPON_IDS.map((w) => <RosterCard key={w} w={w} />)}
      </div>
      <h3 id="roster-later">Later</h3>
      <p>Candidates the owner's document names, kept for later. No data yet; their lines are the owner's own.</p>
      <div class="bk-later">
        {LATER_WEAPONS.map((l) => {
          const o = OWNER_ROSTER[l.id];
          return (
            <div key={l.id} class="bk-latercard">
              <p class="bk-later-n">{l.name} <Chip tone="muted">later</Chip></p>
              {o ? <><p>{o.attack}</p><p class="bk-small">Lends: {o.signature}. Paths: {o.paths}.</p></> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RosterCard({ w }: { w: WeaponId }): JSX.Element {
  const d = W(w);
  const stub = isStub(w);
  const core = ['damage', 'rate', 'range', 'crit', 'critMult'];
  return (
    <a class={`bk-rcard${stub ? ' is-stub' : ''}`} href={`#w-${w}`} onClick={(e) => { e.preventDefault(); document.getElementById(`w-${w}`)?.scrollIntoView(); }}>
      <div class="bk-rcard-h">
        <h3>{wname(w)}</h3>
        {stub ? <Chip tone="warn">being designed</Chip> : <Chip tone="ok">designed</Chip>}
      </div>
      <p class="bk-rline">{stub ? OWNER_ROSTER[w]?.attack ?? '' : d.line}</p>
      {!stub ? <p class="bk-small">{DELIVERY_WORDS[d.delivery] ?? d.delivery}.{d.directDps?.note ? ` ${d.directDps.note}` : ''}</p> : null}
      {!stub ? (
        <dl class="bk-base">
          {core.map((id) => (
            <div key={id}><dt>{STATS.get(id)?.label ?? id}</dt><dd>{d.base?.[id] != null ? fmt(STATS.get(id), d.base[id]) : '—'}</dd></div>
          ))}
          <div class="is-dps"><dt>Direct DPS</dt><dd>{d.base?.damage != null && d.base?.rate != null ? Math.round(d.base.damage * d.base.rate) : '—'}</dd></div>
        </dl>
      ) : null}
      <p class="bk-sig"><span class="bk-lbl">Lends as secondary</span>{stub ? OWNER_ROSTER[w]?.signature ?? '—' : d.secondary?.signature}</p>
      <p class="bk-specs">{PATHS[w].map((p) => <span key={p.id}><i>{p.name}</i> → <b>{p.keystoneName}</b></span>)}</p>
    </a>
  );
}

/* ---------- 3 and 4. one weapon ---------- */

export function WeaponChapter({ w, index }: { w: WeaponId; index: number }): JSX.Element {
  const d = W(w);
  const stub = isStub(w);
  const pt = primaryTree(w);
  const st = secondaryTree(w);
  return (
    <section id={`w-${w}`} class="bk-chapter bk-weapon">
      <p class="bk-kicker">Chapter 3.{index + 1}</p>
      <h2>{wname(w)}</h2>
      {stub ? (
        <Pending>The {wname(w)} is being designed: its designer has not delivered the file yet. The owner's line: “{OWNER_ROSTER[w]?.attack ?? '—'}”, lending “{OWNER_ROSTER[w]?.signature ?? '—'}”, paths {PATHS[w].map((p) => p.keystoneName).join(', ')}.</Pending>
      ) : (
        <>
          <p class="bk-lead">{d.line}</p>
          <p class="bk-small">{DELIVERY_WORDS[d.delivery] ?? d.delivery}.{d.directDps?.note ? ` ${d.directDps.note}` : ''} Base: {Object.entries(d.base ?? {}).map(([k, v]) => `${STATS.get(k)?.label ?? k} ${fmt(STATS.get(k), v)}`).join(', ')}.</p>
          {d.mechanics?.length ? (
            <details class="bk-fold">
              <summary>The {wname(w)}'s mechanics ({d.mechanics.length})</summary>
              {d.mechanics.map((m) => <p key={m.id} class="bk-mech"><b>{m.name}</b> — {mechText(m)}</p>)}
            </details>
          ) : null}
          <h3 id={`w-${w}-primary`} class="bk-treeh t-p"><span class="bk-swatch" />Primary tree</h3>
          <p class="bk-small">The nodes are numbered in reading order; the number in the drawing is the number in the list.</p>
          <TreeAndList tree={pt} tone="p" label={`${wname(w)} primary tree`} />

          <h3 id={`w-${w}-secondary`} class="bk-treeh t-s"><span class="bk-swatch" />As a secondary mastery</h3>
          <SecondaryIntro w={w} />
          {st.nodes.length > 1 ? <TreeAndList tree={st} tone="s" label={`${wname(w)} secondary tree`} /> : <Pending>The secondary tree has only its gateway yet.</Pending>}
        </>
      )}
    </section>
  );
}

function SecondaryIntro({ w }: { w: WeaponId }): JSX.Element {
  const s = W(w).secondary;
  const gate = s?.nodes?.[0];
  return (
    <div class="bk-secintro">
      <p><span class="bk-lbl">Lends</span><b class="bk-sigbig">{s?.signature}</b></p>
      <p>Any other tower can take this mastery from level {RULES.gateway.level}. The gateway{gate ? ` (${gate.name}, ${nodeCost(gate)} points)` : ''} opens it; what it gives at once is written in each pairing (chapter 4). Two paths: {(s?.paths ?? []).map((p) => p.name).join(' and ') || '—'}.</p>
      {s?.mechanics?.length ? <Mechanics ids={s.mechanics.map((m) => m.id)} title="Its mechanics" /> : null}
    </div>
  );
}
