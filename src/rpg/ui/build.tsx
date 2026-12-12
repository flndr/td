// The Build screen: everything a tower can buy on ONE screen, no map to drag (concept/redesign/preview.html,
// rules in concept/docs/TOWER_RPG_LANES.md). Four lanes (one tap, one step), the three forms as pictures of the
// tower they make (a sheet to take one, from level 12), the form's three upgrades, the second weapon named by
// what it adds (a sheet, from level 8) and its bar, the pairing's two synergies (a sheet, from level 20) and the
// chosen one's bar. Every purchase goes through the host. What cannot be bought says so by its look; a tap on it
// says why on the message line, never in a dialog. Found in the data by the contract's fields (shape.ts).
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { WEAPON_IDS, type LaneId, type NodeDef, type Offer, type OfferLine, type WeaponId } from '../contract';
import { RULES, WEAPONS } from '../data';
import { offer, secondaryOptions } from '../model';
import { TowerFrame, wname, wshortName } from './common';
import { useUi, type Ui } from './ctx';
import { Glyph } from './glyph';
import { ElementRow } from './element';
import { IcCheck, IcLock, IcReset, IcStar } from './icons';
import { Portrait } from './portrait';
import { addsOf, formOf, gatewayOf, pairShape, pairTitle, shapeOf, synergyOf, type WeaponShape } from './shape';

/* ---------------------------------------------------------------- icons of the lanes */

const LP = { width: 22, height: 22, viewBox: '0 0 20 20', 'aria-hidden': true } as const;
const LANE_ICON: Record<LaneId, () => JSX.Element> = {
  speed: () => <svg {...LP} fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5l5 5-5 5M11 5l5 5-5 5" /></svg>,
  power: () => <svg {...LP} fill="currentColor"><path d="M10 1l2.2 5.3L18 5l-3.2 4.7L19 13l-5.6.3L12 19l-2-5-2 5-1.4-5.7L1 13l4.2-3.3L2 5l5.8 1.3z" /></svg>,
  reach: () => <svg {...LP} fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7.5" /><circle cx="10" cy="10" r="3" /><path d="M10 0v4M10 16v4M0 10h4M16 10h4" stroke-linecap="round" /></svg>,
  spread: () => <svg {...LP} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 10h6M8 10l9-6M8 10h9M8 10l9 6" /><circle cx="8" cy="10" r="1.6" fill="currentColor" /></svg>,
};
export const LaneIcon = ({ lane }: { lane: LaneId }): JSX.Element => LANE_ICON[lane]();
const LANE_TINT: Record<LaneId, string> = { speed: 'speed', power: 'power', reach: 'reach', spread: 'spread' };

/* ---------------------------------------------------------------- the screen */

export function Build(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const s = ui.sheet.value;
  const sh = shapeOf(b.weapon);
  const form = formOf(b);
  const sub = sh ? [form?.name ?? 'No form yet', b.secondary ? pairTitle(b.weapon, b.secondary) : null].filter(Boolean).join(' · ') : 'Being rebuilt';
  if (!sh) {
    return (
      <TowerFrame sub={sub}>
        <div class="rb-wait">
          <Portrait weapon={b.weapon} spec={null} secondary={b.secondary} class="rb-wait-pic" label={wname(b.weapon)} />
          <h2>This weapon is being rebuilt</h2>
          <p class="rp-fine">Its skills move to the new lanes and forms soon. Until then it fights with what it has.</p>
        </div>
      </TowerFrame>
    );
  }
  return (
    <TowerFrame sub={sub} bodyClass="rb-body">
      <Head />
      <Sec title="Lanes" note="one tap, one step" />
      {sh.lanes.map((n) => <LaneRow key={n.id} n={n} />)}
      <Forms sh={sh} />
      {/* the chosen form's row stands right above: its upgrades need no heading of their own */}
      {form && sh.upgrades(form).map((n) => <UpRow key={n.id} n={n} />)}
      <ElementRow />
      <Second />
      <Synergy />
      {ui.host.reset && (s.pointsSpent > 0 || b.secondary) && (
        <button type="button" class="rp-btn rb-reset" onClick={() => ui.reset()}><IcReset size={16} /> Start this tower over · free</button>
      )}
      <ChoiceSheet />
    </TowerFrame>
  );
}

