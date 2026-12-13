// The tower's skills as a DRAWER (concept/docs/next/TOWER_UI.md 2.3, direction A): four tabs (Lanes, Form,
// 2nd weapon, Element) and More, in a fixed height that never scrolls. Every purchase goes through the host (the
// game: the fight's commands). Lane rows and the other bars buy one step on a tap and keep going while held
// (hold.ts). Forms, the second weapon, the synergy and the element are chosen by a tap that shows the text, then a
// wide Take button. Behind More: four numbers, the full page (every stat, the damage meter, Copy build), "Start
// this tower over", changing or removing the element.
import type { ComponentChildren, JSX } from 'preact';
import type { Signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ELEMENT_IDS, WEAPON_IDS, type ElementDef, type ElementId, type NodeDef, type NodeId, type Offer, type TowerBuild, type WeaponId } from '../contract';
import { ELEMENTS, RULES, WEAPONS } from '../data';
import { elementOptions, offer, secondaryOptions, treeNodes } from '../model';
import { LaneIcon } from './build';
import { elementReady, wname, wshortName } from './common';
import { UiCtx, createUi, useUi, type Ui } from './ctx';
import { EMark, Gem, elStyle } from './emark';
import { Glyph } from './glyph';
import { useHold } from './hold';
import type { TowerHost } from './host';
import { IcBack, IcCheck, IcLock, IcStar } from './icons';
import { Portrait } from './portrait';
import { addsOf, formOf, gatewayOf, pairShape, pairTitle, shapeOf, synergyOf } from './shape';
import './skills.css';

export type SkillsTab = 'lanes' | 'form' | 'second' | 'element' | 'more';

export interface SkillsProps {
  host: TowerHost;
  /** The tab shown (the owner of the drawer sets it on opening; the tabs set it on a tap). */
  tab: Signal<SkillsTab>;
  /** The lane row with the gold frame (the lane bought last, else the highest open lane), or null. */
  goldLane: () => NodeId | null;
  /** Another tower has something to spend (the hint then points at Next). */
  hasNext: () => boolean;
  /** Opens the full tower page (every stat, the damage meter, Copy build). Absent: More has no such button. */
  onFull?: () => void;
  /** Where the drawer's messages go (the game's message line under the top bar). Absent: a pill above the drawer. */
  say?: (text: string, bad: boolean) => void;
  /** A body shown in the drawer's frame instead of the tabs (the card's "All nine"), with its title and back. */
  aim?: { title: string; body: () => JSX.Element; back: () => void } | null;
}

export function Skills(props: SkillsProps): JSX.Element {
  const ui = useMemo(() => createUi(props.host, 'build'), [props.host]);
  useEffect(() => () => ui.dispose(), [ui]);
  // the messages leave through the host page's own line when it has one
  const say = props.say;
  useEffect(() => {
    if (!say) return;
    let last = 0;
    return ui.msg.subscribe((m) => { if (m && m.key !== last) { last = m.key; say(m.text, m.bad); } });
  }, [ui, say]);
  return (
    <UiCtx.Provider value={ui}>
      <Drawer {...props} />
    </UiCtx.Provider>
  );
}

const pts = (n: number, one = 'point', many = 'points'): string => `${n} ${n === 1 ? one : many}`;
const rk = (b: TowerBuild, n: NodeDef): number => b.ranks[n.id] ?? 0;
const full = (b: TowerBuild, n: NodeDef): boolean => rk(b, n) >= n.ranks.length;

