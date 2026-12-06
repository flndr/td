// Mastery preview: the screens around the tree. Phone first: a sticky head (machine, level, points, world age,
// lane rail, grade strip), the tree, the summary, a bottom dock, and a bottom sheet for the selected node.
// Wide screens: one bar on top, the tree as a wall chart, the node detail as a side panel.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { MasteryId, NodeId, PresetBuild } from './contract';
import { MASTERY_RULES, PRESET_BUILDS } from './data/rules';
import {
  BoltI, CheckI, ChevI, CloseI, CopyI, GoldI, LaneGlyph, LockI, MinusI, NextI, PathGlyph, PlayI, PlusI, PresetI, ResetI, ShareI, SkipI, UndoI,
} from './glyphs';
import {
  GRADES, TREE, ageName, coreCount, cost, encode, installCost, lanesRun, levelCap, levelGold, levelGoldSum, nodeLabel, numeral, reasonText,
} from './model';
import { Portrait } from './portrait';
import { buildText, copyText, linkFor, loadText } from './share';
import {
  MAX_LEVEL, build, buyNext, buyNode, buyRoute, canUndo, cap, followPreset, fresh, left, minLevel, overdrive, owned, plan, planNext, playPreset, playing, points,
  presetId, pts, quickBuy, refundBlock, refundNode, reset, say, selRoute, selected, setAge, setLevel, sheet, spentBy, statuses, stopPlay, story,
  toast, undo, wide,
} from './store';
import { AGE_GROUPS, MiniTree, TreeView, getLayout } from './tree';

const RULES = MASTERY_RULES;
/** Gold as the game writes it ("9,999", "12.4K", "1.24M" ... then "5.77e29"); kept here so the page does not pull in
 *  the game's whole configuration for one formatter. */
function fmt(value: number): string {
  const n = Math.floor(value);
  if (n !== n || !isFinite(n)) return n > 0 ? '∞' : '0';
  if (n < 1000) return String(n);
  if (n < 10000) return `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}`;
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let u = -1, v = n;
  while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
  if (v >= 1000) return n.toExponential(2).replace('+', '');
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[u];
}
const reducedMotion = (): boolean => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const ordinal = (n: number): string => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');

/** Lane whose band is under the sticky head right now (phone). */
const spy = signal<MasteryId | null>(null);

// ---------- scrolling helpers (phone) ----------
function stickyBottom(): number { return Math.max(0, document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0); }
function bottomEdge(): number {
  const s = document.querySelector('.sheet.is-node');
  if (s) return s.getBoundingClientRect().top;
  const d = document.querySelector('.dock');
  return d ? d.getBoundingClientRect().top : window.innerHeight;
}
/** Brings a node into the free band between the sticky head and whatever covers the bottom. */
function ensureVisible(id: NodeId, smooth = true): void {
  const el = document.querySelector(`[data-id="${id}"]`);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const top = stickyBottom() + 10, bottom = bottomEdge() - 10;
  let dy = 0;
  if (r.top < top) dy = r.top - top; else if (r.bottom > bottom) dy = Math.min(r.bottom - bottom, r.top - top);
  if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
}
function scrollToLane(id: MasteryId): void {
  const el = document.getElementById(`lane-${id}`);
  if (!el) return;
  const y = el.getBoundingClientRect().top - stickyBottom() - 4;
  window.scrollBy({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/** A button that repeats while held (the level stepper). */
function HoldButton({ onStep, disabled, label, children }: { onStep: () => void; disabled?: boolean; label: string; children: ComponentChildren }): JSX.Element {
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fn = useRef(onStep);
  fn.current = onStep;
  const stop = (): void => { clearTimeout(t.current); };
  const start = (e: PointerEvent): void => {
    if (disabled) return;
    e.preventDefault();
    fn.current();
    let wait = 130;
    const tick = (): void => { fn.current(); wait = Math.max(22, wait * 0.8); t.current = setTimeout(tick, wait); };
    t.current = setTimeout(tick, 320);
  };
  useEffect(() => stop, []);
  if (disabled) stop();
  return (
    <button class="sq" aria-label={label} disabled={disabled} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStep(); } }}>{children}</button>
  );
}

// ---------- the head ----------
function PortraitCard({ size }: { size: 'sm' | 'lg' }): JSX.Element {
  const b = build.value;
  const frame = RULES.worldAges[b.worldAge]?.frame ?? '';
  return (
    <div class={`pc pc-${size}`}>
      <Portrait build={b} fresh={fresh.value} detail={size === 'lg'} />
      <span class="pc-lv" aria-label={`Level ${b.level}`}>LV {b.level}</span>
      {size === 'lg' && <span class="pc-frame">{frame}</span>}
    </div>
  );
}

