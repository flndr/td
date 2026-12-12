// The element layer on the tower screens (concept/docs/next/SCREENS_ELEMENTS.md, the owner's decisions in
// concept/docs/BFG_OWNER_DECISIONS.md): the Element row of the Build screen, and the third tab: the eight elements
// to choose from (a stub is listed, greyed, "not built yet"), one element's page, the chosen element's tree as three
// tracks of five steps under a root card, the step sheets, and changing or removing the element (between waves
// only, free, the points come back). Every name and text comes from the data and the model; the screens type none.
// Steps are bought here only (the owner: no buying from the board): the + of a branch buys the next rank along its
// track; a mechanic or a keystone opens its sheet first.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { ELEMENT_IDS, type ElementDef, type ElementId, type NodeDef, type NodeId, type Offer, type OfferLine, type TowerBuild } from '../contract';
import { ELEMENTS } from '../data';
import { elementChangeBlocked, elementOptions, offer, treeNodes } from '../model';
import { TowerFrame, elementReady, wname } from './common';
import { useUi, type Ui } from './ctx';
import { EMark, Gem, StepMark, elStyle, type StepKind } from './emark';
import { IcCheck, IcLock } from './icons';

/* ---------------------------------------------------------------- reading the model */

/** One branch of a tree: its five steps in order with their offers. */
interface Branch { id: string; name: string; focus: string; steps: { n: NodeDef; o: Offer }[] }

function branchesOf(b: TowerBuild, def: ElementDef, waveRunning: boolean): Branch[] {
  const nodes = treeNodes(`e:${def.id}`);
  return def.branches.map((br) => ({
    id: br.id, name: br.name, focus: br.focus,
    steps: nodes.filter((n) => n.branch === br.id).sort((x, y) => x.row - y.row).map((n) => ({ n, o: offer(b, n.id, { waveRunning }) })),
  }));
}
const kindOf = (n: NodeDef): StepKind => (n.kind as StepKind);
const KIND_WORD: Record<StepKind, string> = { root: 'The root', attribute: 'Attribute', enhancement: 'Enhancement', mechanic: 'New mechanic', keystone: 'Keystone' };
/** The step the + of a branch buys or opens: the first one below its top rank (null: the branch is full). */
const nextOf = (br: Branch) => br.steps.find((s) => s.o.rankNow < s.o.rankMax) ?? null;
/** A mechanic not yet unlocked and every keystone get a look first (their sheet), never a blind tap. */
const needsLook = (s: { n: NodeDef; o: Offer }): boolean => s.n.kind === 'keystone' || (s.n.kind === 'mechanic' && s.o.rankNow === 0);
const pts = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;
function waveRunning(ui: Ui): boolean { return ui.host.element?.waveRunning() ?? false; }

/* ---------------------------------------------------------------- the Build screen's row */