function Drawer({ tab, goldLane, hasNext, onFull, aim, say }: SkillsProps): JSX.Element {
  const ui = useUi();
  const m = say ? null : ui.msg.value;
  const t = tab.value;
  return (
    <aside class="sk-drawer" aria-label={`Skills of ${ui.host.name()}`}>
      {m && <p class={`sk-msg${m.bad ? ' is-bad' : ''}`} role={m.bad ? 'alert' : 'status'} key={m.key}>{m.bad && <IcLock size={13} />}<span>{m.text}</span></p>}
      {aim ? (
        <>
          <div class="sk-aimhead">
            <button type="button" class="sk-back" aria-label="Back to the skills" onClick={aim.back}><IcBack size={20} /></button>
            <b>{aim.title}</b>
          </div>
          <div class="sk-body">{aim.body()}</div>
        </>
      ) : (
        <>
          <Tabs tab={tab} />
          <div class="sk-body" role="tabpanel">
            {t === 'more' ? <More onFull={onFull} tab={tab} />
              : t === 'element' ? <ElementTab />
              : !shapeOf(ui.build.value.weapon) ? <Rebuilt />
              : t === 'form' ? <FormTab />
              : t === 'second' ? <SecondTab />
              : <Lanes gold={goldLane()} next={hasNext()} />}
          </div>
        </>
      )}
    </aside>
  );
}

/* ---------------------------------------------------------------- the tabs */

function Tabs({ tab }: { tab: Signal<SkillsTab> }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const s = ui.sheet.value;
  const free = Math.max(0, s.pointsFree);
  const sh = shapeOf(b.weapon);
  const star = <IcStar size={10} />;
  const gem = <Gem size={10} />;
  // Lanes
  const laneOpen = !!sh && sh.lanes.some((n) => !full(b, n));
  const lanes = sh ? sh.lanes.reduce((a, n) => a + rk(b, n), 0) : 0;
  const laneMax = sh ? sh.lanes.reduce((a, n) => a + n.ranks.length, 0) : 0;
  const lanesT = free > 0 && laneOpen ? { sub: <>{star}{free}</>, cls: 'is-gold' } : { sub: <>{lanes}/{laneMax}</>, cls: '' };
  // Form
  const form = formOf(b);
  const formCost = sh?.forms[0]?.cost[0] ?? 3;
  let formT: { sub: ComponentChildren; cls: string };
  if (!sh) formT = { sub: 'later', cls: '' };
  else if (form) {
    const ups = sh.upgrades(form);
    const got = ups.reduce((a, n) => a + rk(b, n), 0), max = ups.reduce((a, n) => a + n.ranks.length, 0);
    formT = free > 0 && ups.some((n) => !full(b, n)) ? { sub: <>{star} upgrades</>, cls: 'is-gold' } : { sub: <><IcCheck size={11} />{got}/{max}</>, cls: 'is-ok' };
  } else if (b.level < RULES.keystoneLevel) formT = { sub: `level ${RULES.keystoneLevel}`, cls: '' };
  else if (free < formCost) formT = { sub: pts(formCost), cls: '' };
  else formT = { sub: <>{star} ready</>, cls: 'is-gold' };
  // 2nd weapon
  const gw = RULES.gateway;
  let secT: { sub: ComponentChildren; cls: string };
  if (b.secondary) {
    const ps = pairShape(b.weapon, b.secondary);
    const synCost = ps?.synergies[0]?.cost[0] ?? 3;
    const synReady = !!ps?.synergies.length && !synergyOf(b) && b.level >= RULES.hybridKeystoneLevel && free >= synCost;
    secT = synReady ? { sub: <>{star} synergy</>, cls: 'is-gold' } : { sub: wshortName(b.secondary), cls: 'is-sec' };
  } else if (!sh) secT = { sub: 'later', cls: '' };
  else if (b.level < gw.level) secT = { sub: `level ${gw.level}`, cls: '' };
  else if (free < gw.cost) secT = { sub: pts(gw.cost), cls: '' };
  else secT = { sub: <>{star} ready</>, cls: 'is-gold' };
  // Element
  const el = s.element;
  let elT: { sub: ComponentChildren; cls: string };
  if (!ui.host.element) elT = { sub: 'none here', cls: '' };
  else if (el) elT = el.pointsFree > 0 ? { sub: <>{gem}{el.pointsFree}</>, cls: 'is-el' } : { sub: el.def.name, cls: 'is-el' };
  else if (elementReady(b)) elT = { sub: <>{gem} ready</>, cls: 'is-gold' };
  else if (b.level < 14) elT = { sub: 'level 14', cls: '' };
  else elT = { sub: 'form first', cls: '' };
  const one = (id: SkillsTab, name: string, x: { sub: ComponentChildren; cls: string }, style?: Record<string, string>) => (
    <button key={id} type="button" role="tab" aria-selected={tab.value === id} class={`sk-tab${tab.value === id ? ' is-on' : ''}`} style={style}
      onClick={() => { ui.msg.value = null; ui.choice.value = null; ui.changing.value = false; tab.value = id; }}>
      <b>{name}</b><em class={x.cls}>{x.sub}</em>
    </button>
  );
  return (
    <nav class="sk-tabs" role="tablist" aria-label="Skills">
      {one('lanes', 'Lanes', lanesT)}
      {one('form', 'Form', formT)}
      {one('second', '2nd weapon', secT)}
      {one('element', 'Element', elT, el ? elStyle(el.def.id) : undefined)}
      <button type="button" role="tab" aria-selected={tab.value === 'more'} aria-label="More: every stat, start over, element" class={`sk-tab sk-more${tab.value === 'more' ? ' is-on' : ''}`}
        onClick={() => { ui.msg.value = null; tab.value = 'more'; }}>
        <b aria-hidden="true">···</b><em>More</em>
      </button>
    </nav>
  );
}

