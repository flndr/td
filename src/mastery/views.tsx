// The views of the machine screen besides the tree, all driven by props:
//  MachineSheetView  the machine as a character: portrait, name, headline figures, a section per mastery, its
//                    combination, its item slots, and what its points went into;
//  ItemsView         the item slots and the items that can be fitted;
//  CombosView        the catalogue: the eight masteries against the eight, every pair a combination;
//  MasteryPicker     choosing the first mastery, and the second as a choice of a combination.
import { Fragment, type ComponentChildren, type JSX } from 'preact';
import { useState } from 'preact/hooks';
import { spineId, type ItemDef, type ItemId, type MachineSheet, type MasteryId, type NodeId, type SheetSection } from './contract';
import { ITEM_RULES } from './data/items';
import { MASTERY_RULES } from './data/rules';
import { LaneGlyph, LockI, PlusI } from './glyphs';
import {
  TREE, ageName, coreCount, cost, installCost, itemSlots, lanesOf, levelCap, machineName, machinePair, maxLanes, numeral, overdriveAt, pairOf, pointsAt, pointsSpent,
  type MachineBuild, type PairInfo,
} from './model';
import { Portrait } from './portrait';
import { changedKeys, type Tone } from './sheet';
import { pts, type NodeStatus } from './tree';
import { Hex, ItemIcon, RARITY_WORD } from './windows';

const RULES = MASTERY_RULES;
const EMPTY: ReadonlySet<string> = new Set();

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** A small number in words ("two"), digits past ten. */
export const numberWord = (n: number): string => WORDS[n] ?? String(n);
/** How many masteries a machine runs, from the rules, in the site's one wording: "at most two" ("one" when one). */
export const lanesWords = (): string => (maxLanes() === 1 ? 'one' : `at most ${numberWord(maxLanes())}`);

/** Focus (rules.focus): what a one-mastery machine gets for its unspent points, in percent; 0 when it does not apply. */
export function focusPct(b: MachineBuild, left: number): number {
  const per = RULES.focus?.pctPerPoint ?? 0;
  return per > 0 && lanesOf(b).length === 1 ? Math.max(0, left) * per : 0;
}
/** The slots a machine shows: what is fitted, padded to the slots its level has. */
export function slotsOf(b: MachineBuild, fitted?: readonly (ItemId | null)[] | null): (ItemId | null)[] {
  const n = Math.max(itemSlots(b.level), fitted?.length ?? 0);
  return Array.from({ length: n }, (_, i) => fitted?.[i] ?? null);
}

// ---------- the character sheet ----------
export interface MachineSheetViewProps {
  build: MachineBuild;
  /** Frame of the portrait: an index into the world ages, or a frame id of MACHINE_ART.frames. Default: the build's world age. */
  frame?: number | string;
  /** Its name. Default: by its build (its pair's name, its lane's name). */
  name?: string;
  /** Where the portrait's layered pictures are (Portrait's `base`). Default: MACHINE_ART.base. */
  artBase?: string;
  /** Unspent points. Default: by the model. */
  pointsLeft?: number;
  /** The machine's real numbers. Without it the sheet lists what the machine owns, in words only. */
  sheet?: MachineSheet | null;
  /** The sheet before the last purchase: every line and effect that differs from it is highlighted. */
  changedFrom?: MachineSheet | null;
  /** Items by id, for the slots. Default: the shipped catalogue is passed by the screen. */
  catalogue?: readonly ItemDef[];
  /** The item slots in order, null = empty. Default: sheet.items, else build.items, else empty slots by level. */
  fitted?: readonly (ItemId | null)[];
  /** Nodes bought a moment ago (the portrait's new module plays its motion). */
  fresh?: ReadonlySet<string>;
  /** An effect that is a node of the tree was tapped. */
  onNode?: (node: NodeId) => void;
  /** An item slot was tapped (its item, or null for an empty one). */
  onSlot?: (slot: number, item: ItemId | null) => void;
  /** The level was tapped. */
  onLevel?: () => void;
  /** Shown below the sheet. */
  children?: ComponentChildren;
}

