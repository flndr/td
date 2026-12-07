// Pieces every screen uses: the frame (head, body, foot), the points chip, state badges, names of trees.
import type { ComponentChildren, JSX } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import type { NodeState, PairId, TreeId, WeaponId } from '../contract';
import { PAIRS, WEAPONS } from '../data';
import { UiCtx, useUi, type Tab } from './ctx';
import { IcBack, IcCheck, IcCross, IcDot, IcLock, IcStar } from './icons';

export function Frame({ title, sub, onBack, backLabel = 'Back', closeIcon = false, right, nav, children, foot, bodyClass = '' }: {
  title: string; sub?: string; onBack?: () => void; backLabel?: string; closeIcon?: boolean; right?: ComponentChildren; nav?: ComponentChildren;
  children: ComponentChildren; foot?: ComponentChildren; bodyClass?: string;
}): JSX.Element {
  // the screens' message: a slim line under the head that moves the content down, never over a control
  // (while the node sheet is open the sheet shows it instead)
  const ui = useContext(UiCtx);
  // (while the node sheet is open the sheet shows it; on a tree tab the tree's control strip does, so the tree
  // box keeps its size and its layout)
  const treeTab = !!ui && (ui.tab.value === 'primary' || (ui.tab.value === 'secondary' && !!ui.build.value.secondary) || ui.tab.value === 'synergy');
  const m = ui && !ui.inspect.value && !treeTab ? ui.msg.value : null;
  return (
    <div class="rp-frame">
      <header class="rp-head">
        {onBack ? <button type="button" class="rp-icon" aria-label={backLabel} onClick={onBack}>{closeIcon ? <IcCross size={22} /> : <IcBack />}</button> : <span class="rp-head-gap" />}
        <div class="rp-head-t"><h1>{title}</h1>{sub && <span>{sub}</span>}</div>
        <div class="rp-head-r">{right}</div>
      </header>
      {nav}
      {m && <p class={`rp-note${m.bad ? ' is-bad' : ''}`} role={m.bad ? 'alert' : 'status'} key={m.key}>{m.bad && <IcLock size={14} />}<span>{m.text}</span></p>}
      <main class={`rp-body ${bodyClass}`}>{children}</main>
      {foot && <footer class="rp-foot">{foot}</footer>}
    </div>
  );
}

/** Unspent points, always in sight on the build screens. Negative when the level was lowered under what is spent. */
export function Points({ free, big = false }: { free: number; big?: boolean }): JSX.Element {
  return (
    <span class={`rp-pts${free < 0 ? ' is-over' : ''}${big ? ' is-big' : ''}`} aria-label={`${free} skill points left`}>
      <IcStar size={big ? 18 : 14} /><b class="rp-num">{free}</b>{big && <span>{Math.abs(free) === 1 ? 'point' : 'points'}</span>}
    </span>
  );
}

export const STATE_WORD: Record<NodeState, string> = {
  maxed: 'Maxed', owned: 'Owned', available: 'Available', unaffordable: 'Need points', locked: 'Locked', excluded: 'Excluded',
};
export function StateBadge({ state }: { state: NodeState }): JSX.Element {
  const ic = state === 'maxed' || state === 'owned' ? <IcCheck size={13} /> : state === 'locked' ? <IcLock size={13} /> : state === 'excluded' ? <IcCross size={13} /> : state === 'unaffordable' ? <IcStar size={12} /> : <IcDot size={12} />;
  return <span class={`rp-badge is-${state}`}>{ic}{STATE_WORD[state]}</span>;
}

export const wname = (w: WeaponId): string => WEAPONS[w].name;
/** A weapon's name for tight places (tabs): the data has no short name, so a long name keeps its first word
 *  ("Missile Launcher" -> "Missile"), the same rule as the game's tray (src/rpg/game/common.tsx wshort). */
export const wshortName = (w: WeaponId): string => { const n = WEAPONS[w].name; return n.length > 8 ? n.split(' ')[0] : n; };
export const pairName = (p: WeaponId, s: WeaponId): string | null => PAIRS[`${p}+${s}` as PairId]?.name ?? null;

export function treeTitle(tree: TreeId): string {
  const [kind, rest] = tree.split(':') as ['p' | 's' | 'x', string];
  if (kind === 'x') {
    const [p, s] = rest.split('+') as [WeaponId, WeaponId];
    return pairName(p, s) ?? `${wname(p)} + ${wname(s)}`;
  }
  return wname(rest as WeaponId);
}
export function treeRole(tree: TreeId): 'primary' | 'secondary' | 'synergy' {
  return tree.startsWith('p:') ? 'primary' : tree.startsWith('s:') ? 'secondary' : 'synergy';
}

/** A button that repeats while held (level steps). The first step is on press; a keyboard press steps once. */
export function HoldButton({ onStep, label, disabled, children }: { onStep: () => void; label: string; disabled?: boolean; children: ComponentChildren }): JSX.Element {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const step = useRef(onStep);
  step.current = onStep;
  const stop = (): void => { clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => stop, []);
  useEffect(() => { if (disabled) stop(); }, [disabled]);
  const start = (e: PointerEvent): void => {
    if (disabled) return;
    e.preventDefault();
    step.current();
    let wait = 380;
    const tick = (): void => { step.current(); wait = Math.max(45, wait * 0.8); timer.current = setTimeout(tick, wait); };
    timer.current = setTimeout(tick, wait);
  };
  return (
    <button type="button" class="rp-btn rp-sq" aria-label={label} disabled={disabled}
      onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) onStep(); }}>
      {children}
    </button>
  );
}

/** The tower screen's frame: ONE close control (top left, always there: back to the board, or to the roster in
 *  the prototype), the tower's name, what the tab shows, points; the four tabs under it. */
export function TowerFrame({ sub, children, foot, bodyClass }: { sub: string; children: ComponentChildren; foot?: ComponentChildren; bodyClass?: string }): JSX.Element {
  const ui = useUi();
  const s = ui.sheet.value;
  return (
    <Frame title={ui.host.name()} sub={sub} onBack={() => ui.close()} backLabel="Close" closeIcon right={<Points free={s.pointsFree} />}
      nav={<Tabs />} foot={foot} bodyClass={bodyClass}>
      {children}
    </Frame>
  );
}

function Tabs(): JSX.Element {
  const ui = useUi();
  const b = ui.build.value;
  const s = ui.sheet.value;
  const t = ui.tab.value;
  const sec = b.secondary;
  let synSub = 'locked';
  // the sub line must fit a tab at 360 px: a long synergy name becomes "active" (its name is on the tab itself)
  if (sec) synSub = s.synergy ? (s.synergy.name.length <= 10 ? s.synergy.name : 'active') : s.pair ? 'compare' : 'none yet';
  const tabs: { id: Tab; top: string; sub: string; cls: string }[] = [
    { id: 'tower', top: 'Tower', sub: `Lv ${b.level}`, cls: 'is-tower' },
    { id: 'primary', top: wshortName(s.weapon.id), sub: 'Primary', cls: 'is-primary' },
    { id: 'secondary', top: sec ? wshortName(sec) : 'Add', sub: 'Secondary', cls: 'is-secondary' },
    { id: 'synergy', top: 'Synergy', sub: synSub, cls: 'is-synergy' },
  ];
  return (
    <nav class="rp-tabs" role="tablist" aria-label="Tower screen">
      {tabs.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={t === x.id} class={`rp-tab ${x.cls}${t === x.id ? ' is-on' : ''}`} onClick={() => ui.go(x.id)}>
          <b>{x.top}</b><span>{x.sub}</span>
        </button>
      ))}
    </nav>
  );
}