function Rebuilt(): JSX.Element {
  return <p class="sk-say is-muted">This weapon is being rebuilt: its lanes and forms come soon. Until then it fights with what it has.</p>;
}

/* ---------------------------------------------------------------- one bar: lanes, upgrades, the pairing, the synergy */

/** Buys one step of a bar, or says why not. False when nothing more can be bought (the hold stops). */
function stepBar(ui: Ui, id: NodeId): boolean {
  const o = offer(ui.build.value, id);
  if (o.rankNow >= o.rankMax) { ui.say(`${o.node.name} is full.`, true); return false; }
  if (!o.can) { ui.say(o.blockers[0] ?? (o.pointsFree < o.cost ? 'No points left on this tower.' : 'Not possible right now.'), true); return false; }
  if (!ui.buyOne(id)) return false;
  const after = offer(ui.build.value, id);
  return after.rankNow < after.rankMax && after.can;
}

function Bar({ n, colour, icon, name, gold = false, tall = false }: { n: NodeDef; colour: string; icon: ComponentChildren; name: string; gold?: boolean; tall?: boolean }): JSX.Element {
  const ui = useUi();
  const o = offer(ui.build.value, n.id);
  const isFull = o.rankNow >= o.rankMax;
  const poor = !isFull && !o.can;
  const hold = useHold(() => stepBar(ui, n.id));
  const line = isFull ? n.ranks[o.rankMax - 1]?.text ?? '' : n.ranks[o.rankNow]?.text ?? '';
  return (
    <button type="button" {...hold} class={`sk-bar${isFull ? ' is-full' : ''}${poor ? ' is-poor' : ''}${gold && !isFull ? ' is-gold' : ''}${tall ? ' is-tall' : ''}`} style={{ '--c': colour }}
      aria-label={`${name}: ${o.rankNow} of ${o.rankMax}. ${isFull ? 'Full.' : `Next: ${line}`}${poor ? ' Not now.' : ' Tap for one step, hold to keep going.'}`}>
      <span class="sk-ic">{icon}</span>
      <span class="sk-mid">
        <span class="sk-nm"><b>{name}</b><span class="sk-pips">{Array.from({ length: o.rankMax }, (_, i) => <i key={i} class={i < o.rankNow ? 'on' : ''} />)}</span><i>{o.rankNow}/{o.rankMax}</i></span>
        <em>{isFull ? line : `next: ${line}`}</em>
      </span>
      <span class="sk-plus">{isFull ? 'MAX' : poor ? (o.state === 'locked' && o.pointsFree >= o.cost ? <IcLock size={15} /> : 'no pts') : '+'}</span>
    </button>
  );
}

const LANE_COLOUR: Record<string, string> = { speed: '#ffd23f', power: '#ff7a4d', reach: '#29e0ff', spread: '#6fe39a' };
const UP_COLOUR = '#ffc940';
const SEC_COLOUR = '#c27cff';

