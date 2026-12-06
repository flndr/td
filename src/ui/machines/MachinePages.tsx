// Machine mode: the two full-screen pages of a machine, opened from its panel (and the tree by a double tap on
// the machine): the mastery TREE and the CHARACTER PAGE.
//
// ============================== MOUNT POINT (src/mastery components) ==============================
// The tree and the character page are built ONCE, by the tree's author, in src/mastery/** (the published
// preview's look and behaviour: the three-lane tree with its mastery picker and node window with highlighted
// before/after, the MachineSheetView with its item slots). This file HOSTS them with live data from the game:
// everything they need is in `HostProps` below, and `Embedded` is the one place that hands those props on.
// Until that component is delivered (the lead forwards its exact props), `Embedded` is null and the plain
// stand-ins at the end of this file keep the game playable: a node list with the same purchases and the same
// before/after data, and a sheet printed section by section. They are not the design and go when the
// component lands: replace the body of `Embedded`, delete `StandInTree` and `StandInSheet`.
// ===================================================================================================
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import * as S from '../store';
import * as M from './store';
import type { Machine, LevelQuote, NodeQuote } from '../../types';
import type { ItemDef, ItemId, MachineSheet, NodeId, SheetOffer } from '../../mastery/contract';
import { TREE, canBuy, numeral, reasonText, type TreeNode } from '../../mastery/model';
import { changedOnly, diffOffer, type LineChange } from '../../mastery/sheet';
import { fmt } from '../num';
import { Gold, ItemMark, Lane, MachinePortrait, RARITY_COLOUR } from './parts';
import { frameName, laneTitle, lanesByPoints, nodePlace, type NextStep, type Plan } from './logic';
import type { MachinePort } from './port';

/** What the shell's machine controller gives the pages (installed once; see controller `host`). */
export interface PageHost {
  machine(): Machine | null;
  buyNode(m: Machine, node: NodeId): boolean;
  refundNode(m: Machine, node: NodeId): boolean;
  buyLevels(m: Machine, count: number): number;
  port(): MachinePort;
  nameOf(m: Machine): string;
  planOf(m: Machine): Plan | null;
  stepOf(m: Machine): NextStep | null;
  nodeQuote(m: Machine, node: NodeId): NodeQuote;
  levelQuote(m: Machine, count: number): LevelQuote;
  gold(): number;
}
let host: PageHost | null = null;
export function setPageHost(h: PageHost): void { host = h; }

/** Everything a hosted component of src/mastery gets: the live machine (it IS a MachineBuild; the simulation
 *  mutates it in place, so `version` changes whenever it may have changed), the quotes and offers of the game,
 *  and the callbacks that go through the game (buyNode, refundNode, buyLevel, fitItem, takeOffItem). */
export interface HostProps {
  tab: 'tree' | 'sheet';
  version: number;
  machine: Machine;
  name: string;
  gold: number;
  /** World age the tree sees (0 Industrial .. 2 Future) and the machine's frame. */
  frame: number;
  points: number; pointsLeft: number;
  /** The build the machine follows (its nodes in buying order) and its next node, or null. */
  plan: readonly NodeId[] | null;
  planName: string | null;
  next: NodeId | null;
  sheet: MachineSheet;
  slots: readonly (ItemId | null)[];
  stash: readonly ItemId[];
  catalogue: readonly ItemDef[];
  quote(node: NodeId): NodeQuote;
  offer(node: NodeId): SheetOffer | null;
  refundOffer(node: NodeId): SheetOffer | null;
  levelQuote(count: number): LevelQuote;
  levelOffer(count: number): SheetOffer | null;
  itemOffer(item: ItemId, slot?: number): SheetOffer | null;
  takeOffOffer(slot: number): SheetOffer | null;
  takeOffPause(slot: number): number;
  onBuy(node: NodeId): void;
  onRefund(node: NodeId): void;
  onBuyLevel(count: number): void;
  onFit(item: ItemId, slot?: number): void;
  onTakeOff(slot: number): void;
  onOpenStash(): void;
  onFollow(): void;
  onCopy(): void;
  onClose(): void;
  onTab(tab: 'tree' | 'sheet'): void;
}

