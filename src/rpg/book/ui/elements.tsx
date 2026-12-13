// Chapter 5: the elements. The rules in plain sentences around numbers read from ELEMENT_RULES and ELEMENT_LIMITS,
// the eight meters, the specification's examples of combinations, and the eight elements: one open at a time (eight
// buttons), each with its mark, colour, meter, role, what it is good against, its base effect with numbers and its
// three branches as compact lists. An element whose data is still a stub shows as "being built".
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import type { ElementDef, ElementId, NodeDef } from '../../contract';
import { ELEMENT_HEX, EMark, StepMark } from '../../ui/emark';
import {
  COMBOS, EL, ELEMENT_IDS, ELEMENT_LIMITS, ELEMENT_RULES, KEYSTONES_REACHABLE, POINT_LEVELS, POINTS_TOTAL, STEP_WORD, STEPS_PER_TREE,
  baseOf, branchesOf, designedCount, elMechText, elName, elStub, mechOf, rootOf, stepCost,
} from '../elements';
import { RULES, nodeName, wname } from '../derive';
import { jump } from '../state';
import { Chip, Pending } from './common';

/** The element open in the chapter (one at a time: a phone screen holds one tree). */
export const openElement = signal<ElementId>(ELEMENT_IDS.find((e) => !elStub(e)) ?? ELEMENT_IDS[0]);