/* ---------------------------------------------------------------- Lanes */

function Lanes({ gold, next }: { gold: NodeId | null; next: boolean }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const sh = shapeOf(b.weapon)!;
  const free = ui.sheet.value.pointsFree;
  // on a narrow screen with long step texts the four rows and a two-line hint do not fit: the hint keeps its
  // second sentence only (one line), so nothing is ever cut
  const hint = useRef<HTMLParagraphElement>(null);
  const [tight, setTight] = useState(false);
  useLayoutEffect(() => {
    const body = hint.current?.parentElement;
    if (body && !tight && body.scrollHeight > body.clientHeight + 0.5) setTight(true);
  });
  return (
    <>
      {sh.lanes.map((n) => (
        <Bar key={n.id} n={n} colour={LANE_COLOUR[n.lane ?? 'spread']} icon={<LaneIcon lane={n.lane ?? 'spread'} />} name={n.name} gold={gold === n.id} />
      ))}
      <p class="sk-hint" ref={hint}>
        {free > 0 ? tight ? 'Tap + for one step, hold + to keep going.' : <><b>Gold frame:</b> your last pick. Tap + for one step, hold + to keep going.</>
          : next ? tight ? <>No points left. <b>Next</b> finds a tower with some.</> : <>No points left on this tower. <b>Next</b> takes you to the nearest tower with something to spend.</>
          : tight ? 'No points left. Each level brings one.' : 'No points left. A point comes with every level: fight, or train with gold.'}
      </p>
    </>
  );
}

/* ---------------------------------------------------------------- Form */

function FormTab(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const sh = shapeOf(b.weapon)!;
  const form = formOf(b);
  const [pick, setPick] = useState<NodeId | null>(null);
  if (form) {
    return (
      <>
        <div class="sk-mine"><b>{form.name}</b>{form.best && <em>best vs {form.best.toLowerCase()}</em>}</div>
        {sh.upgrades(form).map((n) => <Bar key={n.id} n={n} colour={UP_COLOUR} icon={<Glyph id={n.glyph} size={18} />} name={n.name} />)}
        <p class="sk-hint">A form stays for the whole run. Tap + for one step of an upgrade, hold + to keep going.</p>
      </>
    );
  }
  const lv = RULES.keystoneLevel;
  const lock = b.level < lv;
  const f = pick ? sh.forms.find((x) => x.id === pick) ?? null : null;
  const o = f ? offer(b, f.id) : null;
  return (
    <>
      <div class="sk-forms">
        {sh.forms.map((x) => (
          <button key={x.id} type="button" class={`sk-form${pick === x.id ? ' is-on' : ''}${lock ? ' is-lock' : ''}`} aria-pressed={pick === x.id}
            aria-label={`${x.name}, best against ${x.best ?? 'everything'}. Tap to read it.`} onClick={() => setPick(x.id)}>
            <Portrait weapon={b.weapon} spec={x.path ?? null} secondary={b.secondary} class="sk-form-pic" frame={0.72} />
            <b>{x.name}</b>{x.best && <em>{x.best}</em>}
          </button>
        ))}
      </div>
      <p class={`sk-say${f ? '' : ' is-muted'}`}>
        {f ? <>{f.ranks[0]?.text}{(f.tradeoff || o?.tradeoff) && <small>{f.tradeoff || o?.tradeoff}</small>}</>
          : lock ? `A form opens at level ${lv}. This tower is level ${b.level}: let it fight, or train it with gold.`
          : 'A form changes how the tower fights, for the whole run. Tap a picture to see what it does.'}
      </p>
      <Take ok={!!o?.can} onTake={() => { if (f && ui.buyOne(f.id)) { ui.say(`${f.name} taken.`); setPick(null); } else if (!f) ui.say('Choose one of the three first.', true); }}
        cls="is-gold">
        {!f ? 'Choose one of the three' : o?.can ? <>Take {f.name} · {o.cost}<IcStar size={13} /></> : lock ? `From level ${lv}` : o && o.pointsFree < o.cost ? `Needs ${pts(o.cost)}` : o?.blockers[0] ?? 'Not now'}
      </Take>
    </>
  );
}