/** THE MOUNT POINT: the component of src/mastery that draws the tree and the character page, or null while
 *  it is not delivered. */
const Embedded: ((p: HostProps) => JSX.Element) | null = null;

function hostProps(h: PageHost, m: Machine, pg: M.PageView, version: number): HostProps {
  const port = h.port();
  const plan = h.planOf(m);
  const step = h.stepOf(m);
  return {
    tab: pg.tab, version, machine: m, name: h.nameOf(m), gold: h.gold(), frame: m.worldAge,
    points: m.points, pointsLeft: m.pointsLeft,
    plan: plan ? plan.nodes : null, planName: plan ? plan.name : null, next: step && step.kind === 'plan' ? step.node : null,
    sheet: port.sheet(m), slots: port.slots(m), stash: port.stash(), catalogue: port.catalogue(),
    quote: (node) => h.nodeQuote(m, node),
    offer: (node) => port.nodeOffer(m, node),
    refundOffer: (node) => port.refundOffer(m, node),
    levelQuote: (count) => h.levelQuote(m, count),
    levelOffer: (count) => port.levelOffer(m, count),
    itemOffer: (item, slot) => port.itemOffer(m, item, slot),
    takeOffOffer: (slot) => port.takeOffOffer(m, slot),
    takeOffPause: (slot) => port.takeOffPause(m, slot),
    onBuy: (node) => { h.buyNode(m, node); },
    onRefund: (node) => { h.refundNode(m, node); },
    onBuyLevel: (count) => { h.buyLevels(m, count); },
    onFit: (item) => M.act().fitNow(item, m.id),
    onTakeOff: (slot) => M.act().takeOff(slot),
    onOpenStash: () => M.act().openStash(m.id),
    onFollow: () => M.act().openBuilds(),
    onCopy: () => M.act().copyBuild(),
    onClose: () => M.act().closePage(),
    onTab: (tab) => M.act().setPageTab(tab),
  };
}

export function MachinePageLayer(): JSX.Element | null {
  const pg = M.page.value;
  const version = M.version.value;
  void S.gold.value; // the pages show prices against the gold at hand
  if (!pg || !host) return null;
  const m = host.machine();
  if (!m) return null;
  const p = hostProps(host, m, pg, version);
  const pauses = S.saveData.value.treePause;
  return (
    <div class="mpg" role="dialog" aria-label={`${p.name}: ${pg.tab === 'tree' ? 'mastery tree' : 'character page'}`} key={pg.key}>
      <header class="mpg-head">
        <button class="ag-btn ag-sq" aria-label="Back to the board" onClick={p.onClose}>
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4L6.5 10L12.5 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <MachinePortrait frame={m.worldAge} lanes={lanesByPoints(m).map((l) => l.mastery)} size={40} />
        <span class="mpg-id">
          <span class="mpg-name">{p.name}</span>
          <span class="mpg-sub">Level {m.level} · {frameName(m.worldAge)} · <b class={p.pointsLeft > 0 ? 'has' : ''}>{p.pointsLeft} {p.pointsLeft === 1 ? 'point' : 'points'} free</b></span>
        </span>
        <span class="mpg-gold"><Gold v={p.gold} /></span>
      </header>
      <div class="mpg-tabs" role="tablist">
        <button role="tab" aria-selected={pg.tab === 'tree'} class={'mpg-tab' + (pg.tab === 'tree' ? ' on' : '')} onClick={() => p.onTab('tree')}>TREE</button>
        <button role="tab" aria-selected={pg.tab === 'sheet'} class={'mpg-tab' + (pg.tab === 'sheet' ? ' on' : '')} onClick={() => p.onTab('sheet')}>CHARACTER</button>
        <button class={'mpg-pause' + (pauses ? ' on' : '')} aria-pressed={pauses}
          aria-label={pauses ? 'The game is paused while this page is open. Tap to let it run' : 'The game runs on behind this page. Tap to pause it here'}
          onClick={() => M.act().setTreePause(!pauses)}>{pauses ? 'GAME PAUSED HERE' : 'GAME RUNS ON'}</button>
      </div>
      <div class="mpg-body">
        {Embedded ? <Embedded {...p} /> : pg.tab === 'tree' ? <StandInTree p={p} /> : <StandInSheet p={p} />}
      </div>
    </div>
  );
}