/** The element's colour: the data's own when it is a colour code, else the screens' (the data may say it in words). */
export const elHex = (id: ElementId): string => { const c = EL(id)?.colour ?? ''; return /^#[0-9a-f]{3,8}$/i.test(c) ? c : ELEMENT_HEX[id] ?? '#d6dde8'; };
export const elStyle = (id: ElementId): Record<string, string> => ({ '--c': elHex(id) });
export const stepAnchor = (id: string): string => 'en-' + id.replace(/[^a-zA-Z0-9]+/g, '-');

/** Open an element (and a step of it) and scroll there. */
export function showElement(id: ElementId, node?: string): void {
  openElement.value = id;
  jump(node ? stepAnchor(node) : 'el-open');
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const words = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);

function Rules(): JSX.Element {
  const R = ELEMENT_RULES;
  const L = ELEMENT_LIMITS;
  const all = R.branches * R.branchCost;
  const resist = L.resist;
  return (
    <>
      <h3 id="el-rules">The rules</h3>
      <ul class="bk-bullets">
        <li><b>One element per tower, from level {R.level}.</b> It comes after the form (level {RULES.keystoneLevel}): a tower needs its form and level {R.level}.</li>
        <li><b>The choice is free</b> and gives the element's base effect at once.</li>
        <li><b>The tree has its own points.</b> One element point at every {R.points.every === 2 ? 'even' : `${R.points.every}th`} level from {R.points.from} to {R.points.to}: {POINTS_TOTAL} in all at level {RULES.levelCap} (levels {POINT_LEVELS.join(', ')}). They never come from the {RULES.levelCap} build points of lanes, form and second weapon.</li>
        <li><b>{cap(words(R.branches))} branches of {words(R.branchNodes)} steps</b>, bought in order: an attribute, then a mechanic and its enhancements, the keystone last. A step has up to {Math.max(R.ranks.attribute, R.ranks.enhancement, R.ranks.mechanic)} ranks of {R.cost.attribute} {R.cost.attribute === 1 ? 'point' : 'points'}; the keystone is {R.ranks.keystone} rank of {R.cost.keystone} points. A whole branch costs {R.branchCost}, the shortest way to its keystone {R.keystonePath}.</li>
        <li><b>{POINTS_TOTAL} points buy one whole branch, or {words(KEYSTONES_REACHABLE)} keystones by the shortest way</b>{KEYSTONES_REACHABLE < R.branches ? <>, never all {words(R.branches)} ({R.branches * R.keystonePath} points)</> : null}. The whole tree would cost {all}.</li>
        <li><b>Changed or removed between waves only</b>, free: the element points come back. Not while a wave is running.</li>
        <li><b>Damage decides, not fire rate.</b> How strongly a tower applies its element depends on its damage: a hit applies the share of the tower's damage a second that it is, so a fast gun and a slow one fill a meter at about the same pace. Others reached by a blast, a chain or a pierce get a smaller share (a blast {pct(L.apply.share.explosion)}, a chain {pct(L.apply.share.chain)}, a pierce {pct(L.apply.pierce)}).</li>
        <li><b>Every gun carries an element the same way</b>, with no element code of its own: what an attack reaches decides the share. On the {wname('plasma')}, its shots are the main target, the other shots of a {nodeName('p:plasma/storm')} fan are second projectiles ({pct(L.apply.share.projectile)}), the Storm's blasts are explosions ({pct(L.apply.share.explosion)}) and every tick of a plasma field is a weapon's zone ({pct(L.apply.share.zone)}): so a field keeps applying the tower's element to everyone standing in it.</li>
        <li><b>Elemental damage is sized from the damage that got through armour</b> (and the shield); the build-up is not cut by armour.</li>
        <li><b>Up to {L.contributions} towers share one meter</b> on an enemy, and the strongest decides what happens at a threshold or a death. A fifth tower pushes out the weakest.</li>
        <li><b>Champions and bosses resist.</b> A Champion takes {pct(resist.champion)} of the build-up, a boss {pct(resist.boss)}; every other enemy takes all of it. Freezing counts as a stun under the boss rule.</li>
      </ul>
    </>
  );
}

function Meters(): JSX.Element {
  return (
    <>
      <h3 id="el-meters">The eight meters</h3>
      <p>Each element has one meter with its own name, so no word means two things.</p>
      <ul class="bk-meters">
        {ELEMENT_IDS.map((id) => {
          const d = EL(id);
          return (
            <li key={id} style={elStyle(id)}>
              <EMark el={id} kind="meter" size={20} cls="bk-elmk" />
              <b>{d?.meter ?? '?'}</b>
              <span><EMark el={id} size={14} cls="bk-elmk" /> {elName(id)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Combos(): JSX.Element {
  return (
    <>
      <h3 id="el-combos">Combinations come from the fight</h3>
      <p>There are no written reactions between elements. An enemy can carry all eight at once, and towers help each other through what they leave on the enemies and on the ground. The owner's specification gives these examples:</p>
      <ul class="bk-combos">
        {COMBOS.map((c) => (
          <li key={c.name}>
            <p class="bk-combo-t"><b>{c.name}:</b> {c.towers.map((t, i) => (
              <span key={i} class="bk-combo-tw" style={elStyle(t.el)}>
                <EMark el={t.el} size={14} cls="bk-elmk" />{elName(t.el)} {t.weapon ? wname(t.weapon) : 'tower'} with {t.keystone}{i < c.towers.length - 1 ? ', ' : ''}
              </span>
            ))}</p>
            <p class="bk-combo-w">{c.what}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

function Picker(): JSX.Element {
  return (
    <div class="bk-elpick" role="group" aria-label="Choose an element">
      {ELEMENT_IDS.map((id) => (
        <button key={id} id={`el-${id}`} class={`bk-elbtn${openElement.value === id ? ' is-on' : ''}`} style={elStyle(id)} aria-pressed={openElement.value === id} onClick={() => { openElement.value = id; }}>
          <EMark el={id} size={22} cls="bk-elmk" />
          <span>{elName(id)}</span>
          {elStub(id) ? <small>being built</small> : null}
        </button>
      ))}
    </div>
  );
}

function Step({ d, n, i }: { d: ElementDef; n: NodeDef; i: number }): JSX.Element {
  const key = n.kind === 'keystone';
  const last = n.ranks[n.ranks.length - 1];
  const grants = (n.grants ?? []).map((g) => mechOf(d, g)).filter((m): m is NonNullable<typeof m> => !!m);
  return (
    <li id={stepAnchor(n.id)} class={`bk-step k-${n.kind}`}>
      <div class="bk-step-h">
        <span class="bk-step-n" aria-hidden="true">{key ? '★' : i + 1}</span>
        <span class="bk-step-t"><b>{n.name}</b><small><StepMark kind={n.kind as 'attribute'} size={13} /> {STEP_WORD[n.kind] ?? n.kind} · {stepCost(n)}</small></span>
      </div>
      {n.ranks.length > 1 ? (
        <ol class="bk-step-r">{n.ranks.map((r, k) => <li key={k}><i>{k + 1}</i>{r.text}</li>)}</ol>
      ) : <p class="bk-step-1">{n.ranks[0]?.text}</p>}
      {grants.map((m) => <p key={m.id} class="bk-step-m"><b>{m.name}:</b> {elMechText(d, m, last?.mods ?? [])}</p>)}
    </li>
  );
}

function ElementPanel({ id }: { id: ElementId }): JSX.Element {
  const d = EL(id);
  const stub = elStub(id);
  const head = (
    <div class="bk-elhead">
      <span class="bk-elbig"><EMark el={id} size={40} cls="bk-elmk" label={`${elName(id)} mark`} /></span>
      <div>
        <h3 class="bk-elname">{elName(id)} {stub ? <Chip tone="warn">being built</Chip> : null}</h3>
        <p class="bk-small">{d?.colour && !d.colour.startsWith('#') ? `Colour: ${d.colour} · ` : ''}Meter: <EMark el={id} kind="meter" size={14} cls="bk-elmk" /> <b>{d?.meter ?? '?'}</b></p>
      </div>
    </div>
  );
  if (!d || stub) {
    return (
      <div class="bk-elpanel" id="el-open" style={elStyle(id)}>
        {head}
        <Pending>{elName(id)} is being built: its numbers and texts are not in the data yet. It appears here by itself when they land.</Pending>
        {d ? (
          <>
            <p>{d.line}</p>
            {branchesOf(d).map((b) => <p key={b.id} class="bk-small"><b>{b.name}</b>: {b.nodes.map((n) => n.name).join(', ')}</p>)}
          </>
        ) : null}
      </div>
    );
  }
  const root = rootOf(d);
  const base = baseOf(d);
  const st = new Map(d.stats.map((s) => [s.id, s]));
  const meterLine = [d.status.buildup, d.status.max, d.status.seconds].map((sid) => st.get(sid)).filter((s): s is NonNullable<typeof s> => !!s);
  const num = (sid: string): string => elMechText(d, { id: '', name: '', text: `{${sid}}`, stats: [] });
  return (
    <div class="bk-elpanel" id="el-open" style={elStyle(id)}>
      {head}
      <p class="bk-lead">{d.line}</p>
      <dl class="bk-eldl">
        <div><dt>Role</dt><dd>{d.role}</dd></div>
        <div><dt>Good against</dt><dd>{d.counters.join(', ')}</dd></div>
        {meterLine.length === 3 ? <div><dt>{d.meter}</dt><dd>{num(meterLine[0].id)} a second of fire, at most {num(meterLine[1].id)}, lasts {num(meterLine[2].id)} after the last build-up</dd></div> : null}
      </dl>
      <div class="bk-elbase">
        <p><span class="bk-lbl">Base effect, free with the element</span><b>{root?.ranks[0]?.text ?? d.line}</b></p>
        {base ? <p>{elMechText(d, base)}</p> : null}
      </div>
      <div class="bk-branches">
        {branchesOf(d).map((b) => (
          <section key={b.id} class="bk-branch" aria-label={`${b.name} branch`}>
            <h4>{b.name}</h4>
            <p class="bk-small">{b.focus}. {b.full} points in full, {b.toKeystone} to the keystone.</p>
            <ol class="bk-steps">{b.nodes.map((n, i) => <Step key={n.id} d={d} n={n} i={i} />)}</ol>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ElementsChapter(): JSX.Element {
  const n = ELEMENT_IDS.length;
  const done = designedCount();
  return (
    <section id="elements" class="bk-chapter">
      <p class="bk-kicker">Chapter 5</p>
      <h2>Elements</h2>
      <p class="bk-lead">The third layer of a tower, after its weapon and its form: one element out of {words(n)}, each with its own tree. Elements add mechanics, not plain damage: meters that build up on enemies, blasts at a threshold, things that happen when an enemy dies, zones on the ground, effects that spread, and gravity that moves enemies along the lane.</p>
      <div class="bk-facts">
        <div><span class="bk-fact-n">{done}/{n}</span><span>elements in the game</span></div>
        <div><span class="bk-fact-n">{ELEMENT_RULES.level}</span><span>level to take one</span></div>
        <div><span class="bk-fact-n">{POINTS_TOTAL}</span><span>element points at level {RULES.levelCap}</span></div>
        <div><span class="bk-fact-n">{STEPS_PER_TREE}</span><span>steps a tree</span></div>
      </div>
      <Rules />
      <Meters />
      <Combos />
      <h3 id="el-list">The {words(n)} elements</h3>
      <p class="bk-small">Tap an element to open it. Each step shows its kind, ranks and cost, and the text of every rank; the keystone is last, marked ★.</p>
      <Picker />
      <ElementPanel id={openElement.value} />
    </section>
  );
}

/** For the search: every element, step and mechanic with a way to open it. */
export function elementDocs(): { title: string; where: string; body: string; go: () => void }[] {
  const out: { title: string; where: string; body: string; go: () => void }[] = [];
  for (const id of ELEMENT_IDS) {
    const d = EL(id);
    if (!d) continue;
    out.push({ title: d.name, where: 'Element', body: [d.line, d.role, d.meter, d.counters.join(', ')].join(' · '), go: () => showElement(id) });
    for (const n of d.nodes) {
      if (n.kind === 'root') continue;
      out.push({ title: n.name, where: `${d.name} tree`, body: n.ranks.map((r) => r.text).join(' · '), go: () => showElement(id, n.id) });
    }
    for (const m of d.mechanics) out.push({ title: m.name, where: `Mechanic · ${d.name}`, body: elMechText(d, m), go: () => showElement(id) });
  }
  return out;
}