function LevelStepper(): JSX.Element {
  const b = build.value;
  const c = cap.value;
  const od = overdrive.value;
  const note = od > 0 ? `+${od} overdrive` : b.level === c ? 'max for this age' : `max ${c} this age`;
  return (
    <div class={'lv' + (od > 0 ? ' is-over' : b.level === c ? ' is-max' : '')} role="group" aria-label="Machine level">
      <HoldButton label="One level down" disabled={b.level <= minLevel()} onStep={() => setLevel(build.value.level - 1)}><MinusI size={18} /></HoldButton>
      <div class="lv-mid">
        <span class="lbl">Level</span>
        <b class="num">{b.level}</b>
        <span class="lv-note">{note}</span>
      </div>
      <HoldButton label="One level up" disabled={b.level >= MAX_LEVEL} onStep={() => setLevel(build.value.level + 1)}><PlusI size={18} /></HoldButton>
    </div>
  );
}

function PointsLeft(): JSX.Element {
  const l = left.value;
  return (
    <div class={'pl-box' + (l === 0 ? ' is-zero' : '')} aria-label={`${l} points left of ${points.value}`}>
      <b class="num" key={l}>{l}</b>
      <span class="lbl">{l === 1 ? 'point left' : 'points left'}</span>
      <span class="pl-of">of {points.value}</span>
    </div>
  );
}

function AgeSelect(): JSX.Element {
  const b = build.value;
  return (
    <div class="ages" role="radiogroup" aria-label="World age">
      {RULES.worldAges.map((a, i) => (
        <button key={a.id} class={'age' + (i === b.worldAge ? ' is-on' : '')} role="radio" aria-checked={i === b.worldAge}
          onClick={() => {
            const before = build.value;
            const gained = Math.min(before.level, levelCap(i)) - Math.min(before.level, levelCap(before.worldAge));
            setAge(i);
            if (gained > 0 && i > before.worldAge) say(`The ${a.name} raises the cap to ${levelCap(i)}: ${gained} overdrive ${gained === 1 ? 'level becomes a point' : 'levels become points'}`, true, 5200);
          }}>
          <span>{a.name}</span>
        </button>
      ))}
    </div>
  );
}

function OverdriveNote(): JSX.Element | null {
  const od = overdrive.value;
  if (od <= 0) return null;
  return (
    <p class="od-note">
      <BoltI size={13} /> {od} overdrive {od === 1 ? 'level' : 'levels'} above the cap of {cap.value}: power only, no point.
    </p>
  );
}

function ActionButtons({ labels }: { labels: boolean }): JSX.Element {
  const q = quickBuy.value;
  return (
    <>
      <button class="act" onClick={() => { sheet.value = 'presets'; }}><PresetI size={19} /><span>Presets</span></button>
      <button class={'act act-quick' + (q ? ' is-on' : '')} role="switch" aria-checked={q}
        onClick={() => { quickBuy.value = !q; say(!q ? 'Quick buy is on: a tap on a node you can afford buys it at once' : 'Quick buy is off: a tap opens the node first'); }}>
        <BoltI size={19} /><span>{labels ? 'Quick buy' : 'Quick'}<i class="sw" aria-hidden="true" /></span>
      </button>
      <button class="act" disabled={!canUndo.value} onClick={() => undo()}><UndoI size={19} /><span>Undo</span></button>
      <button class="act" onClick={() => { sheet.value = 'share'; }}><ShareI size={19} /><span>Share</span></button>
      <button class="act" onClick={() => reset()}><ResetI size={19} /><span>Reset</span></button>
    </>
  );
}

function Header(): JSX.Element {
  if (wide.value) {
    return (
      <header class="hd hd-wide">
        <PortraitCard size="sm" />
        <div class="hd-name">
          <span class="kick">Age of Defense · mastery preview</span>
          <b>{RULES.machine.name}</b>
          <span class="hd-line">{RULES.worldAges[build.value.worldAge]?.frame} · {RULES.machine.line}</span>
        </div>
        <LevelStepper />
        <PointsLeft />
        <div class="hd-age"><span class="lbl">World age</span><AgeSelect /></div>
        <div class="hd-acts"><ActionButtons labels /></div>
      </header>
    );
  }
  return (
    <header class="hd hd-phone">
      <PortraitCard size="sm" />
      <div class="hd-r1"><LevelStepper /><PointsLeft /></div>
      <div class="hd-r2"><AgeSelect /></div>
    </header>
  );
}

/** Phone: the slim rail that jumps between lanes and shows the points in each. */
function Rail(): JSX.Element {
  const sp = spentBy.value.lanes;
  const own = owned.value;
  const cur = spy.value;
  return (
    <nav class="rail" aria-label="Lanes">
      {TREE.lanes.map((l) => {
        const on = own.has(l.core[0].id);
        return (
          <button key={l.id} class={'rl' + (on ? ' is-on' : '') + (cur === l.id ? ' is-cur' : '')} style={{ '--c': l.colour }}
            aria-label={`${l.title}: ${pts(sp[l.id])}`} onClick={() => scrollToLane(l.id)}>
            <LaneGlyph id={l.id} size={17} />
            <span class="num">{sp[l.id]}</span>
          </button>
        );
      })}
    </nav>
  );
}