// =====================================================================================================
// STAND-INS (until the src/mastery component is delivered; see the mount point at the top)
// =====================================================================================================

const MULS: readonly number[] = [1, 5, 10, Infinity];
const toneClass = (t: string): string => (t === 'better' || t === 'new' ? 'better' : t === 'worse' || t === 'gone' ? 'worse' : 'changed');

function ChangeRows({ offer }: { offer: SheetOffer | null }): JSX.Element | null {
  if (!offer) return null;
  const d = changedOnly(diffOffer(offer));
  const rows: { title: string; l: LineChange }[] = [];
  for (const s of d.sections) for (const l of s.lines) rows.push({ title: s.title, l });
  const fx = d.sections.flatMap((s) => s.effects.filter((e) => e.tone === 'new' || e.tone === 'gone').map((e) => ({ e, title: s.title })));
  if (!rows.length && !fx.length) return <p class="st-none">Nothing on its sheet changes in numbers.</p>;
  return (
    <div class="st-changes">
      {rows.slice(0, 10).map(({ title, l }, i) => (
        <span class={'st-ch ' + toneClass(l.tone)} key={i}>
          <span class="st-ch-l">{title} · {l.label}</span>
          <span class="st-ch-b">{l.before ? l.before.text : '–'}</span>
          <b class="st-ch-a">→ {l.after ? l.after.text : '–'}</b>
        </span>
      ))}
      {fx.map(({ e }, i) => <span class={'st-fx ' + (e.tone === 'new' ? 'better' : 'worse')} key={'f' + i}>{e.tone === 'new' ? '+' : '−'} <b>{e.effect.name}</b>: {e.effect.text}</span>)}
    </div>
  );
}

function NodeWindow({ p, id, onClose }: { p: HostProps; id: NodeId; onClose: () => void }): JSX.Element | null {
  const n = TREE.nodes[id];
  if (!n) return null;
  const q = p.quote(id);
  const chk = canBuy(p.machine, id);
  const offer = q.owned ? (q.refundable ? p.refundOffer(id) : null) : p.offer(id);
  return (
    <div class="st-win-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section class="st-win" role="dialog" aria-label={n.name} style={{ '--lc': TREE.lane[n.lane].colour }}>
        <header class="st-win-head">
          <Lane id={n.lane} size={22} />
          <span class="st-win-t"><b>{n.name}</b><span>{nodePlace(id)} · {q.cost} {q.cost === 1 ? 'point' : 'points'}{q.owned ? ' · owned' : ''}</span></span>
          <button class="ag-btn ag-sq ag-plain" aria-label="Close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          </button>
        </header>
        <div class="st-win-body sheet-scroll">
          <p class="st-line">{n.line}</p>
          {n.rule && <p class="st-rule">{n.rule}</p>}
          <span class="ag-lbl">{q.owned ? 'IF YOU REFUND IT' : 'WHAT CHANGES ON THIS MACHINE'}</span>
          <ChangeRows offer={offer} />
          {!q.owned && !chk.ok && <p class="st-why">{chk.reasons.map((r) => reasonText(r)).join('. ')}.</p>}
          {q.owned && !q.refundable && <p class="st-why">Other nodes it owns depend on this one: refund those first.</p>}
          {q.owned && q.refundable && <p class="st-why ok">Refunding is free: {q.cost} {q.cost === 1 ? 'point' : 'points'} back at once.{q.refundPause > 0 ? ` Its weapons then stand still for ${q.refundPause} s.` : ' Bought a moment ago: no pause.'}</p>}
        </div>
        <div class="st-win-btns">
          <button class="ag-btn ag-later" onClick={onClose}>Close</button>
          {q.owned
            ? <button class="ag-btn st-refund" disabled={!q.refundable} onClick={() => { p.onRefund(id); onClose(); }}>Refund · {q.cost} back{q.refundPause > 0 ? ` · ${q.refundPause} s pause` : ''}</button>
            : <button class="ag-btn ag-primary" disabled={!q.ok} onClick={() => { p.onBuy(id); onClose(); }}>{n.kind === 'core' && n.install ? 'Install' : 'Buy'} · {q.cost} {q.cost === 1 ? 'point' : 'points'}</button>}
        </div>
      </section>
    </div>
  );
}