/** `style`: an element's colour (elStyle) for cls "is-el" where no parent sets it: without it that style has no
 *  colour to paint with and the button shows dark words on the dark drawer (seen on the owner's phone). */
function Take({ ok, onTake, cls, style, children }: { ok: boolean; onTake: () => void; cls: string; style?: Record<string, string>; children: ComponentChildren }): JSX.Element {
  return <button type="button" class={`sk-take${ok ? ' ' + cls : ' is-off'}`} style={style} aria-disabled={!ok} onClick={() => { if (ok) onTake(); }}>{children}</button>;
}

/* ---------------------------------------------------------------- 2nd weapon */

function SecondTab(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const [pick, setPick] = useState<WeaponId | null>(null);
  const [syn, setSyn] = useState<NodeId | null>(null);
  const gw = RULES.gateway;
  if (b.secondary) {
    const ps = pairShape(b.weapon, b.secondary);
    const title = pairTitle(b.weapon, b.secondary);
    const head = <div class="sk-mine"><b>{title}</b><em class="is-sec">from the {wshortName(b.secondary)}</em></div>;
    if (!ps) return <>{head}<p class="sk-say is-muted">This pairing is being rebuilt: its bar comes soon.</p></>;
    const mine = synergyOf(b);
    const lv = RULES.hybridKeystoneLevel;
    const k = syn ? ps.synergies.find((x) => x.id === syn) ?? null : null;
    const ko = k ? offer(b, k.id) : null;
    const mineBar = mine ? ps.bar(mine) : null;
    return (
      <>
        {head}
        {ps.lane && <Bar n={ps.lane} colour={SEC_COLOUR} icon={<Glyph id={b.secondary} size={18} />} name={addsOf(b.secondary)} />}
        {mine ? (
          <>
            <div class="sk-mine"><b>{mine.name}</b><em>synergy</em></div>
            {mineBar ? <Bar n={mineBar} colour={UP_COLOUR} icon={<Glyph id={mine.glyph} size={18} />} name={mine.name} /> : <p class="sk-say">{mine.ranks[0]?.text}</p>}
          </>
        ) : ps.synergies.length ? (
          <>
            <div class="sk-chips is-two">
              {ps.synergies.map((x) => (
                <button key={x.id} type="button" class={`sk-chip${syn === x.id ? ' is-on is-goldon' : ''}${b.level < lv ? ' is-lock' : ''}`} aria-pressed={syn === x.id} onClick={() => setSyn(x.id)}>
                  <b>{x.name}</b><em>{b.level < lv ? `synergy · level ${lv}` : x.best ? `best vs ${x.best.toLowerCase()}` : 'synergy'}</em>
                </button>
              ))}
            </div>
            <p class={`sk-say is-short${k ? '' : ' is-muted'}`}>{k ? k.ranks[0]?.text : b.level < lv ? `At level ${lv} the two weapons get a synergy: one of these two.` : 'Tap one of the two to see what it does.'}</p>
            <Take ok={!!ko?.can} cls="is-gold" onTake={() => { if (k && ui.buyOne(k.id)) { ui.say(`${k.name} taken.`); setSyn(null); } }}>
              {!k ? 'Choose one of the two' : ko?.can ? <>Take {k.name} · {ko.cost}<IcStar size={13} /></> : b.level < lv ? `From level ${lv}` : ko && ko.pointsFree < ko.cost ? `Needs ${pts(ko.cost)}` : ko?.blockers[0] ?? 'Not now'}
            </Take>
          </>
        ) : null}
      </>
    );
  }
  const others = WEAPON_IDS.filter((w) => w !== b.weapon);
  const lock = b.level < gw.level;
  const opt = pick ? secondaryOptions(b).find((x) => x.weapon === pick) : null;
  const ps = pick ? pairShape(b.weapon, pick) : null;
  const text = pick ? ps?.pair.gateway.text || WEAPONS[pick].secondary.signature : '';
  const can = !!opt?.can;
  const free = ui.sheet.value.pointsFree;
  return (
    <>
      <div class="sk-chips">
        {others.map((w) => (
          <button key={w} type="button" class={`sk-chip${pick === w ? ' is-on' : ''}${lock ? ' is-lock' : ''}`} aria-pressed={pick === w} onClick={() => setPick(w)}
            aria-label={`${addsOf(w)}, from the ${wname(w)}. Tap to read it.`}>
            <b>{addsOf(w)}</b><em>{wshortName(w)}</em>
          </button>
        ))}
      </div>
      <p class={`sk-say${pick ? '' : ' is-muted'}`}>
        {pick ? <><b>{pairTitle(b.weapon, pick)}.</b> {text}</>
          : lock ? `A second weapon opens at level ${gw.level}. This tower is level ${b.level}.`
          : 'A second weapon adds one thing to every shot. Tap one to see what it adds.'}
      </p>
      <Take ok={can} cls="is-gold" onTake={() => { if (pick && ui.pick(pick)) { ui.say(`${pairTitle(b.weapon, pick)} added.`); setPick(null); } }}>
        {!pick ? 'Choose one of the six' : can ? <>Add {pairTitle(b.weapon, pick)} · {gatewayOf(pick)?.cost[0] ?? gw.cost}<IcStar size={13} /></> : lock ? `From level ${gw.level}` : free < gw.cost ? `Needs ${pts(gw.cost)}` : opt?.blockers[0] ?? 'Not now'}
      </Take>
    </>
  );
}