function ToneMark({ tone }: { tone: Tone | undefined }): JSX.Element | null {
  if (!tone || tone === 'same') return null;
  return <i class={`mt-sh-mark is-${tone}`}>{tone === 'better' ? 'up' : tone === 'worse' ? 'down' : tone === 'new' ? 'new' : tone === 'gone' ? 'gone' : 'changed'}</i>;
}

function SheetLines({ sec, changed }: { sec: SheetSection; changed: Map<string, Tone> }): JSX.Element {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div class="mt-sh-lines">
      {sec.lines.map((l) => {
        const tone = changed.get(`${sec.id}/${l.key}`);
        return (
          <div key={l.key} class={'mt-sh-line' + (tone ? ` is-flash is-${tone}` : '') + (l.note ? ' has-note' : '')}
            onClick={l.note ? () => setOpen(open === l.key ? null : l.key) : undefined}>
            <span class="mt-sh-label">{l.label}</span>
            <span class="mt-sh-val"><b>{l.text}</b><ToneMark tone={tone} /></span>
            {l.note && open === l.key && <span class="mt-sh-note">{l.note}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function MachineSheetView({ build: b, frame, artBase, name, pointsLeft, sheet, changedFrom, catalogue = [], fitted, fresh = EMPTY, onNode, onSlot, onLevel, children }: MachineSheetViewProps): JSX.Element {
  const sp = pointsSpent(b);
  const have = pointsAt(b.level, b.worldAge);
  const left = pointsLeft ?? have - sp.total;
  const od = overdriveAt(b.level, b.worldAge);
  const run = lanesOf(b);
  const pair = machinePair(b);
  const changed = sheet && changedFrom ? changedKeys(changedFrom, sheet) : new Map<string, Tone>();
  const slots = slotsOf(b, fitted ?? sheet?.items ?? b.items);
  const nextSlot = ITEM_RULES.slotsAtLevel.find((l) => l > b.level);
  const focus = focusPct(b, left);
  const title = name ?? machineName(b);
  const ageIx = typeof frame === 'number' ? frame : b.worldAge;
  const own = new Set<string>(b.nodes);
  const syn = TREE.synergies.filter((s) => own.has(s.id));
  // what its own tree costs in all: its lanes with their installs, and their combination
  const ownTotal = run.reduce((sum, m, i) => sum + TREE.lane[m].cost + installCost(i), 0) + (pair ? pair.nodes.reduce((sum, n) => sum + n.baseCost, 0) : 0);
  const maxBar = Math.max(1, ...run.map((m) => sp.lanes[m]), sp.synergies, left);
  const effectNode = (id: string): NodeId | null => (TREE.nodes[id] ? (id as NodeId) : null);
  const section = (sec: SheetSection): JSX.Element | null => {
    if (sec.id === 'items') return null; // the slots show them
    const lane = sec.mastery ? TREE.lane[sec.mastery] : null;
    const isNew = changed.get(sec.id) === 'new';
    if (!sec.lines.length && !sec.effects.length) return null;
    return (
      <div key={sec.id} class={'mt-sh-sec mt-card' + (lane ? ' is-lane' : '') + (sec.id === 'synergies' ? ' is-syn' : '') + (isNew ? ' is-flash is-new' : '')}
        style={lane ? { '--c': lane.colour } : pair && sec.id === 'synergies' ? { '--c': TREE.lane[pair.a].colour, '--c2': TREE.lane[pair.b].colour } : undefined}>
        <div class="mt-sh-sechead">
          {lane && <span class="mt-sh-glyph"><LaneGlyph id={lane.id} size={18} /></span>}
          {sec.id === 'synergies' && pair && <Hex a={TREE.lane[pair.a].colour} b={TREE.lane[pair.b].colour} state="owned" size={30} />}
          <h3>{sec.title}</h3>
          {lane && <span class="mt-sh-pts mt-num">{sp.lanes[lane.id]}<small>pts</small></span>}
          {sec.id === 'synergies' && <span class="mt-sh-pts mt-num">{sp.synergies}<small>pts</small></span>}
          {isNew && <i class="mt-sh-mark is-new">new</i>}
        </div>
        {lane && <p class="mt-sh-installs">{lane.installs}</p>}
        <SheetLines sec={sec} changed={changed} />
        {sec.effects.length > 0 && (
          <ul class="mt-sh-effects">
            {sec.effects.map((e) => {
              const node = effectNode(e.id);
              const tone = changed.get(`${sec.id}#${e.id}`);
              return (
                <li key={e.id} class={(tone ? `is-flash is-${tone}` : '') + (node && onNode ? ' is-tap' : '')} onClick={node && onNode ? () => onNode(node) : undefined}>
                  <b>{e.name}</b><ToneMark tone={tone} />
                  <span>{e.text}</span>
                </li>
              );
            })}
          </ul>
        )}
        {lane && (
          <div class="mt-sh-paths">
            {lane.paths.map((p) => {
              const k = p.tiers.filter((t) => own.has(t.id)).length;
              return (
                <span key={p.id} class={'mt-ip' + (k ? ' is-on' : '')}>
                  <span>{p.name}</span>
                  <span class="mt-ip-pips" aria-label={`${k} of ${p.tiers.length}`}>{p.tiers.map((t, i) => <i key={t.id} class={i < k ? 'is-on' : ''} />)}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };
  // without real numbers: the same sections in words, from what the machine owns
  const worded: SheetSection[] = sheet ? [] : [
    ...run.map((m): SheetSection => {
      const l = TREE.lane[m];
      const grade = coreCount(b, m);
      return {
        id: m, mastery: m, title: `${l.title} ${numeral(grade - 1)}`, lines: [],
        effects: [
          { id: l.core[grade - 1].id, name: l.core[grade - 1].name, text: l.core[grade - 1].line, source: 'core' },
          ...l.paths.flatMap((p) => p.tiers.filter((t) => own.has(t.id)).map((t) => ({ id: t.id as string, name: t.name, text: t.line, source: 'tier' as const }))),
        ],
      };
    }),
    ...(syn.length ? [{ id: 'synergies', title: pair?.name ?? 'Combinations', lines: [], effects: syn.map((s) => ({ id: s.id as string, name: s.name, text: s.line, source: 'synergy' as const })) }] : []),
  ];
  const sections = sheet ? sheet.sections : worded;
  return (
    <div class="mt-sh">
      <div class="mt-sh-hero">
        <div class="mt-pc mt-pc-lg">
          <Portrait build={b} frame={frame} fresh={fresh} detail base={artBase} />
          <span class="mt-pc-frame">{RULES.worldAges[Math.max(0, Math.min(RULES.worldAges.length - 1, ageIx))]?.frame}</span>
        </div>
        <div class="mt-sh-id">
          <span class="mt-kick">{run.length >= 2 ? `${TREE.lane[run[0]].title} + ${TREE.lane[run[1]].title}` : run.length === 1 ? 'One mastery' : 'No mastery yet'}</span>
          <h2>{title}</h2>
          {pair?.line && <p class="mt-sh-pairline">{pair.line}</p>}
          <button class="mt-sh-level" onClick={onLevel} disabled={!onLevel}>
            <b class="mt-num">Level {b.level}</b>
            <span>{od > 0 ? `${have} with points + ${od} overdrive` : `cap ${levelCap(b.worldAge)} in the ${ageName(b.worldAge)}`}</span>
          </button>
          <div class="mt-sh-points">
            <span><b class="mt-num">{sp.total}</b> of {have} points spent</span>
            <span class={left > 0 ? 'is-left' : ''}><b class="mt-num">{left}</b> {focus > 0 ? 'spare' : 'left'}</span>
          </div>
          {focus > 0 && <p class="mt-focus"><b>Focus +{focus}%</b> {left} spare {left === 1 ? 'point' : 'points'} on a one-mastery machine</p>}
        </div>
      </div>

      {sheet && sheet.headline.length > 0 && (
        <div class="mt-sh-headline">
          {sheet.headline.map((l) => {
            const tone = changed.get(`headline/${l.key}`);
            return (
              <div key={l.key} class={'mt-sh-fig' + (tone ? ` is-flash is-${tone}` : '')}>
                <b class="mt-num">{l.text}</b>
                <span class="mt-lbl">{l.label}</span>
                <ToneMark tone={tone} />
              </div>
            );
          })}
        </div>
      )}
      {!sheet && run.length > 0 && <p class="mt-sh-nonum">The numbers of this machine are not connected here: the sheet lists what it owns.</p>}

      <div class="mt-sh-slots mt-card">
        <div class="mt-sh-sechead"><h3>Items</h3><span class="mt-sh-slotnote">{slots.filter(Boolean).length} of {slots.length} {slots.length === 1 ? 'slot' : 'slots'}{nextSlot ? ` · next at level ${nextSlot}` : ''}</span></div>
        <div class="mt-slots">
          {slots.map((id, i) => {
            const item = id ? catalogue.find((it) => it.id === id) : null;
            const tone = changed.get(`slot/${i}`);
            return (
              <button key={i} class={'mt-slot' + (item ? ` is-${item.rarity}` : ' is-empty') + (tone ? ' is-flash is-new' : '')} onClick={onSlot ? () => onSlot(i, id) : undefined} disabled={!onSlot}
                aria-label={item ? `Slot ${i + 1}: ${item.name}` : `Slot ${i + 1}: empty`}>
                {item ? <><ItemIcon item={item} size={36} /><span class="mt-slot-name">{item.name}</span></> : <><span class="mt-slot-plus"><PlusI size={18} /></span><span class="mt-slot-name">Empty slot</span></>}
              </button>
            );
          })}
          {nextSlot !== undefined && (
            <span class="mt-slot is-locked" aria-label={`A slot opens at level ${nextSlot}`}><span class="mt-slot-plus"><LockI size={16} /></span><span class="mt-slot-name">Level {nextSlot}</span></span>
          )}
        </div>
        {sheet?.sections.find((s) => s.id === 'items')?.effects.map((e) => (
          <p key={e.id} class={'mt-sh-itemfx' + (changed.get(`items#${e.id}`) ? ' is-flash is-new' : '')}><b>{e.name}</b> {e.text}</p>
        ))}
      </div>

      {sections.map(section)}
      {run.length === 0 && <p class="mt-sh-empty mt-card">A bare machine. Its first mastery decides what it is; its second, what the two become together.</p>}

      <div class="mt-sh-build mt-card">
        <div class="mt-sh-sechead"><h3>Where its points went</h3></div>
        <div class="mt-bars" role="table" aria-label="Points spent">
          {run.map((m) => {
            const l = TREE.lane[m];
            return (
              <div key={m} class="mt-bar" role="row" title={`${l.title}: ${pts(sp.lanes[m])}`}>
                <span class="mt-bar-name" role="cell"><span class="mt-bar-sw" style={{ '--c': l.colour }}><LaneGlyph id={m} size={13} /></span>{l.title}</span>
                <span class="mt-bar-track" role="cell"><i style={{ width: `${(sp.lanes[m] / maxBar) * 100}%`, '--c': l.colour }} /><b class="mt-num">{sp.lanes[m]}</b></span>
              </div>
            );
          })}
          {pair && (
            <div class={'mt-bar mt-bar-syn' + (sp.synergies ? '' : ' is-zero')} role="row" title={`${pair.name}: ${pts(sp.synergies)}`}>
              <span class="mt-bar-name" role="cell"><span class="mt-bar-sw mt-bar-sw-syn"><Hex a="currentColor" b="currentColor" state={sp.synergies ? 'owned' : 'locked'} size={20} /></span>Combination</span>
              <span class="mt-bar-track" role="cell"><i style={{ width: `${(sp.synergies / maxBar) * 100}%` }} /><b class="mt-num">{sp.synergies}</b></span>
            </div>
          )}
          <div class={'mt-bar mt-bar-left' + (left ? '' : ' is-zero')} role="row" title={`Not spent: ${pts(left)}`}>
            <span class="mt-bar-name" role="cell"><span class="mt-bar-sw mt-bar-sw-left" />{focus > 0 ? 'Spare (Focus)' : 'Not spent'}</span>
            <span class="mt-bar-track" role="cell"><i style={{ width: `${(Math.max(0, left) / maxBar) * 100}%` }} /><b class="mt-num">{left}</b></span>
          </div>
        </div>
        <p class="mt-limit">
          {run.length === 0
            ? `A machine runs ${lanesWords()} of the ${numberWord(TREE.lanes.length)} masteries and never holds more than ${RULES.pointCap} points.`
            : <>This machine holds <b>{have}</b> points. {run.length >= 2 ? 'Its two lanes and their combination cost' : 'Its lane costs'} <b>{ownTotal}</b> in all, and no machine ever holds more than {RULES.pointCap}: it cannot have everything.</>}
        </p>
      </div>
      {children}
    </div>
  );
}

// ---------- items ----------
export interface ItemsViewProps {
  build: MachineBuild;
  catalogue: readonly ItemDef[];
  /** The slots in order, null = empty. */
  fitted: readonly (ItemId | null)[];
  /** The items the player holds (the game's stash); null = every item of the catalogue can be fitted. */
  stash: readonly ItemId[] | null;
  /** An item was tapped: in a slot (its index) or in the list (null). */
  onItem: (item: ItemId, slot: number | null) => void;
  /** An empty slot was tapped. */
  onEmptySlot?: (slot: number) => void;
  /** Seconds the weapons pause when an item is taken off, as the host has it (0: no pause, the line is left out).
   *  Default: ITEM_RULES.unfitPause. */
  takeOffPause?: number;
}
const RARITIES = ['epic', 'rare', 'common'] as const;

export function ItemsView({ build: b, catalogue, fitted, stash, onItem, onEmptySlot, takeOffPause = ITEM_RULES.unfitPause }: ItemsViewProps): JSX.Element {
  const slots = slotsOf(b, fitted);
  const nextSlots = ITEM_RULES.slotsAtLevel.filter((l) => l > b.level);
  const held = (id: ItemId): number => (stash ? stash.filter((s) => s === id).length : Infinity);
  const shown = catalogue.filter((it) => !stash || held(it.id) > 0 || slots.includes(it.id));
  const group = (list: readonly ItemDef[]): JSX.Element => (
    <ul class="mt-items">
      {list.map((it) => {
        const at = slots.indexOf(it.id);
        const lane = it.mastery ? TREE.lane[it.mastery] : null;
        const n = held(it.id);
        return (
          <li key={it.id}>
            <button class={`mt-item is-${it.rarity}` + (at >= 0 ? ' is-fitted' : '')} onClick={() => onItem(it.id, at >= 0 ? at : null)}>
              <ItemIcon item={it} size={42} />
              <span class="mt-item-txt">
                <b>{it.name}</b>
                <span>{it.line}</span>
                <span class="mt-item-tags">
                  {at >= 0 && <i class="is-on">in slot {at + 1}</i>}
                  {lane && <i style={{ '--c': lane.colour }} class="is-lane">{lane.title} only</i>}
                  {it.kind !== 'fit' && <i>used at once</i>}
                  {stash && n > 1 && <i>x{n}</i>}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div class="mt-iv">
      <div class="mt-card mt-iv-slots">
        <div class="mt-sh-sechead"><h3>This machine's slots</h3><span class="mt-sh-slotnote">{slots.filter(Boolean).length} of {slots.length} filled</span></div>
        <div class="mt-slots">
          {slots.map((id, i) => {
            const item = id ? catalogue.find((it) => it.id === id) : null;
            return (
              <button key={i} class={'mt-slot' + (item ? ` is-${item.rarity}` : ' is-empty')} onClick={() => (id ? onItem(id, i) : onEmptySlot?.(i))} aria-label={item ? `Slot ${i + 1}: ${item.name}` : `Slot ${i + 1}: empty`}>
                {item ? <><ItemIcon item={item} size={36} /><span class="mt-slot-name">{item.name}</span></> : <><span class="mt-slot-plus"><PlusI size={18} /></span><span class="mt-slot-name">Empty slot</span></>}
              </button>
            );
          })}
          {nextSlots.map((l) => <span key={l} class="mt-slot is-locked"><span class="mt-slot-plus"><LockI size={16} /></span><span class="mt-slot-name">Level {l}</span></span>)}
        </div>
        <p class="mt-iv-note">
          An item works for the one machine it is fitted to. Fitting is free{takeOffPause > 0 ? `; taking one off stops the machine's weapons for ${takeOffPause} s` : ''}
          {ITEM_RULES.stackOnOneMachine ? '.' : ', and a machine carries one of each.'}
        </p>
      </div>
      {shown.length === 0 && <p class="mt-card mt-sh-empty">No items yet. A level-up of the run offers one out of three.</p>}
      {RARITIES.map((r) => {
        const list = shown.filter((it) => it.rarity === r && it.kind === 'fit');
        if (!list.length) return null;
        return <section key={r} class={`mt-iv-group is-${r}`}><h3>{RARITY_WORD[r]} <span>{list.length}</span></h3>{group(list)}</section>;
      })}
      {shown.some((it) => it.kind !== 'fit') && (
        <section class="mt-iv-group"><h3>Used at once <span>{shown.filter((it) => it.kind !== 'fit').length}</span></h3>{group(shown.filter((it) => it.kind !== 'fit'))}</section>
      )}
    </div>
  );
}

// ---------- the catalogue of combinations ----------
export interface CombosViewProps {
  build: MachineBuild;
  /** Draw the big grid with the names in its cells (wide screens). */
  wide: boolean;
  /** A pair was tapped. */
  onPair: (pair: PairInfo) => void;
  /** The host's own words under the head (the preview: a first-draft note and a link to the full catalogue). */
  note?: ComponentChildren;
}

export function CombosView({ build: b, wide, onPair, note }: CombosViewProps): JSX.Element {
  const run = lanesOf(b);
  const mine = machinePair(b);
  const [lane, setLane] = useState<MasteryId>(run[0] ?? TREE.lanes[0].id);
  const lanes = TREE.lanes;
  const withNodes = TREE.pairs.filter((p) => p.nodes.length > 0).length;
  const first = (p: PairInfo): string => p.nodes[0]?.name ?? '';
  return (
    <div class={'mt-cv' + (wide ? ' is-wide' : '')}>
      <div class="mt-cv-head">
        <span class="mt-kick">{TREE.pairs.length} combinations</span>
        <h2>Every two masteries fuse</h2>
        <p>A machine runs {lanesWords()} masteries. Which two it runs decides its combination lane: three nodes that neither mastery has alone.{withNodes < TREE.pairs.length ? ` ${withNodes} of the ${TREE.pairs.length} pairs are written so far.` : ''}</p>
        {note}
      </div>
      {/* at phone width the grid keeps 44 px cells and scrolls sideways inside this box, never the page */}
      <div class="mt-cv-gridbox">
      <div class="mt-cv-grid" role="grid" aria-label="Masteries against masteries" style={{ '--n': String(lanes.length) }}>
        <span class="mt-cv-corner" />
        {lanes.map((l) => (
          <button key={l.id} class={'mt-cv-axis is-col' + (!wide && lane === l.id ? ' is-cur' : '')} style={{ '--c': l.colour }} onClick={() => setLane(l.id)} aria-label={l.title}>
            <LaneGlyph id={l.id} size={wide ? 18 : 15} />{wide && <span>{l.title}</span>}
          </button>
        ))}
        {lanes.map((row) => (
          <Fragment key={row.id}>
            <button class={'mt-cv-axis is-row' + (!wide && lane === row.id ? ' is-cur' : '')} style={{ '--c': row.colour }} onClick={() => setLane(row.id)} aria-label={row.title}>
              <LaneGlyph id={row.id} size={wide ? 18 : 15} />{wide && <span>{row.title}</span>}
            </button>
            {lanes.map((col) => {
              if (col.id === row.id) return <span key={col.id} class="mt-cv-cell is-self" style={{ '--c': row.colour }} />;
              const p = pairOf(row.id, col.id)!;
              const upper = col.index > row.index;
              return (
                <button key={col.id} class={'mt-cv-cell' + (mine === p ? ' is-mine' : '') + (p.nodes.length ? '' : ' is-blank') + (upper ? '' : ' is-mirror') + (!wide && (lane === row.id || lane === col.id) ? ' is-cur' : '')}
                  style={{ '--c': row.colour, '--c2': col.colour }} onClick={() => onPair(p)} aria-label={`${row.title} and ${col.title}: ${p.name}`}>
                  {wide && upper
                    ? <><b>{p.name}</b><span>{first(p)}</span></>
                    : <Hex a={row.colour} b={col.colour} state={p.nodes.length ? (mine === p ? 'owned' : 'buy') : 'locked'} size={wide ? 26 : 24} />}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      </div>
      {!wide && (
        <>
          <div class="mt-cv-pick" role="tablist" aria-label="Combinations of one mastery">
            {lanes.map((l) => (
              <button key={l.id} class={'mt-cv-lane' + (lane === l.id ? ' is-on' : '')} style={{ '--c': l.colour }} role="tab" aria-selected={lane === l.id} onClick={() => setLane(l.id)}>
                <LaneGlyph id={l.id} size={16} /><span>{l.title}</span>
              </button>
            ))}
          </div>
          <ul class="mt-cv-list">
            {lanes.filter((o) => o.id !== lane).map((o) => {
              const p = pairOf(lane, o.id)!;
              return (
                <li key={o.id}>
                  <button class={'mt-cv-card' + (mine === p ? ' is-mine' : '')} style={{ '--c': TREE.lane[lane].colour, '--c2': o.colour }} onClick={() => onPair(p)}>
                    <Hex a={TREE.lane[lane].colour} b={o.colour} state={p.nodes.length ? 'owned' : 'locked'} size={38} />
                    <span class="mt-cv-cardtxt">
                      <span class="mt-cv-with">{TREE.lane[lane].title} + {o.title}{mine === p ? ' · this machine' : ''}</span>
                      <b>{p.name}</b>
                      <span>{p.line || (p.nodes[0] ? `${p.nodes[0].name}: ${p.nodes[0].line}` : 'Not written yet.')}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

// ---------- choosing masteries ----------
export interface MasteryPickerProps {
  build: MachineBuild;
  statuses: ReadonlyMap<string, NodeStatus>;
  /** Unspent points. */
  left: number;
  /** A mastery's card was tapped: its first core node (the host opens that node's window). */
  onPick: (node: NodeId) => void;
}

export function MasteryPicker({ build: b, statuses, left, onPick }: MasteryPickerProps): JSX.Element | null {
  const run = lanesOf(b);
  if (run.length >= maxLanes()) return null;
  const first = run.length === 0;
  const base = first ? null : TREE.lane[run[0]];
  const focus = focusPct(b, left);
  return (
    <div class={'mt-pk' + (first ? ' is-first' : ' is-second')} data-lane="picker">
      <div class="mt-pk-head">
        <span class="mt-kick">{first ? `Mastery 1 of ${maxLanes()}` : `Mastery 2 of ${maxLanes()} · optional`}</span>
        <h2>{first ? 'Choose what this machine is' : `Fuse ${base!.title} with a second mastery`}</h2>
        <p>
          {first
            ? `A machine runs ${lanesWords()} masteries. The first costs ${pts(installCost(0))} to install; the second decides which combination the two make.`
            : `Each choice makes another combination with ${base!.title}. It costs ${pts(installCost(1))}, and the lane can stay empty: a one-mastery machine is a specialist.`}
        </p>
        {focus > 0 && <p class="mt-focus is-warn"><b>Focus +{focus}%</b> ends the moment a second mastery is installed.</p>}
        {!first && focus === 0 && (RULES.focus?.pctPerPoint ?? 0) > 0 && (
          <p class="mt-focus">A one-mastery machine has <b>Focus</b>: +{RULES.focus!.pctPerPoint}% for every spare point. A second mastery ends it.</p>
        )}
      </div>
      <ul class="mt-pk-list">
        {TREE.lanes.filter((l) => !run.includes(l.id)).map((l) => {
          const id = spineId(l.id, 0);
          const st = statuses.get(id);
          const p = base ? pairOf(base.id, l.id) : null;
          return (
            <li key={l.id}>
              <button class={'mt-pk-card' + (st?.state === 'buy' ? ' is-buy' : '')} style={{ '--c': l.colour, '--c2': base?.colour ?? l.colour }} onClick={() => onPick(id)}>
                <span class="mt-pk-glyph"><LaneGlyph id={l.id} size={22} /></span>
                <span class="mt-pk-txt">
                  <b>{l.title}</b>
                  {p ? (
                    <>
                      <span class="mt-pk-pair">with {base!.title}: <i>{p.name}</i></span>
                      <span>{p.line || (p.nodes[0] ? `${p.nodes[0].name}: ${p.nodes[0].line}` : l.installs)}</span>
                    </>
                  ) : <span>{l.installs}</span>}
                </span>
                <span class="mt-pk-cost mt-num">{cost(b, id)}<small>{cost(b, id) === 1 ? 'pt' : 'pts'}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