function Sec({ title, note, tone = '', more }: { title: string; note?: string; tone?: string; more?: { label: string; open: () => void } }): JSX.Element {
  return (
    <h2 class={`rb-sec ${tone}${more ? ' has-more' : ''}`}>
      <span>{title}</span>
      {more ? <button type="button" class="rb-more" onClick={more.open}>{more.label}</button> : note && <em>{note}</em>}
    </h2>
  );
}
/** Opens a choice sheet; the message line of the screen starts empty there. */
function choose(ui: Ui, c: NonNullable<Ui['choice']['value']>): void { ui.msg.value = null; ui.choice.value = c; }

function Head(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const s = ui.sheet.value;
  const form = formOf(b);
  const syn = synergyOf(b);
  return (
    <section class="rb-head">
      <Portrait weapon={b.weapon} spec={form?.path ?? null} secondary={b.secondary} class="rb-head-pic" frame={0.86}
        label={`${s.weapon.name}${form ? ', ' + form.name : ''}${b.secondary ? ', with ' + wname(b.secondary) : ''}`} />
      <div class="rb-head-t">
        <b>{form?.name ?? s.weapon.name}{b.secondary && <em> + {addsOf(b.secondary)}</em>}</b>
        <span>Lv {b.level}{syn ? ` · ${syn.name}` : form?.best ? ` · best vs ${form.best.toLowerCase()}` : ''}</span>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- bars (lanes, upgrades, the second weapon, a synergy) */

/** What the bar does now: the owned rank's text, or the first step's (muted) when none is owned. */
function nowText(n: NodeDef, rank: number): string { return rank > 0 ? n.ranks[rank - 1]?.text ?? '' : n.ranks[0]?.text ?? ''; }

/** A bar's look: full, poor (cannot be bought now: points, level, another choice), or open. */
function look(o: Offer): 'full' | 'poor' | 'open' { return o.rankNow >= o.rankMax ? 'full' : o.can ? 'open' : 'poor'; }

/** Buys one step, or says why not on the message line (a full bar, no points, a level). */
function tapBuy(ui: Ui, o: Offer, n: NodeDef): void {
  if (o.rankNow >= o.rankMax) { ui.say(`${n.name} is full.`, true); return; }
  if (!o.can) { ui.say(o.blockers[0] ?? (o.pointsFree < o.cost ? 'No points left. Train or wait for a level.' : 'Not possible right now.'), true); return; }
  ui.buyOne(n.id);
}

function Pips({ n, max }: { n: number; max: number }): JSX.Element {
  return <span class="rb-pips" aria-hidden="true">{Array.from({ length: max }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>;
}

function BarRow({ n, tone, icon, name }: { n: NodeDef; tone: string; icon: ComponentChildren; name: string }): JSX.Element {
  const ui = useUi();
  const o = offer(ui.build.value, n.id);
  const lk = look(o);
  const label = `${name}: ${o.rankNow} of ${o.rankMax}. ${lk === 'full' ? 'Full' : lk === 'poor' ? 'Not now' : `Buy one step for ${o.cost} point${o.cost === 1 ? '' : 's'}`}`;
  return (
    <button type="button" class={`rb-bar is-${lk} ${tone}`} aria-label={label} onClick={() => tapBuy(ui, o, n)}>
      <span class="rb-ic">{icon}</span>
      <span class="rb-mid">
        <span class="rb-nm"><b>{name}</b><span class={o.rankNow ? '' : 'is-none'}>{nowText(n, o.rankNow)}</span></span>
        <Pips n={o.rankNow} max={o.rankMax} />
      </span>
      <span class="rb-plus">{lk === 'full' ? 'MAX' : lk === 'poor' && o.state === 'locked' ? <IcLock size={16} /> : '+'}</span>
    </button>
  );
}

function LaneRow({ n }: { n: NodeDef }): JSX.Element {
  const lane = n.lane ?? 'spread';
  return <BarRow n={n} tone={`ln-${LANE_TINT[lane]}`} icon={<LaneIcon lane={lane} />} name={n.name} />;
}

function UpRow({ n }: { n: NodeDef }): JSX.Element {
  const ui = useUi();
  const o = offer(ui.build.value, n.id);
  const lk = look(o);
  // the line says what the next rank gives (the owned one when full)
  const line = lk === 'full' ? nowText(n, o.rankNow) : n.ranks[o.rankNow]?.text ?? '';
  return (
    <button type="button" class={`rb-up is-${lk}`} aria-label={`${n.name}: rank ${o.rankNow} of ${o.rankMax}. ${line}`} onClick={() => tapBuy(ui, o, n)}>
      <span class="rb-ic"><Glyph id={n.glyph} size={20} /></span>
      <span class="rb-mid"><b>{n.name}</b><span>{line}</span></span>
      <em class="rp-num">{o.rankNow}/{o.rankMax}</em>
      <span class="rb-plus">{lk === 'full' ? 'MAX' : '+'}</span>
    </button>
  );
}

/* ---------------------------------------------------------------- forms */

function Forms({ sh }: { sh: WeaponShape }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const form = formOf(b);
  const lv = RULES.keystoneLevel;
  if (form) {
    // chosen: one row (the forms change only by starting the tower over); its sheet on demand
    return (
      <>
        <Sec title="Form" tone="is-gold" more={{ label: 'What it does', open: () => choose(ui, { kind: 'form', id: form.id }) }} />
        <div class="rb-myform">
          <Portrait weapon={b.weapon} spec={form.path ?? null} secondary={b.secondary} class="rb-myform-pic" frame={0.8} />
          <span><b>{form.name}</b>{form.best && <span class="rb-best">{form.best}</span>}</span>
          {form.tradeoff && <small>{form.tradeoff}</small>}
        </div>
      </>
    );
  }
  return (
    <>
      <Sec title={`Form · level ${lv}`} note={b.level < lv ? `pick one at level ${lv}` : 'tap a picture'} tone="is-gold" />
      <div class="rb-forms">
        {sh.forms.map((f) => {
          const o = offer(b, f.id);
          const cls = b.level < lv ? 'is-locked' : o.can ? 'is-ready' : 'is-poor';
          const small = b.level < lv ? `from level ${lv}` : o.can ? `${o.cost} points` : `needs ${o.cost} points`;
          return (
            <button key={f.id} type="button" class={`rb-form ${cls}`} onClick={() => { choose(ui, { kind: 'form', id: f.id }); }}
              aria-label={`${f.name}, best against ${f.best ?? '?'}. ${small}`}>
              <Portrait weapon={b.weapon} spec={f.path ?? null} secondary={b.secondary} class="rb-form-pic" frame={0.72} />
              <b>{f.name}</b>
              {f.best && <span class="rb-best">{f.best}</span>}
              <small>{small}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- the second weapon */

function Second(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const gw = RULES.gateway;
  if (b.secondary) {
    const ps = pairShape(b.weapon, b.secondary);
    const title = pairTitle(b.weapon, b.secondary);
    return (
      <>
        <Sec title={`Second weapon · ${wshortName(b.secondary)}`} tone="is-purple" more={{ label: 'What it adds', open: () => choose(ui, { kind: 'second', id: b.secondary! }) }} />
        {ps?.lane
          ? <BarRow n={ps.lane} tone="ln-second" icon={<Glyph id={b.secondary} size={22} />} name={title} />
          : <p class="rb-none">{title}: this pairing is being rebuilt.</p>}
      </>
    );
  }
  const others = WEAPON_IDS.filter((w) => w !== b.weapon);
  return (
    <>
      <Sec title={`Second weapon · level ${gw.level}`} note={b.level < gw.level ? `from level ${gw.level}` : `adds one thing · ${gw.cost} points`} tone="is-purple" />
      <div class="rb-seconds">
        {others.map((w) => (
          <button key={w} type="button" class={`rb-second${b.level < gw.level ? ' is-locked' : ''}`} onClick={() => { choose(ui, { kind: 'second', id: w }); }}
            aria-label={`${addsOf(w)}, from the ${wname(w)}`}>
            <b>{addsOf(w)}</b><span>{wshortName(w)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- the synergy */

function Synergy(): JSX.Element | null {
  const ui = useUi();
  const b = ui.build.value;
  if (!b.secondary) return null;
  const ps = pairShape(b.weapon, b.secondary);
  if (!ps || !ps.synergies.length) return null;
  const lv = RULES.hybridKeystoneLevel;
  const mine = synergyOf(b);
  if (mine) {
    const bar = ps.bar(mine);
    return (
      <>
        <Sec title="Synergy" tone="is-gold" more={{ label: 'What it does', open: () => choose(ui, { kind: 'synergy', id: mine.id }) }} />
        {bar
          ? <BarRow n={bar} tone="ln-syn" icon={<Glyph id={mine.glyph} size={22} />} name={mine.name} />
          : <p class="rb-none">{mine.name}</p>}
      </>
    );
  }
  return (
    <>
      <Sec title={`Synergy · level ${lv}`} note={b.level < lv ? `pick one of two at level ${lv}` : 'pick one of two'} tone="is-gold" />
      <div class="rb-syns">
        {ps.synergies.map((k) => {
          const o = offer(b, k.id);
          return (
            <button key={k.id} type="button" class={`rb-syn${b.level < lv ? ' is-locked' : o.can ? ' is-ready' : ''}`} onClick={() => { choose(ui, { kind: 'synergy', id: k.id }); }}>
              {k.best && <span class="rb-best">{k.best}</span>}
              <b>{k.name}</b>
              <small>{b.level < lv ? `from level ${lv}` : o.can ? `${o.cost} points · tap to look` : `needs ${o.cost} points`}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- the choice sheet */

function ChoiceSheet(): JSX.Element | null {
  const ui = useUi();
  const c0 = ui.choice.value;
  // the element's sheets are the element tab's (element.tsx)
  const c = c0 && (c0.kind === 'form' || c0.kind === 'synergy' || c0.kind === 'second') ? c0 : null;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (c) ref.current?.focus(); }, [c?.kind, c?.id]);
  if (!c) return null;
  const close = () => { ui.choice.value = null; };
  return (
    <div class="rb-sheet" role="dialog" aria-modal="true" aria-label="Choice" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class="rb-sheet-in" ref={ref} tabIndex={-1}>
        {c.kind === 'second' ? <SecondBody w={c.id} close={close} /> : <NodeBody id={c.id} kind={c.kind} close={close} />}
      </div>
    </div>
  );
}

function Lines({ lines }: { lines: OfferLine[] }): JSX.Element | null {
  const rows = lines.filter((l) => l.id === 'dps' || l.dir !== 'same').slice(0, 6);
  if (!rows.length) return null;
  return (
    <table class="rb-cmp">
      <tbody>
        {rows.map((l) => (
          <tr key={l.id} class={`is-${l.dir}`}>
            <th>{l.label === 'Direct DPS' ? 'DPS' : l.label}</th>
            <td class="rp-num">{l.before}</td>
            <td class="rb-cmp-to rp-num">{l.after}</td>
            <td class="rb-cmp-d rp-num">{l.delta || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Note(): JSX.Element | null {
  const m = useUi().msg.value;
  return m ? <p class={`rb-note${m.bad ? ' is-bad' : ''}`} role={m.bad ? 'alert' : 'status'} key={m.key}>{m.text}</p> : null;
}

function NodeBody({ id, kind, close }: { id: string; kind: 'form' | 'synergy'; close: () => void }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const o = offer(b, id);
  const n = o.node;
  const owned = o.rankNow > 0;
  const lv = kind === 'form' ? RULES.keystoneLevel : RULES.hybridKeystoneLevel;
  const take = () => { if (ui.buyOne(id)) { close(); ui.say(`${n.name}: taken.`); } };
  const why = owned ? (kind === 'form' ? 'Your form' : 'Your synergy') : o.state === 'excluded' ? `You have another ${kind}` : b.level < lv ? `From level ${lv}` : o.blockers[0] ?? `Needs ${o.cost} points`;
  return (
    <>
      <Portrait weapon={b.weapon} spec={kind === 'form' ? n.path ?? null : formOf(b)?.path ?? null} secondary={b.secondary} class="rb-sheet-pic" frame={0.62} label={n.name} />
      <span class="rb-tag">{kind === 'form' ? `A form of the ${wname(b.weapon)}` : `Synergy of ${pairTitle(b.weapon, b.secondary!)}`}</span>
      <h3>{n.name}</h3>
      <p class="rb-say">{n.ranks[0]?.text}</p>
      <div class="rb-chips">
        {n.best && <span class="is-good">Best against {n.best.toLowerCase()}</span>}
        {(n.tradeoff || o.tradeoff) && <span class="is-price">{n.tradeoff || o.tradeoff}</span>}
      </div>
      {!owned && <Lines lines={o.lines} />}
      <Note />
      <div class="rb-sheet-btns">
        <button type="button" class="rp-btn" onClick={close}>Back</button>
        <button type="button" class="rp-btn rb-go" disabled={!o.can} onClick={take}>
          {o.can ? <>Take {n.name} · {o.cost}<IcStar size={14} /></> : owned ? <><IcCheck size={16} /> {why}</> : why}
        </button>
      </div>
    </>
  );
}

function SecondBody({ w, close }: { w: WeaponId; close: () => void }): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const ps = pairShape(b.weapon, w);
  const opt = secondaryOptions(b).find((x) => x.weapon === w);
  const gate = gatewayOf(w);
  const o = gate ? offer(b, gate.id) : null;
  const can = !!opt?.can && !b.secondary;
  const why = b.secondary ? 'This tower has its second weapon' : b.level < RULES.gateway.level ? `From level ${RULES.gateway.level}` : opt?.blockers[0] ?? `Needs ${RULES.gateway.cost} points`;
  const take = () => { if (ui.pick(w)) { close(); ui.say(`${pairTitle(b.weapon, w)}: taken.`); } };
  const text = ps?.pair.gateway.text || WEAPONS[w].secondary.signature;
  return (
    <>
      <Portrait weapon={b.weapon} spec={formOf(b)?.path ?? null} secondary={w} class="rb-sheet-pic" frame={0.62} label={`${wname(b.weapon)} with ${wname(w)}`} />
      <span class="rb-tag is-purple">Second weapon: {wname(w)}</span>
      <h3>{pairTitle(b.weapon, w)}</h3>
      <p class="rb-say">{text}</p>
      <div class="rb-chips">
        <span class="is-second">Adds: {addsOf(w)}</span>
        {ps?.lane && <span>Then a bar of {ps.lane.ranks.length}</span>}
        {!ps && <span class="is-price">Pairing being rebuilt</span>}
      </div>
      {o && <Lines lines={o.lines} />}
      <Note />
      <div class="rb-sheet-btns">
        <button type="button" class="rp-btn" onClick={close}>Back</button>
        <button type="button" class="rp-btn rb-go is-purple" disabled={!can} onClick={take}>
          {can ? <>Add {addsOf(w)} · {RULES.gateway.cost}<IcStar size={14} /></> : why}
        </button>
      </div>
    </>
  );
}