/* ---------------------------------------------------------------- Element */

interface Step { n: NodeDef; o: Offer }
function branches(b: TowerBuild, def: ElementDef, wr: boolean): { id: string; name: string; steps: Step[] }[] {
  const nodes = treeNodes(`e:${def.id}`);
  return def.branches.map((br) => ({
    id: br.id, name: br.name,
    steps: nodes.filter((n) => n.branch === br.id).sort((x, y) => x.row - y.row).map((n) => ({ n, o: offer(b, n.id, { waveRunning: wr }) })),
  }));
}
/** A keystone and a mechanic not yet unlocked get a look before they are bought, never a blind tap. */
const needsLook = (s: Step): boolean => s.n.kind === 'keystone' || (s.n.kind === 'mechanic' && s.o.rankNow === 0);

function ElementTab(): JSX.Element {
  const ui = useUi();
  if (!ui.host.element) return <p class="sk-say is-muted">Elements are not available here.</p>;
  const el = ui.sheet.value.element;
  return el && !ui.changing.value ? <Tree /> : <Picker />;
}

function Picker(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const wr = ui.host.element?.waveRunning() ?? false;
  const opts = elementOptions(b, { waveRunning: wr });
  const changing = ui.changing.value && !!b.element;
  const [pick, setPick] = useState<ElementId | null>(null);
  const o = pick ? opts.find((x) => x.element === pick) : null;
  const d = pick ? ELEMENTS[pick] : null;
  const any = opts.some((x) => x.can);
  const first = opts.find((x) => x.def && !x.def.stub && !x.chosen);
  return (
    <>
      <div class="sk-els">
        {ELEMENT_IDS.map((id) => {
          const x = opts.find((y) => y.element === id);
          const def = ELEMENTS[id];
          return (
            <button key={id} type="button" class={`sk-elb${pick === id ? ' is-on' : ''}${x?.can ? '' : ' is-lock'}`} style={elStyle(id)} aria-pressed={pick === id}
              aria-label={`${def.name}: ${def.role}.${def.stub ? ' Not built yet.' : ''} Tap to read it.`} onClick={() => setPick(id)}>
              <EMark el={id} size={14} /><span>{def.name.replace('Electricity', 'Electric')}</span>
            </button>
          );
        })}
      </div>
      <p class={`sk-say${d ? '' : ' is-muted'}`}>
        {d ? <><b style={{ color: d.colour }}>{d.name}.</b> {d.role}. {d.stub ? 'Not built yet.' : d.line}</>
          : changing ? `Choose the element that takes the place of ${ELEMENTS[b.element!].name}. Its points come back to spend.`
          : any ? 'An element is free and has its own points and its own tree. Tap one to see what it is good at.'
          : first?.blockers[0] ?? `An element opens at level 14 for a tower that has a form.`}
      </p>
      {changing && !pick ? (
        <button type="button" class="sk-take" onClick={() => { ui.changing.value = false; }}>Keep {ELEMENTS[b.element!].name}</button>
      ) : (
        <Take ok={!!o?.can && !o.chosen} cls="is-el" style={pick ? elStyle(pick) : undefined} onTake={() => { if (pick && ui.pickElement(pick)) setPick(null); }}>
          {!d ? 'Choose one of the eight' : o?.chosen ? 'Its element now' : o?.can ? <>{changing ? 'Change to' : 'Take'} {d.name} · free</> : o?.blockers[0] ?? 'Not now'}
        </Take>
      )}
    </>
  );
}

