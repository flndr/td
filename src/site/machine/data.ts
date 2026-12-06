// The Machine page (src/site/machine): its pure logic. Everything shown is read from the mastery data and the
// tree model (src/mastery/data/*, src/mastery/model.ts); no figure of the design is written here. No DOM.
import { MACHINE_ART } from '../../mastery/art';
import { spineId, type ItemDef, type ItemRarity, type MasteryId, type PresetBuild } from '../../mastery/contract';
import { ITEMS, ITEM_RULES } from '../../mastery/data/items';
import { MASTERY_RULES, PRESET_BUILDS } from '../../mastery/data/rules';
import {
  TREE, installCost, itemSlots, lanesOf, levelCap, levelGold, levelGoldSum, maxLanes, pairOf, pointsAt, pointsSpent,
  type MachineBuild, type PairInfo,
} from '../../mastery/model';

const R = MASTERY_RULES;

/** Relative path from this page to the site root (menu and links). */
export const SITE_ROOT = '../';

/** Where the layered machine pictures are for a page at `root`: the game serves them at MACHINE_ART.base relative
 *  to its own page (play/), so a site page finds them under `${root}play/`. */
export function machineArtBase(root: string = SITE_ROOT): string {
  return root + 'play/' + MACHINE_ART.base.replace(/^\.\//, '').replace(/\/$/, '');
}
/** An image path of the game ("art/machine/board/industrial.webp", relative to play/) for a page at `root`. */
export function gameArt(path: string, root: string = SITE_ROOT): string {
  return root + 'play/' + path.replace(/^\.\//, '');
}

// ---------- frames ----------

export interface FrameInfo { ix: number; id: string; age: string; frame: string }
/** One frame per world age, named by the data (the picture's frame id where the art has one). */
export const FRAMES: readonly FrameInfo[] = R.worldAges.map((a, ix) => ({ ix, id: MACHINE_ART.frames[ix] ?? a.id, age: a.name, frame: a.frame }));

export function frameIndex(id: string | null | undefined): number {
  if (!id) return -1;
  return FRAMES.findIndex((f) => f.id === id || R.worldAges[f.ix]?.id === id);
}

// ---------- the mounted masteries of the showcase ----------

export const LANE_IDS: readonly MasteryId[] = TREE.lanes.map((l) => l.id);
const laneIx = (m: MasteryId): number => LANE_IDS.indexOf(m);

/** Mount or unmount one mastery: at most maxLanes at once; a further one replaces the one mounted first. */
export function toggleMount(mount: readonly MasteryId[], m: MasteryId): MasteryId[] {
  if (!LANE_IDS.includes(m)) return [...mount];
  if (mount.includes(m)) return mount.filter((x) => x !== m);
  const next = [...mount, m];
  while (next.length > maxLanes()) next.shift();
  return next;
}

/** The build the portrait draws for these masteries in this frame: each one installed. */
export function mountBuild(mount: readonly MasteryId[], frame: number): MachineBuild {
  return { level: 1, worldAge: frame, nodes: mount.map((m) => spineId(m, 0)) };
}

/** The pair of the mounted masteries (null with fewer than two). */
export function mountPair(mount: readonly MasteryId[]): PairInfo | null {
  return mount.length >= 2 ? pairOf(mount[0], mount[1]) : null;
}

/** Mounted masteries in the tree's lane order (how a pair is written: "Gun + Arc"). */
export function laneOrdered(mount: readonly MasteryId[]): MasteryId[] {
  return [...mount].sort((a, b) => laneIx(a) - laneIx(b));
}

// ---------- the example machines ----------

/** Three or four of the design's example builds, chosen by what they show (so the choice follows the data): the
 *  first one of the first world age, a pair at the last age, a one-mastery machine (Focus), one of a middle age. */
export function shownPresets(list: readonly PresetBuild[] = PRESET_BUILDS): PresetBuild[] {
  const last = R.worldAges.length - 1;
  const lanes = (p: PresetBuild): number => lanesOf({ level: p.level, worldAge: p.worldAge, nodes: p.nodes }).length;
  const picks = [
    list.find((p) => p.worldAge === 0),
    list.find((p) => p.worldAge === last && lanes(p) >= 2 && p.nodes.some((n) => n.startsWith('syn:') && n.endsWith(':3'))),
    list.find((p) => lanes(p) === 1),
    list.find((p) => p.worldAge > 0 && p.worldAge < last),
  ];
  const out: PresetBuild[] = [];
  for (const p of picks) if (p && !out.includes(p)) out.push(p);
  for (const p of list) { if (out.length >= 3) break; if (!out.includes(p)) out.push(p); }
  return out.slice(0, 4);
}

export const presetBuild = (p: PresetBuild): MachineBuild => ({ level: p.level, worldAge: p.worldAge, nodes: p.nodes });

// ---------- the URL hash ----------

export interface PageState { frame: number; mount: MasteryId[]; build: string }

export function defaultState(presets: readonly PresetBuild[] = shownPresets()): PageState {
  const first = presets[0];
  const mount = first ? laneOrdered(lanesOf(presetBuild(first)).slice(0, maxLanes())) : LANE_IDS.slice(0, 1);
  return { frame: 0, mount, build: first?.id ?? '' };
}

/** "#frame=modern&mount=shooter,storm&build=whiteout" -> the state, anything unknown falling back to `base`. */
export function parseHash(hash: string, base: PageState = defaultState(), presets: readonly PresetBuild[] = PRESET_BUILDS): PageState {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const out: PageState = { frame: base.frame, mount: [...base.mount], build: base.build };
  const f = frameIndex(q.get('frame'));
  if (f >= 0) out.frame = f;
  const m = q.get('mount');
  if (m !== null) {
    const ids = m.split(/[,+ ]/).filter((x): x is MasteryId => (LANE_IDS as readonly string[]).includes(x));
    out.mount = [...new Set(ids)].slice(0, maxLanes());
  }
  const b = q.get('build');
  if (b && presets.some((p) => p.id === b)) out.build = b;
  return out;
}

export function makeHash(s: PageState): string {
  const f = FRAMES[s.frame]?.id ?? FRAMES[0]?.id ?? '';
  return `#frame=${f}&mount=${s.mount.join(',')}&build=${encodeURIComponent(s.build)}`;
}

// ---------- how it grows ----------

/** The level price curve, level 1 to `to` (default: ten levels past the last cap). */
export function priceCurve(to: number = R.pointCap + 10): { level: number; gold: number }[] {
  return Array.from({ length: Math.max(1, to) }, (_, i) => ({ level: i + 1, gold: levelGold(i + 1) }));
}

export interface AgeCap { ix: number; age: string; frame: string; cap: number; gold: number; total: number }
/** Each world age's level cap: the price of that level and the gold of every level up to it. */
export function ageCaps(): AgeCap[] {
  return R.worldAges.map((a, ix) => {
    const cap = levelCap(ix);
    return { ix, age: a.name, frame: a.frame, cap, gold: levelGold(cap), total: levelGoldSum(0, cap) };
  });
}

export interface PointFacts {
  cap: number;
  tree: number;
  lanes: number;
  /** A finished mastery with its install: cheapest and dearest lane. */
  solo: [number, number];
  /** Two finished masteries with their installs and all their combination nodes: cheapest and dearest pair. */
  pair: [number, number];
  pairs: number;
  /** Combination nodes per pair (the most any pair has). */
  pairNodes: number;
  maxLanes: number;
}
export function pointFacts(): PointFacts {
  const solo = TREE.lanes.map((l) => l.cost + installCost(0));
  const pair = TREE.pairs.map((p) => TREE.lane[p.a].cost + TREE.lane[p.b].cost + installCost(0) + installCost(1) + p.nodes.reduce((s, n) => s + n.baseCost, 0));
  return {
    cap: R.pointCap, tree: TREE.totalCost, lanes: TREE.lanes.length,
    solo: [Math.min(...solo), Math.max(...solo)], pair: [Math.min(...pair), Math.max(...pair)],
    pairs: TREE.pairs.length, pairNodes: Math.max(0, ...TREE.pairs.map((p) => p.nodes.length)), maxLanes: maxLanes(),
  };
}

/** Focus of a build: spare points and the bonus they give (0 unless it runs exactly one mastery). */
export function focusOf(b: MachineBuild): { spare: number; pct: number } {
  const spare = Math.max(0, pointsAt(b.level, b.worldAge) - pointsSpent(b).total);
  const per = R.focus?.pctPerPoint ?? 0;
  return { spare, pct: lanesOf(b).length === 1 ? spare * per : 0 };
}

export interface OverdriveExample { age: string; next: string | null; cap: number; level: number; over: number; price: number }
/** Overdrive told on the first age: a machine five levels past its cap. */
export function overdriveExample(extra = 5): OverdriveExample {
  const cap = levelCap(0);
  return { age: R.worldAges[0]?.name ?? '', next: R.worldAges[1]?.name ?? null, cap, level: cap + extra, over: extra, price: levelGold(cap + 1) };
}

// ---------- items ----------

/** Item slots by level: the level each slot opens at. */
export function slotSteps(): { level: number; slots: number }[] {
  return ITEM_RULES.slotsAtLevel.map((level) => ({ level, slots: itemSlots(level) }));
}

/** The items by rarity, rarities in the order the catalogue first names them. */
export function itemsByRarity(list: readonly ItemDef[] = ITEMS): { rarity: ItemRarity; items: ItemDef[] }[] {
  const out: { rarity: ItemRarity; items: ItemDef[] }[] = [];
  for (const it of list) {
    let g = out.find((x) => x.rarity === it.rarity);
    if (!g) out.push(g = { rarity: it.rarity, items: [] });
    g.items.push(it);
  }
  return out;
}

export interface ItemGroup { key: string; kind: ItemDef['kind']; rarity: ItemRarity | null; items: ItemDef[] }
/** The items as the game files them: the fitted ones by rarity, then those used once from the stash. */
export function itemGroups(list: readonly ItemDef[] = ITEMS): ItemGroup[] {
  const fit: ItemGroup[] = itemsByRarity(list.filter((i) => i.kind === 'fit')).map((g) => ({ key: 'fit-' + g.rarity, kind: 'fit', rarity: g.rarity, items: g.items }));
  const use = list.filter((i) => i.kind !== 'fit');
  return use.length ? [...fit, { key: 'use', kind: 'use', rarity: null, items: use }] : fit;
}
export const groupOf = (it: ItemDef): string => (it.kind === 'fit' ? 'fit-' + it.rarity : 'use');

// ---------- formatting ----------

/** 1234 -> "1,234"; 2_920_000 -> "2.92M"; 178_000 -> "178k" (at most three significant digits above 10,000). */
export function gold(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return trim(n / 1e9) + 'B';
  if (a >= 1e6) return trim(n / 1e6) + 'M';
  if (a >= 1e4) return trim(n / 1e3) + 'k';
  return Math.round(n).toLocaleString('en-US');
}
function trim(x: number): string {
  const d = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2;
  return String(Number(x.toFixed(d)));
}

/** "36 to 42", or "40" when both ends are the same. */
export const range = ([a, b]: readonly [number, number]): string => (a === b ? String(a) : `${a} to ${b}`);