/** The Element section of the Build screen, right after the form's upgrades. */
export function ElementRow(): JSX.Element | null {
  const ui = useUi();
  const b = ui.build.value;
  const el = ui.sheet.value.element;
  if (!ui.host.element) return null;
  if (!el) {
    const ready = elementReady(b);
    const why = ready ? null : elementOptions(b).find((o) => o.def && !o.def.stub)?.blockers[0] ?? null;
    return (
      <>
        <h2 class="rb-sec is-el8"><span>Element · level 14</span><em>{ready ? 'after the form · free' : 'after the form'}</em></h2>
        <button type="button" class={`rb-elchoose${ready ? ' is-ready' : ' is-locked'}`} onClick={() => ui.go('element')}
          aria-label={ready ? 'Choose an element: free' : `Elements: ${why ?? 'not yet'}`}>
          <b>Choose an element{ready && <em>ready</em>}</b>
          <span class="rb-el8row">{ELEMENT_IDS.map((id) => <span key={id} style={elStyle(id)}><EMark el={id} size={20} /></span>)}</span>
          <small>{ready ? 'One per tower. Its own points: one at every even level from 14.' : why ?? ''}</small>
        </button>
      </>
    );
  }
  const def = el.def;
  const brs = branchesOf(b, def, waveRunning(ui));
  const far = el.branches.reduce((m, x) => (x.points > m.points ? x : m), el.branches[0]);
  return (
    <>
      <h2 class="rb-sec is-el8 has-more"><span>Element · {def.name}</span><button type="button" class="rb-more" onClick={() => ui.go('element')}>Open the tree</button></h2>
      <button type="button" class="rb-elrow" style={elStyle(def.id)} onClick={() => ui.go('element')}
        aria-label={`${def.name}: ${pts(el.pointsFree)} to spend. Open the tree.`}>
        <span class="rb-elring"><EMark el={def.id} size={24} /></span>
        <b>{def.name}{far && far.points > 0 && <em>{far.name}</em>}</b>
        <small><EMark el={def.id} kind="meter" size={12} />{meterLine(def, el.lines)}</small>
        <span class={`rp-epts${el.pointsFree > 0 ? ' is-some' : ''}`}><Gem size={14} />{el.pointsFree}</span>
        <span class="rb-minis">{brs.map((br) => <Mini key={br.id} br={br} far={far?.id === br.id && far.points > 0} />)}</span>
      </button>
    </>
  );
}

/** "Toxicity: at most 100 · lasts 4 s": the meter's name with its most and how long it lasts (the data's lines). */
function meterLine(def: ElementDef, lines: { id: string; text: string }[]): string {
  const by = new Map(lines.map((l) => [l.id, l.text]));
  const most = by.get(def.status.max), lasts = by.get(def.status.seconds);
  return [def.meter, [most && `at most ${most}`, lasts && `lasts ${lasts}`].filter(Boolean).join(' · ')].filter(Boolean).join(': ');
}

function Mini({ br, far }: { br: Branch; far: boolean }): JSX.Element {
  return (
    <span class={`rb-mini${far ? ' is-far' : ''}`}>
      <span class="rb-mini-n">{br.name}</span>
      <i>{br.steps.map((s) => <i key={s.n.id} class={`${s.o.rankNow > 0 ? 'on' : ''}${s.n.kind === 'keystone' ? ' k' : ''}`} />)}</i>
    </span>
  );
}

/* ---------------------------------------------------------------- the tab */

export function ElementTab(): JSX.Element {
  const ui = useUi();
  const s = ui.sheet.value;
  const el = s.element;
  const sub = [s.spec?.keystoneName, el?.def.name].filter(Boolean).join(' · ') || 'No form yet';
  return (
    <TowerFrame sub={sub} bodyClass="rb-body re-body">
      {!ui.host.element ? <p class="rb-none">Elements are not available here.</p>
        : el && !ui.changing.value ? <Tree /> : <Picker />}
      <ElementSheet />
    </TowerFrame>
  );
}

/* ---------------------------------------------------------------- choosing: all eight */