function Tree(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const el = ui.sheet.value.element!;
  const def = el.def;
  const wr = ui.host.element?.waveRunning() ?? false;
  const brs = branches(b, def, wr);
  const [look, setLook] = useState<NodeId | null>(null);
  const ls = look ? brs.flatMap((x) => x.steps).find((s) => s.n.id === look) ?? null : null;
  if (ls) {
    const o = ls.o;
    const owned = o.rankNow >= o.rankMax;
    return (
      <div class="sk-look" style={elStyle(def.id)}>
        <p class="sk-lookh"><EMark el={def.id} size={14} /><b>{ls.n.name}</b><em>{ls.n.kind === 'keystone' ? 'keystone' : 'new mechanic'} · {o.cost} <Gem size={11} /></em></p>
        <p class="sk-say">{o.text}</p>
        <div class="sk-two">
          <button type="button" class="sk-take" onClick={() => setLook(null)}>Back</button>
          <Take ok={o.can && !owned} cls="is-el" onTake={() => { if (ui.buyOne(ls.n.id)) { ui.say(`${ls.n.name} taken.`); setLook(null); } }}>
            {owned ? 'Owned' : o.can ? <>Take · {o.cost}<Gem size={13} /></> : o.blockers[0] ?? `Needs ${pts(o.cost)}`}
          </Take>
        </div>
      </div>
    );
  }
  return (
    <div class="sk-tree" style={elStyle(def.id)}>
      <p class="sk-elhead"><EMark el={def.id} size={15} /><b>{def.name} · {pts(el.pointsFree)} to spend</b><span>{def.role}</span></p>
      {brs.map((br) => <Branch key={br.id} br={br} colour={def.colour} onLook={setLook} />)}
    </div>
  );
}

function Branch({ br, colour, onLook }: { br: { id: string; name: string; steps: Step[] }; colour: string; onLook: (id: NodeId) => void }): JSX.Element {
  const ui = useUi();
  const nx = br.steps.find((s) => s.o.rankNow < s.o.rankMax) ?? null;
  const look = !!nx && needsLook(nx);
  const poor = !!nx && !look && !nx.o.can;
  const hold = useHold(() => {
    const b = ui.build.value;
    const def = ui.sheet.value.element?.def;
    if (!def) return false;
    const cur = branches(b, def, ui.host.element?.waveRunning() ?? false).find((x) => x.id === br.id);
    const s = cur?.steps.find((x) => x.o.rankNow < x.o.rankMax);
    if (!s) return false;
    if (needsLook(s)) { onLook(s.n.id); return false; }
    if (!s.o.can) { ui.say(s.o.blockers[0] ?? 'No element points left. They come with every even level.', true); return false; }
    if (!ui.buyOne(s.n.id)) return false;
    return true;
  });
  return (
    <button type="button" {...hold} class={`sk-br${!nx ? ' is-full' : ''}${poor ? ' is-poor' : ''}`} style={{ '--c': colour }}
      aria-label={`${br.name}: ${nx ? `next ${nx.n.name}, ${nx.o.rankNow + 1} of ${nx.o.rankMax}: ${nx.o.text}` : 'complete'}`}>
      <span class="sk-br-t">
        <b>{br.name}</b>
        <span class="sk-nodes">{br.steps.map((s) => <i key={s.n.id} style={{ flexGrow: String(Math.max(1, s.o.rankMax)), '--f': `${Math.round((s.o.rankNow / Math.max(1, s.o.rankMax)) * 100)}%` }} />)}</span>
        <em>{nx ? `next: ${nx.n.name} ${nx.o.rankNow + 1}/${nx.o.rankMax} · ${nx.o.text}` : 'complete'}</em>
      </span>
      <span class="sk-plus">{!nx ? 'MAX' : look ? (nx.n.kind === 'keystone' ? `+ ${nx.o.cost || 3}` : 'new') : poor ? 'no pts' : '+'}</span>
    </button>
  );
}

