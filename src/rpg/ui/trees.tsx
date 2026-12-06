// Screen: the trees. Tabs Primary / Secondary / Synergy / Overview around the tree agent's TreeView; a tap on a
// node opens NodeSheet (app.tsx). Points left and Reset always in the foot.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { PATHS, type NodeDef, type Offer, type TowerBuild, type TreeId, type WeaponId } from '../contract';
import { RULES, WEAPONS } from '../data';
import { offer, pointsIn, treeNodes, treesOf } from '../model';
import { Glyph, TreeView } from './bridge';
import { Frame, Points, StateBadge, treeRole, treeTitle, wname } from './common';
import { IcLock, IcNext, IcPlus, IcReset, IcStar } from './icons';
import { useUi, type Tab } from './ctx';

export function Trees(): JSX.Element {
  const ui = useUi();
  const { tab, inspect } = ui;
  const s = ui.sheet.value;
  const b = ui.build.value;
  const t = tab.value;
  const sec = b.secondary;
  const tabs: { id: Tab; top: string; sub: string; cls: string }[] = [
    { id: 'primary', top: s.weapon.name, sub: 'Primary', cls: 'is-primary' },
    { id: 'secondary', top: sec ? wname(sec) : 'Add', sub: 'Secondary', cls: 'is-secondary' },
    { id: 'synergy', top: 'Synergy', sub: sec ? `${pointsIn(b, `x:${b.weapon}+${sec}`)} pts` : 'locked', cls: 'is-synergy' },
    { id: 'overview', top: 'Overview', sub: 'all trees', cls: 'is-over' },
  ];
  const needSecondary = !sec && (t === 'secondary' || t === 'synergy');
  return (
    <Frame title={`${s.weapon.name} mastery`} sub={`Level ${b.level} · ${s.pointsSpent} of ${s.pointsTotal} spent`} onBack={() => ui.back()} backLabel={ui.stack.value.length > 1 ? 'Back' : 'Close'}
      right={<Points free={s.pointsFree} />} bodyClass="rp-body-trees"
      foot={
        <div class="rp-foot-row">
          <Points free={s.pointsFree} big />
          {ui.host.reset && <button type="button" class="rp-btn" onClick={() => ui.reset()} disabled={s.pointsSpent === 0 && !sec}><IcReset /> Reset</button>}
          {(needSecondary || (!sec && t === 'primary')) && (
            <button type="button" class="rp-btn rp-btn-purple rp-grow" onClick={() => ui.go('mastery')}><IcPlus size={18} /> Secondary</button>
          )}
          {sec && t !== 'overview' && (
            <button type="button" class="rp-btn rp-grow" onClick={() => ui.go('tower')}>Tower<IcNext /></button>
          )}
        </div>
      }>
      <nav class="rp-tabs" role="tablist">
        {tabs.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={t === x.id} class={`rp-tab ${x.cls}${t === x.id ? ' is-on' : ''}`}
            onClick={() => { tab.value = x.id; inspect.value = null; }}>
            <b>{x.top}</b><span>{x.sub}</span>
          </button>
        ))}
      </nav>
      {t === 'primary' && <TreeBox build={b} tree={`p:${b.weapon}`} />}
      {t === 'secondary' && (sec ? <TreeBox build={b} tree={`s:${sec}`} /> : <NoSecondary b={b} />)}
      {t === 'synergy' && (sec ? <SynergyPanel b={b} /> : <NoSecondary b={b} />)}
      {t === 'overview' && <Overview b={b} />}
    </Frame>
  );
}

function TreeBox({ build: b, tree }: { build: TowerBuild; tree: TreeId }): JSX.Element {
  const { inspect } = useUi();
  return (
    <div class={`rp-treebox is-${treeRole(tree)}`}>
      <TreeView build={b} tree={tree} selected={inspect.value} onInspect={(id) => { inspect.value = id; }} />
    </div>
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
      <button type="button" class="rp-btn rp-btn-purple rp-wide" onClick={() => ui.go('mastery')}>Preview the five pairings<IcNext /></button>
    </div>
  );
}

/** The pairing's hybrid nodes and its alternative keystones as cards to compare; a tap opens NodeSheet. */
export function SynergyPanel({ b }: { b: TowerBuild }): JSX.Element {
  const s = useUi().sheet.value;
  const sec = b.secondary!;
  const tree: TreeId = `x:${b.weapon}+${sec}`;
  const [mode, setMode] = useState<'cards' | 'tree'>('cards');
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

function Overview({ b }: { b: TowerBuild }): JSX.Element {
  const { tab, inspect } = useUi();
  const trees = treesOf(b);
  return (
    <div class="rp-scroll rp-over">
      {trees.map((tree) => {
        const role = treeRole(tree);
        const nodes = treeNodes(tree);
        const owned = nodes.filter((n) => (b.ranks[n.id] ?? 0) > 0);
        const paths = pathsOf(tree);
        return (
          <section key={tree} class={`rp-ovt is-${role}`}>
            <button type="button" class="rp-ovt-h" onClick={() => { tab.value = role; }}>
              <span class="rp-lbl">{role}</span><b>{treeTitle(tree)}</b><span class="rp-num">{pointsIn(b, tree)} pts</span><IcNext />
            </button>
            {paths.length > 0 && (
              <div class="rp-ovp">
                {paths.map((p) => {
                  const n = pointsIn(b, tree, p.id);
                  const top = Math.max(1, ...paths.map((q) => pointsIn(b, tree, q.id)));
                  return <div key={p.id} class="rp-ovp-r"><span>{p.name}</span><i role="img" aria-label={`${n} points`}><em style={{ width: (n / top) * 100 + '%' }} /></i><b class="rp-num">{n}</b></div>;
                })}
              </div>
            )}
            <div class="rp-owned">
              {owned.length === 0 && <span class="rp-fine">Nothing bought yet.</span>}
              {owned.map((n) => (
                <button key={n.id} type="button" class={`rp-own${n.kind.includes('eystone') ? ' is-key' : ''}`} onClick={() => { inspect.value = n.id; }}>
                  <Glyph id={n.glyph} size={18} /><span>{n.name}</span><b class="rp-num">{b.ranks[n.id]}/{n.ranks.length}</b>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {!b.secondary && <p class="rp-fine">The secondary and synergy trees appear here once a secondary mastery is chosen.</p>}
    </div>
  );
}

function pathsOf(tree: TreeId): { id: string; name: string }[] {
  const w = tree.slice(2) as WeaponId;
  if (tree.startsWith('p:')) return PATHS[w].map((p) => ({ id: p.id, name: p.name }));
  if (tree.startsWith('s:')) return WEAPONS[w].secondary.paths;
  return [];
}