function NodeChip({ p, n, onOpen }: { p: HostProps; n: TreeNode; onOpen: (id: NodeId) => void }): JSX.Element {
  const q = p.quote(n.id);
  const aged = n.age > p.frame;
  const st = q.owned ? 'owned' : q.ok ? 'buy' : aged ? 'aged' : 'locked';
  return (
    <button class={'st-node ' + st + (p.next === n.id ? ' next' : '')} onClick={() => onOpen(n.id)}
      aria-label={`${n.name}, ${q.owned ? 'owned' : q.ok ? `can be bought for ${q.cost} points` : aged ? 'opens in a later age' : `locked, ${q.cost} points`}`}>
      <span class="st-node-n">{n.kind === 'core' ? numeral(n.grade) + ' ' : ''}{n.name}</span>
      <span class="st-node-c">{q.owned ? '✓' : q.cost}</span>
    </button>
  );
}

/** STAND-IN for the tree: the machine's lanes (or all eight for an empty machine) as rows of nodes, with the
 *  same purchases, refunds and before/after data the real tree will use. */
function StandInTree({ p }: { p: HostProps }): JSX.Element {
  const [open, setOpen] = useState<NodeId | null>(null);
  const m = p.machine;
  const run = m.modules.map((t) => t.type);
  const maxLanes = TREE.rules.maxLanes ?? 2;
  const [more, setMore] = useState(false);
  const lanes = TREE.lanes.filter((l) => run.includes(l.id) || run.length === 0 || (more && run.length < maxLanes));
  const pair = run.length >= 2 ? TREE.synergies.filter((s) => run.includes(s.lane) && run.includes(s.laneB)) : [];
  return (
    <div class="st sheet-scroll">
      <p class="st-standin">Stand-in list until the tree component of the preview is embedded here. Purchases and numbers are the game's.</p>
      {lanes.map((l) => (
        <section class="st-lane" key={l.id} style={{ '--lc': l.colour }}>
          <header class="st-lane-h"><Lane id={l.id} size={20} /><b>{l.title}</b><span>{run.includes(l.id) ? `grade ${numeral((m.modules.find((t) => t.type === l.id)?.grade ?? 0))}` : l.installs}</span></header>
          <div class="st-row"><span class="st-row-l">Core</span><div class="st-nodes">{l.core.map((n) => <NodeChip key={n.id} p={p} n={n} onOpen={setOpen} />)}</div></div>
          {run.includes(l.id) && l.paths.map((path) => (
            <div class="st-row" key={path.id}><span class="st-row-l">{path.name}</span><div class="st-nodes">{path.tiers.map((n) => <NodeChip key={n.id} p={p} n={n} onOpen={setOpen} />)}</div></div>
          ))}
        </section>
      ))}
      {pair.length > 0 && (
        <section class="st-lane" style={{ '--lc': '#e8ecff' }}>
          <header class="st-lane-h"><b>{p.name}</b><span>combination nodes of {laneTitle(run[0])} and {laneTitle(run[1])}</span></header>
          <div class="st-row"><span class="st-row-l">Combine</span><div class="st-nodes">{pair.map((n) => <NodeChip key={n.id} p={p} n={n} onOpen={setOpen} />)}</div></div>
        </section>
      )}
      {run.length > 0 && run.length < maxLanes && (
        <button class="ag-btn ag-later st-more" onClick={() => setMore(!more)}>{more ? 'Hide the other masteries' : `Add a second mastery (${TREE.rules.cost.install[run.length]} points)`}</button>
      )}
      <div class="st-foot">
        {MULS.map((c) => {
          const q = p.levelQuote(c);
          const label = c === Infinity ? 'Max' : `x${c}`;
          return (
            <button key={label} class={'ag-btn st-lv' + (q.levels > 0 ? '' : ' poor')} disabled={q.levels === 0} onClick={() => p.onBuyLevel(c)}>
              <b>Level {label}</b><span>{q.levels > 0 ? <>+{q.levels} · <Gold v={q.cost} /></> : <Gold v={q.cost} poor />}</span>
            </button>
          );
        })}
        <button class="ag-btn st-lv" onClick={p.onFollow}><b>Build</b><span>{p.planName ?? 'follow one'}</span></button>
      </div>
      {open && <NodeWindow p={p} id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** STAND-IN for the character page: the machine's sheet, section by section, and its item slots. */
function StandInSheet({ p }: { p: HostProps }): JSX.Element {
  const sh = p.sheet;
  const item = (id: ItemId): ItemDef | null => p.catalogue.find((d) => d.id === id) ?? null;
  return (
    <div class="st sheet-scroll">
      <p class="st-standin">Stand-in until the character page of the preview is embedded here. The numbers are the game's.</p>
      <div class="st-headline">
        {sh.headline.map((l) => <span class="st-fig" key={l.key}><span>{l.label}</span><b>{l.text}</b>{l.note && <small>{l.note}</small>}</span>)}
      </div>
      <section class="st-lane" style={{ '--lc': '#b38cff' }}>
        <header class="st-lane-h"><b>Items</b><span>{p.slots.filter(Boolean).length} of {p.slots.length} slots · {p.stash.length} in the stash</span></header>
        {p.slots.map((id, i) => {
          const d = id ? item(id) : null;
          return (
            <div class="ms-item" key={i} style={{ '--rc': d ? RARITY_COLOUR[d.rarity] : 'var(--ag-muted)' }}>
              <ItemMark rarity={d?.rarity} empty={!id} size={22} />
              <span class="ms-item-t"><b>{d ? d.name : id ? id : `Slot ${i + 1}: free`}</b>{d && <span>{d.line}</span>}</span>
              {id ? <button class="ag-btn ms-go" onClick={() => p.onTakeOff(i)}>Take off{p.takeOffPause(i) > 0 ? ` · ${p.takeOffPause(i)} s` : ''}</button>
                : <button class="ag-btn ms-go" disabled={p.stash.length === 0} onClick={p.onOpenStash}>Fit</button>}
            </div>
          );
        })}
      </section>
      {sh.sections.map((s) => (
        <section class="st-lane" key={s.id} style={{ '--lc': s.mastery ? TREE.lane[s.mastery].colour : '#e8ecff' }}>
          <header class="st-lane-h">{s.mastery && <Lane id={s.mastery} size={20} />}<b>{s.title}</b></header>
          {s.lines.map((l) => <span class="st-stat" key={l.key}><span>{l.label}{l.note && <small> · {l.note}</small>}</span><b>{l.text}</b></span>)}
          {s.effects.map((e) => <span class="st-fx" key={e.id}><b>{e.name}</b>: {e.text}</span>)}
        </section>
      ))}
      <div class="st-foot">
        <button class="ag-btn st-lv" onClick={p.onFollow}><b>Build</b><span>{p.planName ?? 'follow one'}</span></button>
        <button class="ag-btn st-lv" onClick={p.onCopy}><b>Copy build</b><span>{fmt(p.machine.nodes.length)} nodes</span></button>
        <button class="ag-btn st-lv" onClick={p.onOpenStash}><b>Stash</b><span>{p.stash.length} items</span></button>
      </div>
    </div>
  );
}