/** Phone: the six grade columns under their world ages, aligned with the tree below it. */
function GradeStrip(): JSX.Element {
  const L = getLayout('bands');
  const age = build.value.worldAge;
  return (
    <svg class="gs" viewBox={`0 0 ${L.w} 27`} role="img" aria-label="Grades one to six under their world ages">
      {AGE_GROUPS.map((grp) => {
        const a = L.grades[grp.from].a + 2, z = L.grades[grp.to].b - 2;
        const locked = grp.age > age;
        const name = (RULES.worldAges[grp.age]?.name ?? '').toUpperCase();
        const room = z - a - (locked ? 22 : 10);
        const est = name.length * 6.5;
        return (
          <g key={grp.from} class={'gs-g' + (locked ? ' is-locked' : '') + (grp.age === age ? ' is-now' : '')}>
            <rect x={a} y={1} width={z - a} height={25} rx={6} />
            {locked && <path class="gs-lock" transform={`translate(${(a + z) / 2 - Math.min(est, room) / 2 - 11} 2.6) scale(0.5)`} d="M4.5 9H15.5V17.5H4.5ZM7 9V6.4A3 3 0 0 1 13 6.4V9" />}
            <text class="gs-age" x={(a + z) / 2 + (locked ? 5 : 0)} y={10.5} textLength={est > room ? room : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
            {L.grades.slice(grp.from, grp.to + 1).map((g) => <text key={g.grade} class="gs-num" x={g.c} y={22.5}>{numeral(g.grade)}</text>)}
          </g>
        );
      })}
    </svg>
  );
}

function Dock(): JSX.Element {
  return <div class="dock" role="toolbar" aria-label="Machine actions"><ActionButtons labels={false} /></div>;
}

/** A synergy's mark outside the tree: the same two-coloured hexagon, with its rank. */
function Hex({ a, b, rank, state, size }: { a: string; b: string; rank?: number; state: 'owned' | 'buy' | 'locked'; size: number }): JSX.Element {
  return (
    <svg class={`hex is-${state}`} width={size} height={size} viewBox="-18 -18 36 36" aria-hidden="true" style={{ '--c': a, '--c2': b }}>
      <path class="hex-a" d="M-15 0L-7.5 -13L7.5 -13L15 0Z" />
      <path class="hex-b" d="M15 0L7.5 13L-7.5 13L-15 0Z" />
      {rank !== undefined && <text y="4.2" text-anchor="middle" font-size="11.5" font-weight="700">{numeral(rank - 1)}</text>}
    </svg>
  );
}

// ---------- node detail ----------
function NodeIcon({ id }: { id: NodeId }): JSX.Element {
  const n = TREE.nodes[id];
  const st = statuses.value.get(id);
  const lane = TREE.lane[n.lane];
  if (n.kind === 'synergy') return <Hex a={lane.colour} b={TREE.lane[n.laneB].colour} rank={n.rank} state={st?.state ?? 'locked'} size={48} />;
  return (
    <span class={`ni ni-${n.kind} is-${st?.state ?? 'locked'}`} style={{ '--c': lane.colour }} aria-hidden="true">
      {n.kind === 'core' ? <b>{numeral(n.grade)}</b> : <PathGlyph id={n.pathId} size={24} />}
    </span>
  );
}

function Detail({ id }: { id: NodeId }): JSX.Element {
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); }, [id]);
  const n = TREE.nodes[id];
  const b = build.value;
  const st = statuses.value.get(id)!;
  const lane = TREE.lane[n.lane];
  const price = cost(b, id);
  const route = selRoute.value;
  const have = left.value;
  const where = n.kind === 'core' ? `${lane.title} · Core ${numeral(n.grade)}`
    : n.kind === 'tier' ? `${lane.title} · ${lane.paths[n.path].name} ${numeral(n.tier - 1)}`
      : `Synergy ${numeral(n.rank - 1)} · ${lane.title} + ${TREE.lane[n.laneB].title}`;
  const install = n.kind === 'core' && n.install;
  const lanes = lanesRun(b);
  const block = st.state === 'owned' ? refundBlock(id) : '';
  const routeOk = !!route && route.nodes.length > 1 && route.age <= b.worldAge && route.cost <= have;
  const need = route ? route.cost - have : 0;
  const canRaise = st.state === 'locked' && !!route && route.age <= b.worldAge && need > 0 && b.level + need <= cap.value;
  const ruleText = n.rule;
  return (
    <div class={`dt is-${st.state}`} style={{ '--c': lane.colour }}>
      <div class="dt-head">
        <NodeIcon id={id} />
        <div class="dt-title">
          <h2>{n.name}</h2>
          <span class="dt-where">{where}</span>
        </div>
        <button class="sq dt-x" aria-label="Close" onClick={() => { selected.value = null; }}><CloseI size={18} /></button>
      </div>

      <div class="dt-chips">
        <span class={`chip chip-${st.state}`}>
          {st.state === 'owned' ? <><CheckI size={13} /> Installed</> : st.state === 'buy' ? <><PlusI size={13} /> Can buy now</> : <><LockI size={13} /> Locked</>}
        </span>
        <span class="chip chip-cost">{st.state === 'owned' ? `Refund: ${pts(price)}` : `Cost: ${pts(price)}`}</span>
        {install && st.state !== 'owned' && <span class="chip chip-note">{ordinal(lanes + 1)} lane</span>}
      </div>

      <p class="dt-line">{n.line}</p>
      {install && (
        <p class="dt-sub">
          {st.state === 'owned'
            ? `Installing is priced by how many lanes the machine runs, so a refund gives back the price of its ${ordinal(lanes)} lane.`
            : `Each lane a machine adds costs more to install (${RULES.cost.install.slice(0, 4).join(', ')}, ...). This would be its ${ordinal(lanes + 1)}: ${pts(price)}.`}
        </p>
      )}
      {n.kind === 'tier' && <p class="dt-sub"><b>{lane.paths[n.path].name}:</b> {lane.paths[n.path].identity}{n.last ? ' This is the end of the branch.' : ''}</p>}

      {st.state === 'locked' && (
        <ul class="dt-why">
          {st.check.reasons.map((r, i) => <li key={i}><LockI size={14} /> <span>{reasonText(r)}{r.kind === 'points' && b.level < cap.value ? '. Raise the level for more.' : ''}</span></li>)}
        </ul>
      )}
      {st.state !== 'owned' && route && route.nodes.length > 1 && (
        <div class="dt-route">
          <span class="lbl">The way there: {route.nodes.length} nodes, {pts(route.cost)} in all (you have {have})</span>
          <ol>
            {route.nodes.map((rid) => {
              const rn = TREE.nodes[rid];
              return (
                <li key={rid} class={rid === id ? 'is-goal' : ''} style={{ '--c': TREE.lane[rn.lane].colour }}>
                  <span>{nodeLabel(rid)}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {block && <p class="dt-block"><LockI size={14} /> <span>{block}</span></p>}

      {ruleText && (
        <div class="dt-rule">
          <button class="dt-more" aria-expanded={more} onClick={() => setMore(!more)}>Full rule <ChevI open={more} size={14} /></button>
          {more && (
            <div class="dt-ruletext">
              <p>{ruleText}</p>
              {n.kind === 'tier' && n.tradeoff && <p><b>Trade-off:</b> {n.tradeoff}</p>}
            </div>
          )}
        </div>
      )}

      <div class="dt-act">
        {st.state === 'owned' && (
          <button class="big big-refund" disabled={!!block} onClick={() => { if (refundNode(id) && !wide.value) selected.value = null; }}>
            Refund<small>{pts(price)} back</small>
          </button>
        )}
        {st.state === 'buy' && (
          <button class="big big-buy" onClick={() => { buyNode(id, true); }}>
            Buy<small>{pts(price)}</small>
          </button>
        )}
        {st.state === 'locked' && routeOk && (
          <button class="big big-buy" onClick={() => { buyRoute(id); }}>
            Buy the way there<small>{route!.nodes.length} nodes · {pts(route!.cost)}</small>
          </button>
        )}
        {st.state === 'locked' && !routeOk && (
          <button class="big" disabled>
            Locked<small>{reasonText(st.check.reasons[0])}</small>
          </button>
        )}
        {canRaise && (
          <button class="big big-alt" onClick={() => setLevel(build.value.level + need)}>
            Level +{need}<small>to level {b.level + need}</small>
          </button>
        )}
      </div>
    </div>
  );
}

/** The handle on top of a bottom sheet: drag it down (or tap it) to close the sheet. */
function Grab({ onClose }: { onClose: () => void }): JSX.Element {
  const y0 = useRef<number | null>(null);
  const move = (e: PointerEvent): void => {
    if (y0.current === null) return;
    const sheetEl = (e.currentTarget as HTMLElement).parentElement;
    const dy = Math.max(0, e.clientY - y0.current);
    if (sheetEl) sheetEl.style.transform = `translateY(${dy}px)`;
  };
  const end = (e: PointerEvent): void => {
    if (y0.current === null) return;
    const dy = e.clientY - y0.current;
    y0.current = null;
    const sheetEl = (e.currentTarget as HTMLElement).parentElement;
    if (sheetEl) sheetEl.style.transform = '';
    if (dy > 56 || Math.abs(dy) < 4) onClose();
  };
  return (
    <button class="grab" aria-label="Close" onPointerDown={(e) => { y0.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={() => { y0.current = null; }}><i /></button>
  );
}

function DetailPanel(): JSX.Element | null {
  const id = selected.value;
  const isWide = wide.value;
  useEffect(() => {
    if (!id || isWide) return;
    const t = setTimeout(() => ensureVisible(id), 250);
    return () => clearTimeout(t);
  }, [id, isWide]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (playing.value) stopPlay(true); else if (sheet.value) sheet.value = null; else selected.value = null;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!id || !TREE.nodes[id] || playing.value) return null;
  if (isWide) {
    const L = getLayout('columns');
    const leftSide = L.nodes[id].x > L.w * 0.6;
    return <aside class={'side' + (leftSide ? ' is-left' : '')} aria-label="Node detail"><Detail id={id} /></aside>;
  }
  return <aside class="sheet is-node" aria-label="Node detail"><Grab onClose={() => { selected.value = null; }} /><Detail id={id} /></aside>;
}

// ---------- presets ----------
function PresetCard({ p }: { p: PresetBuild }): JSX.Element {
  const set = new Set<string>(p.nodes);
  const lanes = TREE.lanes.filter((l) => set.has(l.core[0].id));
  const cur = presetId.value === p.id;
  return (
    <li class={'pre' + (cur ? ' is-cur' : '')}>
      <div class="pre-top">
        <div class="pre-name">
          <b>{p.name}</b>
          <span>Level {p.level} · {ageName(p.worldAge)}</span>
        </div>
        <MiniTree nodes={set} label={`Shape of ${p.name} in the tree`} />
      </div>
      <div class="pre-lanes">
        {lanes.map((l) => (
          <span key={l.id} class="lc" style={{ '--c': l.colour }}><LaneGlyph id={l.id} size={13} />{l.title} {numeral(GRADES.filter((g) => set.has(l.core[g].id)).length - 1)}</span>
        ))}
      </div>
      <p class="pre-story">{p.story}</p>
      <div class="pre-act">
        <button class="btn btn-main" onClick={() => playPreset(p, reducedMotion())}><PlayI size={15} /> Watch it build</button>
        <button class="btn" onClick={() => followPreset(p)}><NextI size={15} /> Build it myself</button>
      </div>
    </li>
  );
}

function Modal({ title, kick, children, cls }: { title: string; kick: string; children: ComponentChildren; cls: string }): JSX.Element {
  return (
    <div class="modal" role="dialog" aria-modal="true" aria-label={title} onClick={() => { sheet.value = null; }}>
      <div class={`sheet is-modal ${cls}`} onClick={(e) => e.stopPropagation()}>
        <Grab onClose={() => { sheet.value = null; }} />
        <div class="mo-head">
          <div><span class="kick">{kick}</span><h2>{title}</h2></div>
          <button class="sq" aria-label="Close" onClick={() => { sheet.value = null; }}><CloseI size={18} /></button>
        </div>
        <div class="mo-body">{children}</div>
      </div>
    </div>
  );
}

function PresetSheet(): JSX.Element | null {
  if (sheet.value !== 'presets') return null;
  return (
    <Modal title="Preset machines" kick={`${PRESET_BUILDS.length} example builds`} cls="mo-presets">
      {PRESET_BUILDS.length === 0
        ? <p class="mo-empty">The design has not delivered preset builds yet. Build a machine by hand: tap a lit socket.</p>
        : <ul class="pres">{PRESET_BUILDS.map((p) => <PresetCard key={p.id} p={p} />)}</ul>}
    </Modal>
  );
}

function ShareSheet(): JSX.Element | null {
  const area = useRef<HTMLTextAreaElement>(null);
  const [msg, setMsg] = useState('');
  const [paste, setPaste] = useState('');
  const open = sheet.value === 'share';
  useEffect(() => { if (open) { setMsg(''); setPaste(''); } }, [open]);
  if (!open) return null;
  const b = build.value;
  const code = encode(b);
  const link = linkFor(code);
  const text = buildText(b);
  const copy = async (what: string, label: string): Promise<void> => {
    const ok = await copyText(what, area.current);
    setMsg(ok ? `${label} copied.` : 'Copying is blocked here. Select the text below and copy it by hand.');
  };
  return (
    <Modal title="Share this machine" kick="Code, link and text" cls="mo-share">
      <pre class="sh-text">{text}</pre>
      <div class="sh-act">
        <button class="btn btn-main" onClick={() => void copy(text, 'Text')}><CopyI size={16} /> Copy text</button>
        <button class="btn" onClick={() => void copy(code, 'Code')}><CopyI size={16} /> Copy code</button>
        {link && <button class="btn" onClick={() => void copy(link, 'Link')}><CopyI size={16} /> Copy link</button>}
      </div>
      {!link && <p class="sh-note">This page runs inside a viewer and has no address of its own to share. The code loads the same machine.</p>}
      <p class="sh-msg" role="status">{msg}</p>
      <label class="lbl" for="sh-in">Load a machine: paste a code, a link or a copied text</label>
      <div class="sh-load">
        <input id="sh-in" type="text" value={paste} placeholder="AOM1..." autocomplete="off" autocapitalize="off" spellcheck={false}
          onInput={(e) => setPaste((e.currentTarget as HTMLInputElement).value)} />
        <button class="btn" disabled={!paste.trim()} onClick={() => {
          const r = loadText(paste);
          if (r.ok) { sheet.value = null; say(r.text, true, 5200); } else setMsg(r.text);
        }}>Load</button>
      </div>
      <textarea ref={area} class="sh-area" aria-hidden="true" tabIndex={-1} readOnly />
    </Modal>
  );
}

// ---------- floating pieces ----------
function PlayBar(): JSX.Element | null {
  const st = playing.value;
  const b = build.value;
  const last = b.nodes[b.nodes.length - 1];
  useEffect(() => {
    if (!st || !last || wide.value) return;
    ensureVisible(last);
  }, [st ? last : null]);
  if (!st) return null;
  const total = st.preset.nodes.length;
  return (
    <div class="float play" role="status">
      <div class="play-txt">
        <span class="kick">Building</span>
        <b>{st.preset.name}</b>
        <span class="play-bar"><i style={{ width: `${(st.done / Math.max(1, total)) * 100}%` }} /></span>
      </div>
      <button class="btn btn-main" onClick={() => stopPlay(true)}><SkipI size={15} /> Skip</button>
    </div>
  );
}

function StoryCard(): JSX.Element | null {
  const p = story.value;
  if (!p || playing.value) return null;
  const set = new Set<string>(p.nodes);
  return (
    <div class="float storyc" role="dialog" aria-label={`${p.name}: its story`}>
      <div class="story-top">
        <div><span class="kick">Preset · level {p.level} · {ageName(p.worldAge)}</span><h2>{p.name}</h2></div>
        <button class="sq" aria-label="Close" onClick={() => { story.value = null; }}><CloseI size={18} /></button>
      </div>
      <p>{p.story}</p>
      <div class="story-bot">
        <MiniTree nodes={set} />
        <button class="btn btn-main" onClick={() => { story.value = null; }}>Look around</button>
      </div>
    </div>
  );
}

/** "Follow a build": the next node of the followed preset, one tap away (model.nextNode). */
function FollowBar(): JSX.Element | null {
  const pn = planNext.value;
  const b = build.value;
  const last = b.nodes[b.nodes.length - 1];
  const prevLen = useRef(b.nodes.length);
  useEffect(() => {
    if (pn && last && b.nodes.length > prevLen.current && !wide.value) ensureVisible(last);
    prevLen.current = b.nodes.length;
  }, [b.nodes.length]);
  if (!pn || selected.value || story.value || sheet.value || toast.value) return null;
  const p = PRESET_BUILDS.find((q) => q.id === presetId.value);
  const id = pn.now ?? pn.later;
  const n = id ? TREE.nodes[id] : null;
  const why = id && !pn.now ? reasonText(statuses.value.get(id)!.check.reasons[0]) : '';
  return (
    <div class="float follow" style={n ? { '--c': TREE.lane[n.lane].colour } : undefined}>
      <div class="follow-txt">
        <span class="kick">Following {p?.name ?? 'a build'} · {pn.left} to go</span>
        <b>{id ? nodeLabel(id) : 'Nothing can be bought now'}</b>
        {why && <span class="follow-why">{why}</span>}
      </div>
      <button class="btn btn-main" disabled={!pn.now} onClick={() => buyNext()}><NextI size={15} /> Next{pn.now ? ` · ${cost(b, pn.now)}` : ''}</button>
      <button class="sq" aria-label="Stop following" onClick={() => { plan.value = null; presetId.value = null; }}><CloseI size={16} /></button>
    </div>
  );
}

function ToastView(): JSX.Element | null {
  const t = toast.value;
  if (!t || playing.value) return null;
  return (
    <div class="float toast" role="status" key={t.key}>
      <span>{t.text}</span>
      {t.undo && canUndo.value && <button class="btn" onClick={() => undo()}><UndoI size={15} /> Undo</button>}
    </div>
  );
}

// ---------- summary ----------
function Stat({ label, value, sub, icon }: { label: string; value: ComponentChildren; sub?: ComponentChildren; icon?: JSX.Element }): JSX.Element {
  return <div class="stat"><span class="lbl">{label}</span><b class="num">{icon}{value}</b>{sub && <span class="stat-sub">{sub}</span>}</div>;
}

function Summary(): JSX.Element {
  const b = build.value;
  const own = owned.value;
  const sp = spentBy.value;
  const have = points.value;
  const od = overdrive.value;
  const preset = PRESET_BUILDS.find((p) => p.id === presetId.value && p.nodes.length === b.nodes.length);
  const on = TREE.lanes.filter((l) => own.has(l.core[0].id));
  const off = TREE.lanes.filter((l) => !own.has(l.core[0].id));
  const syn = TREE.synergies.filter((s) => own.has(s.id));
  const paths = TREE.lanes.flatMap((l) => l.paths);
  const ends = paths.filter((p) => own.has(p.tiers[p.tiers.length - 1].id)).length;
  const tiers = TREE.list.filter((n) => n.kind === 'tier');
  const tiersOwned = tiers.filter((n) => own.has(n.id)).length;
  const total = TREE.totalCost;
  const capPts = RULES.pointCap;
  const gold = levelGoldSum(0, b.level);
  const goldOd = od ? levelGoldSum(b.level - od, b.level) : 0;
  const maxLane = Math.max(1, ...TREE.lanes.map((l) => sp.lanes[l.id]), sp.synergies);
  const pct = (n: number): string => `${Math.max(0, Math.min(100, (n / total) * 100))}%`;
  return (
    <section class="sum" aria-label="The machine as built">
      <div class="sum-head">
        <span class="kick">The machine as built</span>
        <h2>{preset ? preset.name : RULES.machine.name}</h2>
        <p class="sum-story">{preset ? preset.story : RULES.machine.line}</p>
      </div>

      <div class="sum-grid">
        <div class="sum-machine card">
          <PortraitCard size="lg" />
          <div class="stats">
            <Stat label="Level" value={b.level} sub={od ? `${have} with points + ${od} overdrive` : `cap ${cap.value} in the ${ageName(b.worldAge)}`} />
            <Stat label="Points" value={`${sp.total} / ${have}`} sub={`${left.value} left to spend`} />
            <Stat label="Gold spent on levels" value={fmt(gold)} icon={<GoldI size={13} />} sub={b.level > 0 ? `next level: ${fmt(levelGold(b.level + 1))}` : `first level: ${fmt(levelGold(1))}`} />
            <Stat label="Each level" value={`+${RULES.perLevel.damagePct}% damage`} sub="and one point, up to the cap" />
            {od > 0 && <Stat label="Overdrive" value={`${od} ${od === 1 ? 'level' : 'levels'}`} sub={`power only, no point · ${fmt(goldOd)} gold`} />}
          </div>
        </div>

        <div class="sum-limit card">
          <h3>The limit</h3>
          <p class="limit-line">This machine holds <b>{have}</b> of the tree's <b>{total}</b> points.</p>
          <div class="meter" role="img" aria-label={`${sp.total} points spent, ${have} points held, cap ${capPts}, tree ${total}`}>
            <i class="meter-have" style={{ width: pct(have) }} />
            <i class="meter-spent" style={{ width: pct(sp.total) }} />
            <i class="meter-cap" style={{ left: pct(capPts) }}><span>cap {capPts}</span></i>
          </div>
          <p class="limit-sub">
            No machine can ever hold more than {capPts}: that is {Math.round((capPts / total) * 100)}% of the tree. What this one leaves dark:
          </p>
          <ul class="gave">
            <li><b>{off.length}</b> of {TREE.lanes.length} masteries{off.length > 0 && <span class="gave-lanes">{off.map((l) => <span key={l.id} class="lc is-off"><LaneGlyph id={l.id} size={12} />{l.title}</span>)}</span>}</li>
            <li><b>{tiers.length - tiersOwned}</b> of {tiers.length} branch nodes, and <b>{paths.length - ends}</b> of {paths.length} branch ends</li>
            <li><b>{TREE.synergies.length - syn.length}</b> of {TREE.synergies.length} synergies</li>
          </ul>
          <MiniTree nodes={own} />
        </div>

        <div class="sum-lanes card">
          <h3>Points per lane</h3>
          <div class="bars" role="table" aria-label="Points spent per lane">
            {TREE.lanes.map((l) => {
              const v = sp.lanes[l.id];
              return (
                <div key={l.id} class={'bar' + (v ? '' : ' is-zero')} role="row" title={`${l.title}: ${pts(v)} of ${l.cost} plus its install`}>
                  <span class="bar-name" role="cell"><span class="bar-sw" style={{ '--c': l.colour }}><LaneGlyph id={l.id} size={13} /></span>{l.title}</span>
                  <span class="bar-track" role="cell"><i style={{ width: `${(v / maxLane) * 100}%`, '--c': l.colour }} /><b class="num">{v}</b></span>
                </div>
              );
            })}
            <div class={'bar bar-syn' + (sp.synergies ? '' : ' is-zero')} role="row" title={`Synergies: ${pts(sp.synergies)}`}>
              <span class="bar-name" role="cell"><span class="bar-sw bar-sw-syn"><Hex a="currentColor" b="currentColor" state={sp.synergies ? 'owned' : 'locked'} size={20} /></span>Synergies</span>
              <span class="bar-track" role="cell"><i style={{ width: `${(sp.synergies / maxLane) * 100}%` }} /><b class="num">{sp.synergies}</b></span>
            </div>
          </div>
        </div>

        <div class="sum-inst card">
          <h3>Installed masteries</h3>
          {on.length === 0 && <p class="mo-empty">Nothing installed. The first core socket of a lane installs its mastery.</p>}
          <ul class="inst">
            {on.map((l) => {
              const grade = coreCount(b, l.id);
              return (
                <li key={l.id} style={{ '--c': l.colour }}>
                  <div class="inst-head">
                    <span class="inst-g"><LaneGlyph id={l.id} size={18} /></span>
                    <div><b>{l.title}</b><span>Core {numeral(grade - 1)} · {l.core[grade - 1].name}</span></div>
                    <span class="inst-p num">{sp.lanes[l.id]}</span>
                  </div>
                  <p>{l.installs}</p>
                  <div class="inst-paths">
                    {l.paths.map((p) => {
                      const k = p.tiers.filter((t) => own.has(t.id)).length;
                      return (
                        <span key={p.id} class={'ip' + (k ? ' is-on' : '')}>
                          <span class="ip-name">{p.name}</span>
                          <span class="ip-pips" aria-label={`${k} of ${p.tiers.length}`}>{p.tiers.map((t, i) => <i key={t.id} class={i < k ? 'is-on' : ''} />)}</span>
                        </span>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div class="sum-syn card">
          <h3>Active synergies</h3>
          {syn.length === 0 && <p class="mo-empty">None. A synergy needs two neighbouring lanes, both with the core socket of its column.</p>}
          <ul class="syns">
            {syn.map((s) => (
              <li key={s.id}>
                <Hex a={TREE.lane[s.lane].colour} b={TREE.lane[s.laneB].colour} rank={s.rank} state="owned" size={34} />
                <div><b>{s.name}</b><span class="syn-pair">{TREE.lane[s.lane].title} + {TREE.lane[s.laneB].title}</span><p>{s.line}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function HowItWorks(): JSX.Element {
  const total = TREE.totalCost;
  const ins = RULES.cost.install;
  const growth = Math.round((RULES.levelGold.growth - 1) * 100);
  const ages = RULES.worldAges.map((a, i) => {
    const gs = GRADES.filter((g) => RULES.gradeAge[g] === i);
    const grades = gs.length === 0 ? 'no new grade' : gs.length === 1 ? `grade ${numeral(gs[0])}` : `grades ${numeral(gs[0])} to ${numeral(gs[gs.length - 1])}`;
    return `the ${a.name} opens ${grades} and levels up to ${levelCap(i)}`;
  });
  return (
    <details class="how card">
      <summary><span class="kick">How it works</span><b>Five rules of the tree</b><ChevI size={16} /></summary>
      <ol>
        <li>Every level costs gold (the first {fmt(levelGold(1))}, each one {growth}% more than the last) and gives the machine one mastery point and +{RULES.perLevel.damagePct}% damage.</li>
        <li>A machine never has more than {RULES.pointCap} points while the whole tree costs {total}, and levels past the cap are overdrive: power only, no point.</li>
        <li>Each lane is a mastery: its first core socket installs it (a machine's 1st lane costs {pts(installCost(0))}, its 2nd {ins[1]}, its 3rd {ins[2]}, and so on up), the other core sockets follow in order, and a branch node needs the node before it and the core socket of its column.</li>
        <li>A synergy sits between two neighbouring lanes and needs both lanes' core sockets of its column and the rank below it.</li>
        <li>The world age opens the columns and raises the level cap: {ages.join(', ')}.</li>
      </ol>
      <p class="how-note">Any node can be refunded while nothing the machine owns depends on it.</p>
    </details>
  );
}

/** How to read the sockets, in the tree's own drawing. */
function Legend(): JSX.Element {
  const c = TREE.lanes[2]?.colour ?? '#29e0ff';
  const c2 = TREE.lanes[3]?.colour ?? '#b38cff';
  return (
    <ul class="legend" aria-label="How to read the tree" style={{ '--c': c, '--c2': c2 }}>
      <li><svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true"><circle class="lg-own" r="8.5" /></svg>Installed</li>
      <li>
        <svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true">
          <circle class="lg-halo" r="10.6" /><circle class="lg-buy" r="7.6" /><circle class="lg-tag" cx="7" cy="-7" r="4.6" /><text class="lg-tagt" x="7" y="-4.6">2</text>
        </svg>Can buy, with its price
      </li>
      <li><svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true"><circle class="lg-lock" r="8.5" /></svg>Locked</li>
      <li><svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true"><circle class="lg-lock" r="6.6" /><circle class="lg-ring" r="10" /></svg>End of a branch</li>
      <li><Hex a={c} b={c2} state="buy" size={22} />Synergy of two lanes</li>
    </ul>
  );
}

// ---------- the page ----------
export function App(): JSX.Element {
  const isWide = wide.value;
  useEffect(() => {
    let raf = 0;
    const onScroll = (): void => {
      if (raf || wide.value) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = stickyBottom() + 36;
        let cur: MasteryId | null = null;
        for (const l of TREE.lanes) {
          const el = document.getElementById(`lane-${l.id}`);
          if (el && el.getBoundingClientRect().top <= y) cur = l.id;
        }
        const tr = document.querySelector('.tr');
        if (tr && tr.getBoundingClientRect().bottom < y) cur = null;
        if (spy.value !== cur) spy.value = cur;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);
  const open = !!selected.value && !playing.value;
  return (
    <div class={'mt ' + (isWide ? 'mt-wide' : 'mt-phone') + (playing.value ? ' is-playing' : '') + (open ? ' has-sel' : '')}>
      {!isWide && (
        <div class="intro">
          <span class="kick">Age of Defense · mastery preview</span>
          <h1>{RULES.machine.name}</h1>
          <p>{RULES.machine.line}</p>
        </div>
      )}
      <div class="top">
        <Header />
        <OverdriveNote />
        {!isWide && <Rail />}
        {!isWide && <GradeStrip />}
      </div>
      <main class="main">
        <Legend />
        <TreeView />
        <Summary />
        <HowItWorks />
        <p class="foot">A preview of the tower mastery tree. Numbers are starting values. Nothing here is saved to a game.</p>
      </main>
      {!isWide && <Dock />}
      <DetailPanel />
      <FollowBar />
      <PlayBar />
      <StoryCard />
      <ToastView />
      <PresetSheet />
      <ShareSheet />
    </div>
  );
}