/* ---------------------------------------------------------------- More */

function More({ onFull, tab }: { onFull?: () => void; tab: Signal<SkillsTab> }): JSX.Element {
  const ui = useUi();
  const s = ui.sheet.value;
  const b = ui.build.value;
  const [ask, setAsk] = useState<'reset' | 'change' | 'remove' | null>(null);
  const byId = new Map(s.lines.map((l) => [l.id, l]));
  const el = s.element;
  const locked = el ? ui.elementLocked() : null;
  const four: [string, string][] = [['dps', 'dmg/s'], ['damage', 'Damage'], ['rate', 'Rate'], ['range', 'Reach']];
  if (ask) {
    const name = el?.def.name ?? '';
    const q = ask === 'reset' ? { h: 'Start this tower over?', p: 'Every point spent on it comes back to spend again. Its level stays. Free.', go: 'Start over', act: () => { ui.reset(); setAsk(null); } }
      : ask === 'remove' ? { h: `Remove ${name}?`, p: `The tower fights without an element. Its ${pts(el?.pointsSpent ?? 0)} wait for the next element. Free, between waves.`, go: 'Remove', act: () => { if (ui.removeElement()) setAsk(null); } }
      : { h: `Change ${name}?`, p: `The ${name} tree is emptied and its ${pts(el?.pointsSpent ?? 0)} come back. Then you choose one of the eight. Free, between waves.`, go: 'Empty and choose', act: () => { setAsk(null); ui.changing.value = true; tab.value = 'element'; } };
    return (
      <div class="sk-ask" role="alertdialog" aria-label={q.h}>
        <p class="sk-askh">{q.h}</p>
        <p class="sk-say">{q.p}</p>
        <div class="sk-two">
          <button type="button" class="sk-take" onClick={() => setAsk(null)}>Keep it</button>
          <button type="button" class="sk-take is-danger" onClick={q.act}>{q.go}</button>
        </div>
      </div>
    );
  }
  const canReset = !!ui.host.reset && (s.pointsSpent > 0 || !!b.secondary);
  return (
    <>
      <div class="sk-four">
        {four.map(([id, label]) => <div key={id} class="sk-stat"><span>{label}</span><b>{byId.get(id)?.text ?? '—'}</b></div>)}
      </div>
      {onFull && (
        <button type="button" class="sk-take sk-wide" onClick={onFull}>
          <span class="sk-2l"><b>Every stat, damage dealt, copy a build</b><em>the tower's full page</em></span>
        </button>
      )}
      <button type="button" class="sk-take sk-wide" aria-disabled={!canReset} onClick={() => { if (canReset) setAsk('reset'); else ui.say('Nothing spent on this tower yet.', true); }}>
        <span class="sk-2l"><b>Start this tower over</b><em>every point back · free</em></span>
      </button>
      {el ? (
        <div class="sk-two" style={elStyle(el.def.id)}>
          <button type="button" class="sk-take is-elline" aria-disabled={!!locked} onClick={() => { if (locked) ui.say(locked, true); else setAsk('change'); }}>Change element</button>
          <button type="button" class="sk-take is-elline" aria-disabled={!!locked} onClick={() => { if (locked) ui.say(locked, true); else setAsk('remove'); }}>Remove {el.def.name}</button>
        </div>
      ) : (
        <p class="sk-hint">An element can be changed or removed here once the tower has one.</p>
      )}
      {locked && <p class="sk-hint">{locked}</p>}
    </>
  );
}