function Picker(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const changing = ui.changing.value && !!b.element;
  const opts = elementOptions(b, { waveRunning: waveRunning(ui) });
  const open = opts.find((o) => o.def && !o.def.stub && !o.chosen);
  const note = changing ? 'free · its points come back' : open?.can ? 'free · one per tower' : open?.blockers[0] ?? '';
  return (
    <>
      <div class="re-h">
        <b>{changing ? `Change ${ELEMENTS[b.element!]?.name ?? ''} to …` : 'Choose an element'}</b>
        {changing ? <button type="button" class="rb-more" onClick={() => { ui.changing.value = false; }}>Keep it</button> : <span>{note}</span>}
      </div>
      {changing && <p class="re-note">{note}</p>}
      <div class="re-grid">
        {opts.map((o) => {
          const d = o.def;
          if (!d) return null;
          const cls = d.stub ? ' is-stub' : o.chosen ? ' is-mine' : o.can ? ' is-ready' : ' is-locked';
          return (
            <button key={o.element} type="button" class={`re-card${cls}`} style={elStyle(o.element)}
              aria-label={`${d.name}: ${d.role}.${d.stub ? ' Not built yet.' : o.chosen ? ' This tower\'s element.' : ''}`}
              onClick={() => { ui.msg.value = null; ui.choice.value = { kind: 'element', id: o.element }; }}>
              <EMark el={o.element} size={24} />
              <b>{d.name}{o.chosen && <em>yours</em>}</b>
              <span class="re-role">{d.stub ? 'not built yet' : d.role}</span>
              <small>vs {d.counters.join(', ')}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** One element's page before it is taken: its base effect, role, counters, three branches with their keystones. */
function ElementPage({ id, close }: { id: ElementId; close: () => void }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const def = ELEMENTS[id];
  const o = elementOptions(b, { waveRunning: waveRunning(ui) }).find((x) => x.element === id);
  const nodes = treeNodes(`e:${id}`);
  const keystone = (br: string) => nodes.filter((n) => n.branch === br).sort((x, y) => y.row - x.row)[0];
  const changing = !!b.element && b.element !== id;
  const can = !!o?.can;
  const label = def.stub ? 'Not built yet' : o?.chosen ? 'Your element' : can ? `${changing ? 'Change to' : 'Take'} ${def.name} · free` : o?.blockers[0] ?? 'Not possible now';
  return (
    <div class="rb-sheet-in re-sheet" style={elStyle(id)}>
      <div class="re-hero"><EMark el={id} size={36} /></div>
      <span class="rb-tag re-tag">An element for the {wname(b.weapon)} · {def.role}</span>
      <h3>{def.name}</h3>
      <p class="rb-say">{def.line}</p>
      <p class="re-vs">Best against <b>{def.counters.join(', ')}</b></p>
      <p class="re-meter"><EMark el={id} kind="meter" size={14} />Its meter: <b>{def.meter}</b></p>
      <ul class="re-brs">
        {def.branches.map((br) => {
          const k = keystone(br.id);
          return (
            <li key={br.id}><StepMark kind="keystone" size={16} />
              <b>{br.name}{k && <em> → {k.name}</em>}</b>
              <span>{k?.ranks[0]?.text ?? br.focus}</span>
            </li>
          );
        })}
      </ul>
      {def.stub && <p class="rb-note">This element is being built: it can be chosen as soon as it is ready.</p>}
      <div class="rb-sheet-btns">
        <button type="button" class="rp-btn" onClick={close}>Back</button>
        <button type="button" class="rp-btn rb-go re-go" disabled={!can || def.stub || !!o?.chosen} onClick={() => ui.pickElement(id)}>{label}</button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the tree */

function Tree(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const el = ui.sheet.value.element!;
  const def = el.def;
  const wr = waveRunning(ui);
  const brs = branchesOf(b, def, wr);
  const far = el.branches.reduce((m, x) => (x.points > m.points ? x : m), el.branches[0]);
  const locked = elementChangeBlocked(b, wr);
  const ask = (kind: 'elchange' | 'elremove') => { if (locked) { ui.say(locked, true); return; } ui.msg.value = null; ui.choice.value = { kind }; };
  return (
    <div class="re-tree" style={elStyle(def.id)}>
      <button type="button" class="re-root" aria-label={`${def.name}: its base effect and numbers`} onClick={() => { ui.msg.value = null; ui.choice.value = { kind: 'eroot' }; }}>
        <span class="rb-elring"><EMark el={def.id} size={24} /></span>
        <b>{def.name}<em>the root · owned</em></b>
        <span><EMark el={def.id} kind="meter" size={12} />{meterLine(def, el.lines)}</span>
        <i class="re-more" aria-hidden="true">›</i>
      </button>
      <p class="re-pts"><span><b>{el.pointsFree}</b> to spend · {el.pointsSpent} of {el.pointsTotal} spent</span><span>one branch or two keystones</span></p>
      {brs.map((br) => <Track key={br.id} br={br} far={far?.id === br.id && far.points > 0} />)}
      <div class="re-foot">
        <button type="button" class="rp-btn" aria-disabled={!!locked} onClick={() => ask('elchange')}>Change element · free</button>
        <button type="button" class="rp-btn" aria-disabled={!!locked} onClick={() => ask('elremove')}>Remove · free</button>
      </div>
      {locked && <p class="re-locked"><IcLock size={14} />{locked}</p>}
    </div>
  );
}

function Track({ br, far }: { br: Branch; far: boolean }): JSX.Element {
  const ui = useUi();
  const nx = nextOf(br);
  const keystone = br.steps[br.steps.length - 1];
  const open = (id: NodeId) => { ui.msg.value = null; ui.choice.value = { kind: 'step', id }; };
  const plus = () => {
    if (!nx) return;
    if (needsLook(nx)) { open(nx.n.id); return; }
    if (!nx.o.can) { ui.say(nx.o.blockers[0] ?? 'No element points left. They come with every even level.', true); return; }
    if (ui.buyOne(nx.n.id)) ui.say(`${nx.n.name} ${nx.o.rankNow + 1}/${nx.o.rankMax}: ${nx.o.text}`);
  };
  const plusLabel = !nx ? '' : needsLook(nx) ? (nx.n.kind === 'keystone' ? 'Key' : 'New') : '+';
  return (
    <section class={`re-br${far ? ' is-far' : ''}`} aria-label={`${br.name}: ${br.focus}`}>
      <div class="re-brh"><b>{br.name}</b><em><StepMark kind="keystone" size={12} />{keystone?.n.name}</em></div>
      <div class="re-row">
        <div class="re-track">
          {br.steps.map((s) => <Cell key={s.n.id} s={s} onClick={() => open(s.n.id)} />)}
        </div>
        {nx ? (
          <button type="button" class={`re-plus${needsLook(nx) ? ' is-look' : ''}${nx.o.can || needsLook(nx) ? '' : ' is-poor'}`}
            aria-label={needsLook(nx) ? `Look at ${nx.n.name}` : `Buy ${nx.n.name}, rank ${nx.o.rankNow + 1} of ${nx.o.rankMax}`} onClick={plus}>{plusLabel}</button>
        ) : <span class="re-plus is-full" aria-label="The branch is full"><IcCheck size={20} /></span>}
      </div>
      <p class="re-next">
        {nx ? <><b>{nx.n.name}<em>{nx.n.kind === 'keystone' ? 'keystone · 3' : needsLook(nx) ? 'new' : `${nx.o.rankNow + 1}/${nx.o.rankMax}`}</em></b><small>{nx.o.text}</small></>
          : <><b>{keystone?.n.name}<em>owned</em></b><small>the branch is full</small></>}
      </p>
    </section>
  );
}

function Cell({ s, onClick }: { s: { n: NodeDef; o: Offer }; onClick: () => void }): JSX.Element {
  const { n, o } = s;
  const st = o.state === 'maxed' ? 'full' : o.state === 'owned' ? 'part' : o.state === 'available' ? 'open' : 'locked';
  const key = n.kind === 'keystone';
  return (
    <button type="button" class={`re-cell is-${st}${key ? ' is-key' : ''}`} onClick={onClick}
      aria-label={`${n.name}, ${KIND_WORD[kindOf(n)]}, ${o.rankNow} of ${o.rankMax}${o.state === 'available' ? ', can be bought now' : ''}`}>
      <StepMark kind={kindOf(n)} size={key ? 18 : 15} />
      {key ? <small>{o.rankNow ? 'owned' : `${o.cost || 3} pts`}</small>
        : <span class="re-pips">{Array.from({ length: o.rankMax }, (_, i) => <i key={i} class={i < o.rankNow ? 'on' : ''} />)}</span>}
    </button>
  );
}

/* ---------------------------------------------------------------- sheets */

function ElementSheet(): JSX.Element | null {
  const ui = useUi();
  const c = ui.choice.value;
  const ref = useRef<HTMLDivElement>(null);
  const k = c && (c.kind === 'element' || c.kind === 'step' || c.kind === 'elchange' || c.kind === 'elremove' || c.kind === 'eroot') ? c : null;
  useEffect(() => { if (k) ref.current?.querySelector<HTMLElement>('.rb-sheet-in')?.focus(); }, [k?.kind, k && 'id' in k ? k.id : '']);
  if (!k) return null;
  const close = () => { ui.choice.value = null; };
  return (
    <div class="rb-sheet" role="dialog" aria-modal="true" aria-label="Element" ref={ref} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {k.kind === 'element' ? <ElementPage id={k.id} close={close} />
        : k.kind === 'step' ? <StepSheet id={k.id} close={close} />
        : k.kind === 'eroot' ? <RootSheet close={close} />
        : <Confirm remove={k.kind === 'elremove'} close={close} />}
    </div>
  );
}

/** The root in full: the base effect with its numbers, the meter's numbers, what the element is good against, and
 *  every other mechanic the tree has unlocked (the model's sheet: Sheet.element). */
function RootSheet({ close }: { close: () => void }): JSX.Element | null {
  const ui = useUi();
  const el = ui.sheet.value.element;
  if (!el) return null;
  const def = el.def;
  const [base, ...rest] = el.mechanics;
  return (
    <div class="rb-sheet-in re-sheet" style={elStyle(def.id)} tabIndex={-1}>
      <div class="re-hero"><EMark el={def.id} size={34} /></div>
      <span class="rb-tag re-tag">The root · {def.role}</span>
      <h3>{def.name}</h3>
      <p class="rb-say">{base?.text ?? def.line}</p>
      <h4 class="re-h4"><EMark el={def.id} kind="meter" size={14} />{def.meter}</h4>
      <ElementLines lines={el.lines.filter((l) => !rest.some((m) => m.lines.some((x) => x.id === l.id)))} />
      <p class="re-vs">Good against <b>{def.counters.join(', ')}</b></p>
      {rest.length > 0 && <h4 class="re-h4">Unlocked in the tree</h4>}
      {rest.map((m) => (
        <div key={m.def.id} class="re-mech"><b>{m.def.name}</b><p>{m.text}</p><ElementLines lines={m.lines} /></div>
      ))}
      <div class="rb-sheet-btns is-one"><button type="button" class="rp-btn" onClick={close}>Back to the tree</button></div>
    </div>
  );
}

/** Numbers of the element as label / value rows. */
export function ElementLines({ lines }: { lines: { id: string; label: string; text: string }[] }): JSX.Element | null {
  if (!lines.length) return null;
  return <dl class="re-dl">{lines.map((l) => <div key={l.id}><dt>{l.label}</dt><dd class="rp-num">{l.text}</dd></div>)}</dl>;
}

function StepSheet({ id, close }: { id: NodeId; close: () => void }): JSX.Element | null {
  const ui = useUi();
  const b = ui.build.value;
  const el = ui.sheet.value.element;
  if (!el) return null;
  const o = offer(b, id, { waveRunning: waveRunning(ui) });
  const n = o.node;
  const kind = kindOf(n);
  const br = el.def.branches.find((x) => x.id === n.branch);
  const maxed = o.rankNow >= o.rankMax;
  const verb = kind === 'keystone' ? `Take ${n.name}` : kind === 'mechanic' && o.rankNow === 0 ? 'Unlock' : 'Upgrade';
  const go = () => { if (ui.buyOne(id)) { ui.say(`${n.name}: ${o.rankNow + 1 >= o.rankMax ? 'owned' : `${o.rankNow + 1}/${o.rankMax}`}.`); if (o.rankNow + 1 >= o.rankMax) close(); } };
  const words = kind === 'mechanic' || kind === 'keystone';
  return (
    <div class="rb-sheet-in re-sheet" style={elStyle(el.def.id)} tabIndex={-1}>
      <div class={`re-stephero${kind === 'keystone' ? ' is-key' : ''}`}><StepMark kind={kind} size={30} /></div>
      <span class="re-kind"><EMark el={el.def.id} size={13} />{el.def.name} · {br?.name ?? ''} · step {n.row} of 5</span>
      <h3>{n.name}</h3>
      <p class="rb-say">{o.text}</p>
      {o.rankMax > 1 && <div class="re-rk" aria-label={`Rank ${o.rankNow} of ${o.rankMax}`}>{Array.from({ length: o.rankMax }, (_, i) => <i key={i} class={i < o.rankNow ? 'on' : i === o.rankNow ? 'next' : ''} />)}</div>}
      {words && (o.changes?.length ? o.changes : []).map((c) => (
        <div class="re-now" key={c.id}>
          <div><em>Current</em>{c.before || 'Nothing yet: this is new.'}</div>
          <div class="is-after"><em>After upgrade</em>{c.after}</div>
        </div>
      ))}
      {words && maxed && <p class="re-owned">{ui.sheet.value.element?.mechanics.find((m) => n.grants?.includes(m.def.id))?.text ?? ''}</p>}
      <StepLines lines={o.lines} />
      <p class="re-cost">{KIND_WORD[kind]} · {maxed ? 'owned' : <>costs <b>{o.cost}</b> <Gem size={13} /> element {o.cost === 1 ? 'point' : 'points'} · {o.pointsFree} left</>}</p>
      <div class="rb-sheet-btns">
        <button type="button" class="rp-btn" onClick={close}>Back</button>
        <button type="button" class="rp-btn rb-go re-go" disabled={!o.can} onClick={go}>
          {maxed ? <><IcCheck size={16} /> Owned</> : o.can ? <>{verb} · {o.cost}<Gem size={14} /></> : o.blockers[0] ?? 'Not possible now'}
        </button>
      </div>
    </div>
  );
}

/** The step's numbers as Current / Upgraded / Change. */
function StepLines({ lines }: { lines: OfferLine[] }): JSX.Element | null {
  const rows = lines.filter((l) => l.delta !== '' || l.before !== l.after);
  if (!rows.length) return null;
  return (
    <table class="rb-cmp re-cmp">
      <thead><tr><th /><td>Current</td><td>Upgraded</td><td>Change</td></tr></thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id} class={`is-${l.dir}`}>
            <th>{l.label}</th><td class="rp-num">{l.before}</td><td class="rb-cmp-to rp-num">{l.after}</td><td class="rb-cmp-d rp-num">{l.delta || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Confirm({ remove, close }: { remove: boolean; close: () => void }): JSX.Element | null {
  const ui = useUi();
  const el = ui.sheet.value.element;
  if (!el) return null;
  const name = el.def.name;
  const locked = ui.elementLocked();
  const yes = () => {
    if (locked) { ui.say(locked, true); return; }
    if (remove) ui.removeElement();
    else { close(); ui.changing.value = true; }
  };
  return (
    <div class="rb-sheet-in re-sheet" style={elStyle(el.def.id)} tabIndex={-1}>
      <div class="re-hero"><EMark el={el.def.id} size={34} /></div>
      <span class="rb-tag re-tag">Free · between waves</span>
      <h3>{remove ? `Remove ${name}?` : `Change ${name}?`}</h3>
      <p class="rb-say">{remove
        ? `The tower fights without an element. The tree is emptied; its ${pts(el.pointsSpent)} wait for the next element.`
        : `The ${name} tree is emptied and its ${pts(el.pointsSpent)} come back. Then you choose one of the eight.`}</p>
      <div class="rb-chips"><span class="is-good"><Gem size={12} /> {pts(el.pointsSpent)} back</span><span>The weapon's build stays as it is</span></div>
      {locked && <p class="rb-note is-bad">{locked}</p>}
      <div class="rb-sheet-btns">
        <button type="button" class="rp-btn" onClick={close}>Keep {name}</button>
        <button type="button" class="rp-btn rb-go re-go" disabled={!!locked} onClick={yes}>{remove ? 'Remove' : 'Empty and choose'}</button>
      </div>
    </div>
  );
}
