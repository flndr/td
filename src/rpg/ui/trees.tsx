// The tree tabs of the tower screen: Primary, Secondary (once chosen) and Synergy, around TreeView; a tap on a
// node opens NodeSheet (host.tsx). Points left sit in the tree's control strip, below the tree.
import type { JSX } from 'preact';
import type { NodeDef, Offer, TowerBuild, TreeId } from '../contract';
import { RULES } from '../data';
import { offer, treeNodes } from '../model';
import { Glyph, TreeView } from './bridge';
import { Points, StateBadge, TowerFrame, treeRole, wname } from './common';
import { IcLock, IcNext, IcStar } from './icons';
import { useUi } from './ctx';

export function Trees(): JSX.Element {
  const ui = useUi();
  const s = ui.sheet.value;
  const b = ui.build.value;
  const t = ui.tab.value;
  const sec = b.secondary;
  // the header names what is shown
  const sub = t === 'primary' ? `Primary: ${s.weapon.name} tree${s.spec ? ' · ' + s.spec.keystoneName : ''}`
    : t === 'secondary' && sec ? `Secondary: ${wname(sec)} tree`
    : sec ? `Synergy: ${s.pair?.name ?? `${s.weapon.name} + ${wname(sec)}`}` : 'Synergy: needs a secondary mastery';
  return (
    <TowerFrame sub={sub} bodyClass="rp-body-trees">
      {t === 'primary' && <TreeBox build={b} tree={`p:${b.weapon}`} />}
      {t === 'secondary' && sec && <TreeBox build={b} tree={`s:${sec}`} />}
      {t === 'synergy' && (sec ? <SynergyPanel b={b} /> : <NoSecondary b={b} />)}
    </TowerFrame>
  );
}

function TreeBox({ build: b, tree }: { build: TowerBuild; tree: TreeId }): JSX.Element {
  const ui = useUi();
  return (
    <div class={`rp-treebox is-${treeRole(tree)}`}>
      <TreeView build={b} tree={tree} selected={ui.inspect.value} onInspect={(id) => { ui.inspect.value = id; }}
        views={ui.cams} strip={<StripStart />} />
    </div>
  );
}

/** Points left, and the screens' message when there is one (here it covers nothing and moves nothing). */
function StripStart(): JSX.Element {
  const ui = useUi();
  const m = ui.msg.value;
  return (
    <>
      <Points free={ui.sheet.value.pointsFree} big />
      {m && <p class={`rp-stripnote${m.bad ? ' is-bad' : ''}`} role={m.bad ? 'alert' : 'status'} key={m.key}>{m.text}</p>}
    </>
  );
}

function NoSecondary({ b }: { b: TowerBuild }): JSX.Element {
  const ui = useUi();
  const lv = RULES.gateway.level;
  return (
    <div class="rp-empty rp-scroll">
      <span class="rp-empty-ic"><IcLock size={30} /></span>
      <h2>No secondary mastery yet</h2>
      <p>A secondary mastery lends another weapon's mechanic to the {wname(b.weapon)}'s own attack, opens its tree and the pairing's synergies.</p>
      <p class="rp-fine">Costs <IcStar size={12} /> {RULES.gateway.cost} points, from level {lv}. {b.level < lv ? `This tower is level ${b.level}.` : ''}</p>
      <button type="button" class="rp-btn rp-btn-purple rp-wide" onClick={() => ui.go('secondary')}>Preview the five pairings<IcNext /></button>
    </div>
  );
}

/** The pairing's hybrid nodes and its alternative keystones as cards to compare; a tap opens NodeSheet. */
export function SynergyPanel({ b }: { b: TowerBuild }): JSX.Element {
  const ui = useUi();
  const s = ui.sheet.value;
  const sec = b.secondary!;
  const tree: TreeId = `x:${b.weapon}+${sec}`;
  // kept in the screens' state: leaving the tab and coming back shows the same view
  const mode = ui.synMode.value;
  const setMode = (m: 'cards' | 'tree') => { ui.synMode.value = m; };
  if (!s.pair) {
    return (
      <div class="rp-empty rp-scroll">
        <h2>{wname(b.weapon)} + {wname(sec)}</h2>
        <p>This pairing is not designed yet: no hybrid nodes or keystones to show. The {wname(sec)} tree works already.</p>
      </div>
    );
  }
  const nodes = treeNodes(tree);
  const hybrids = nodes.filter((n) => n.kind !== 'hybridKeystone');
  const keys = nodes.filter((n) => n.kind === 'hybridKeystone');
  return (
    <div class="rp-synp">
      <div class="rp-seg" role="group" aria-label="Show as">
        <button type="button" class={mode === 'cards' ? 'is-on' : ''} aria-pressed={mode === 'cards'} onClick={() => setMode('cards')}>Compare</button>
        <button type="button" class={mode === 'tree' ? 'is-on' : ''} aria-pressed={mode === 'tree'} onClick={() => setMode('tree')}>Tree</button>
      </div>
      {mode === 'tree' ? <TreeBox build={b} tree={tree} /> : (
        <div class="rp-scroll">
          <div class="rp-pairhead">
            <span class="rp-chip is-primary"><Glyph id={b.weapon} size={20} /><span><b>{s.weapon.name}</b><em>{s.spec?.keystoneName ?? 'Primary'}</em></span></span>
            <span class="rp-plus">+</span>
            <span class="rp-chip is-secondary"><Glyph id={sec} size={20} /><span><b>{wname(sec)}</b><em>Secondary</em></span></span>
          </div>
          <h2 class="rp-pairname">{s.pair.name}</h2>
          <p class="rp-pairtext">{s.pair.text}</p>
          <h3 class="rp-h3">Keystones <span>choose one · from level {RULES.hybridKeystoneLevel}</span></h3>
          <div class="rp-cards">{keys.map((n) => <NodeCard key={n.id} b={b} n={n} />)}</div>
          {hybrids.length > 0 && <h3 class="rp-h3">Hybrid nodes <span>need points in both trees</span></h3>}
          <div class="rp-cards">{hybrids.map((n) => <NodeCard key={n.id} b={b} n={n} />)}</div>
        </div>
      )}
    </div>
  );
}

function NodeCard({ b, n }: { b: TowerBuild; n: NodeDef }): JSX.Element {
  const { inspect } = useUi();
  let o: Offer | null = null;
  try { o = offer(b, n.id); } catch { o = null; }
  const rank = b.ranks[n.id] ?? 0;
  const st = o?.state ?? 'locked';
  return (
    <button type="button" class={`rp-ncard is-${st}${n.kind === 'hybridKeystone' ? ' is-key' : ''}`} onClick={() => { inspect.value = n.id; }}>
      <span class="rp-ncard-h">
        <span class="rp-ncard-g"><Glyph id={n.glyph} size={24} /></span>
        <span class="rp-ncard-t"><b>{n.name}</b><span>{n.kind === 'hybridKeystone' ? 'Synergy keystone' : 'Hybrid'} · rank {rank}/{n.ranks.length}</span></span>
        <StateBadge state={st} />
      </span>
      <span class="rp-ncard-x">{o?.text ?? n.ranks[0]?.text}</span>
      {n.tradeoff && <span class="rp-ncard-trade"><b>Trade-off</b> {n.tradeoff}</span>}
      <span class="rp-ncard-f">
        <span class="rp-cost"><IcStar size={12} /> {o ? (o.cost || '—') : n.cost[0]}</span>
        {o && o.blockers.length > 0 && <span class="rp-ncard-miss"><IcLock size={12} /> {o.blockers.join(' · ')}</span>}
      </span>
    </button>
  );
}

