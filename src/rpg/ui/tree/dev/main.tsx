// DEV ONLY (not shipped): runs TreeView and NodeSheet on the fixture (default) or the real data (?data=real).
// URL: ?data=fixture|real &weapon=gunner &level=30 &preset=demo|auto|none &tree=p:gunner &node=<id> &view=glyphs
import { USING_FIXTURE } from './install'; // must stay the first import: it replaces data before the model loads
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { WEAPON_IDS, type GlyphId, type NodeId, type TowerBuild, type TreeId, type WeaponId } from '../../../contract';
import { buy, newBuild, node, pickSecondary, pointsFree, secondaryOptions, setLevel, treeNodes, treesOf } from '../../../model';
import { GLYPH_IDS } from '../glyph';
import { Glyph, NodeSheet, TreeView } from '../index';
import { treeName } from '../layout';

const q = new URLSearchParams(location.search);

function buyAll(b: TowerBuild, ids: [string, number][]): TowerBuild {
  for (const [id, times] of ids) for (let i = 0; i < times; i++) b = buy(b, id) ?? b;
  return b;
}

/** Fixture: a Gatling with Arc, some ranks partly bought, three points left. */
function demo(): TowerBuild {
  let b = setLevel(newBuild('gunner'), 30);
  b = pickSecondary(b, 'arc') ?? b;
  return buyAll(b, [
    ['p:gunner/fire-rate', 3], ['p:gunner/heat-sink', 1], ['p:gunner/spin-up', 2], ['p:gunner/belt-feed', 1],
    ['p:gunner/overdrive', 1], ['p:gunner/cooling', 2], ['p:gunner/hot-barrels', 1], ['p:gunner/gatling', 1],
    ['p:gunner/optics', 1], ['s:arc/jumps', 2], ['s:arc/charge', 1],
  ]);
}

/** Real data: a level-N tower with the first possible secondary that buys nodes row by row until 3 points remain. */
function auto(w: WeaponId, level: number): TowerBuild {
  let b = setLevel(newBuild(w), level);
  const opt = secondaryOptions(b).find((o) => o.can && o.pair);
  if (opt) b = pickSecondary(b, opt.weapon) ?? b;
  for (let guard = 0; guard < 200 && pointsFree(b) > 3; guard++) {
    const ids = treesOf(b).flatMap((t) => treeNodes(t)).sort((x, y) => x.row - y.row || x.col - y.col).map((n) => n.id);
    const nb = ids.map((id) => buy(b, id)).find((x) => x);
    if (!nb) break;
    b = nb;
  }
  return b;
}

function initial(): TowerBuild {
  const w = (q.get('weapon') ?? 'gunner') as WeaponId;
  const level = Number(q.get('level') ?? (USING_FIXTURE ? 30 : 24));
  const preset = q.get('preset') ?? (USING_FIXTURE ? 'demo' : 'auto');
  if (preset === 'demo' && USING_FIXTURE) return setLevel(demo(), level);
  if (preset === 'auto') return auto(w, level);
  return setLevel(newBuild(w), level);
}

function Glyphs() {
  return (
    <div style={{ padding: '12px', color: '#dfeaff', font: '12px system-ui', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: '10px', height: '100%', overflow: 'auto', boxSizing: 'border-box', background: '#0a1426' }}>
      {([...WEAPON_IDS, ...GLYPH_IDS.filter((g) => !(WEAPON_IDS as readonly string[]).includes(g))] as GlyphId[]).map((g) => (
        <div key={g} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: '#3fd3ff' }}>
          <Glyph id={g} size={36} /><span style={{ color: '#9fb0c8' }}>{g}</span>
        </div>
      ))}
    </div>
  );
}

function App() {
  const [build, setBuild] = useState<TowerBuild>(initial);
  const trees = treesOf(build);
  const [tree, setTree] = useState<TreeId>((q.get('tree') as TreeId) ?? trees[0]);
  const [sel, setSel] = useState<NodeId | null>(q.get('node'));
  const bar = { display: 'flex', gap: '4px', padding: '4px', background: '#0b1426', borderBottom: '1px solid #22324f', overflowX: 'auto' as const, flex: 'none' };
  const btn = (on: boolean) => ({ minHeight: '44px', minWidth: '44px', padding: '0 10px', borderRadius: '8px', border: `1px solid ${on ? '#3fd3ff' : '#2a3a58'}`, background: on ? '#12304a' : '#0e1a2e', color: '#dfeaff', font: '13px system-ui', whiteSpace: 'nowrap' as const });
  const onBuy = (id: NodeId) => {
    const n = node(id);
    const next = n?.kind === 'gateway' ? pickSecondary(build, id.slice(2).split('/')[0] as WeaponId) : buy(build, id);
    if (next) setBuild(next);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={bar}>
        {trees.map((t) => <button key={t} style={btn(t === tree)} onClick={() => setTree(t)}>{treeName(t, true)}</button>)}
        <button style={btn(false)} onClick={() => setBuild(setLevel(build, build.level + 1))}>Lv {build.level} +</button>
        <a style={{ ...btn(false), display: 'grid', placeItems: 'center', textDecoration: 'none' }} href={USING_FIXTURE ? '?data=real' : '?data=fixture'}>{USING_FIXTURE ? 'fixture' : 'real'}</a>
      </div>
      <div style={{ flex: '1 1 auto', minHeight: 0, position: 'relative' }}>
        <TreeView build={build} tree={trees.includes(tree) ? tree : trees[0]} selected={sel} onInspect={setSel} />
      </div>
      {sel && <NodeSheet build={build} nodeId={sel} onBuy={onBuy} onClose={() => setSel(null)} />}
    </div>
  );
}

render(q.get('view') === 'glyphs' ? <Glyphs /> : <App />, document.getElementById('app')!);
