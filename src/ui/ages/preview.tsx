// Dev-only gallery for the ages interface (ui-ages.html). Every component in every state with
// sample data, and a playable flow. Not part of the game build.
//   ui-ages.html            gallery of all screens, side by side
//   ui-ages.html#s=<id>     one screen at the size of the viewport (for screenshots)
//   ui-ages.html#s=flow     the playable flow
import { render } from 'preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import raw from '../../../concept/docs/abilities/abilities.json';
import './ages.css';
import './preview.css';
import { AgeBadge } from './common';
import { fillCardNumbers, type CardVars } from './cardNumbers';
import { addToSplit, AGE_IDS, ageName, firstAge, fmt, formName, nextTier, roleColour, slotIndex, splitTotal } from './helpers';
import { AgesHudRow, PerkBadge, PicksBadge, TechChip, WorldAge } from './HudPieces';
import { PickSheet } from './PickSheet';
import { Reference } from './Reference';
import { ResultCard, ResultToast } from './Result';
import { TowerPanel } from './TowerPanel';
import { BuildTray, TrayTile, type TileState, type TrayTileProps } from './Tray';
import { TechBanner, WorldAgeBanner } from './Banners';
import type {
  AbilityData, AdvanceView, AgeIndex, BuyMul, CardNumberSeg, FamilyDef, FamilyId, PathSlot, PickOffer, Split, TargetMode, TierDef, TowerView, TrackView,
} from './types';

const data = raw as unknown as AbilityData;
const fam = (id: FamilyId): FamilyDef => data.families.find((f) => f.id === id)!;

/* ---------------- sample art ---------------- */
const IMGS = import.meta.glob('./preview/img/*', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const img = (name: string): string | undefined => IMGS[`./preview/img/${name}`];
const portrait = (f: FamilyDef, age: number): string | undefined =>
  img(`${AGE_IDS[Math.max(age, firstAge(f))]}-${f.id}.png`) ?? img(`future-${f.id}.png`);
const board = (age: number) => img(`${AGE_IDS[age]}-board.jpg`);

/* ---------------- sample tower values ---------------- */
const BASE: Record<FamilyId, CardVars> = {
  shooter: { dmg: 21, rate: 4, range: 2.4, multi: 0, crit: 12, critMul: 2.5, n_in_range: 9 },
  bombard: { dmg: 60, rate: 0.9, range: 2.6, radius: 0.8 },
  snare: { dmg: 6, rate: 1.2, range: 1.8, slow: 40, n_near: 4 },
  treasury: { income: 30, wave_gold: 140 },
  marksman: { dmg: 140, rate: 0.6, range: 4.2, critMul: 3 },
  rally: { buffDmg: 22, buffRate: 0.2, range: 2.2, avg_hit: 80, n_linked: 2, families_in_range: 3, n_towers: 14 },
  plague: { dmg: 18, radius: 0.7, dur: 4 },
  storm: { dmg: 70, rate: 1.4, range: 2.3, chain: 4 },
};
function varsFor(f: FamilyDef, age: number): CardVars {
  const k = 2 ** Math.max(0, age - firstAge(f));
  const v = { ...BASE[f.id] };
  for (const key of ['dmg', 'income', 'wave_gold', 'avg_hit'] as const) if (v[key] !== undefined) v[key] = v[key] * (f.id === 'treasury' ? 1.6 ** Math.log2(k) : k);
  if (v.buffDmg !== undefined) v.buffDmg = Math.round(v.buffDmg * 1.5 ** Math.log2(k));
  return v;
}
const numbersFor = (f: FamilyDef, age: number, split: Split): [CardNumberSeg[], CardNumberSeg[], CardNumberSeg[]] =>
  f.paths.map((p, i) => fillCardNumbers(nextTier(p, split[i])?.card_numbers ?? null, varsFor(f, age))) as never;
function statsFor(f: FamilyDef, age: number): string {
  const v = varsFor(f, age);
  if (f.id === 'treasury') return `Pays ${fmt(v.income)} every 6 s · ${fmt(v.wave_gold)} per wave`;
  if (f.id === 'rally') return `Boost +${v.buffDmg}% damage · ${v.range} tiles · 5 towers`;
  if (f.id === 'snare') return `Slow ${v.slow}% · Dmg ${v.dmg} · ${v.range} tiles`;
  if (f.id === 'plague') return `Poison ${fmt(v.dmg)}/s · pools ${v.radius} tiles · ${v.dur} s`;
  return `Dmg ${fmt(v.dmg)} · ${v.rate}/s · ${v.range} tiles · DPS ${fmt(v.dmg * v.rate)}`;
}
const TRACKS: Record<FamilyId, [string, string][]> = {
  shooter: [['Damage', '+25% damage'], ['Speed', '+12% fire rate'], ['Crit', '+4% crit chance']],
  bombard: [['Damage', '+25% damage'], ['Blast', '+8% blast radius'], ['Range', '+6% range']],
  snare: [['Chill', '+3% slow'], ['Field', '+6% range'], ['Bite', '+30% damage']],
  treasury: [['Income', '+20% payout'], ['Tithe', '+5% kill gold'], ['Interest', '+1% per wave']],
  marksman: [['Damage', '+25% damage'], ['Pierce', '+1 enemy'], ['Range', '+6% range']],
  rally: [['Boost', '+4% boost'], ['Reach', '+6% range'], ['Tempo', '+3% fire rate']],
  plague: [['Poison', '+25% poison'], ['Pool', '+8% pool size'], ['Linger', '+0.5 s']],
  storm: [['Damage', '+25% damage'], ['Chain', '+1 jump'], ['Speed', '+10% fire rate']],
};
function tracksFor(f: FamilyDef, lv: [number, number, number], gold: number, mul: BuyMul): [TrackView, TrackView, TrackView] {
  return TRACKS[f.id].map(([name, tip], i) => {
    const cost = Math.round(90 * 1.18 ** lv[i]) * (mul === 10 ? 12 : mul === 0 ? 6 : 1);
    const cap = i === 0 ? undefined : 25;
    return { name, tip, level: lv[i], cap, cost, levels: mul === 10 ? 10 : mul === 0 ? 6 : 1, afford: gold >= cost, maxed: cap !== undefined && lv[i] >= cap };
  }) as never;
}
const MODES3: TargetMode[] = ['first', 'strong', 'last'];
const MODES4: TargetMode[] = ['first', 'strong', 'last', 'thickest'];
const modesFor = (f: FamilyDef): TargetMode[] =>
  f.id === 'bombard' || f.id === 'plague' || f.id === 'storm' ? MODES4 : f.id === 'snare' || f.id === 'rally' || f.id === 'treasury' ? [] : MODES3;
const NOTE: Partial<Record<FamilyId, string>> = { snare: 'Hits everything in range', rally: 'Boosts towers in range', treasury: 'Pays out on a timer' };

function towerView(o: {
  f: FamilyDef; age: AgeIndex; split: Split; bought: number; gold: number; pending?: number; mul?: BuyMul;
  plan?: PathSlot | null; mode?: TargetMode; lv?: [number, number, number]; boost?: string; canChangeLast?: boolean; lastSlot?: PathSlot | null;
  modeLocked?: string;
}): TowerView {
  const cost = Math.round(620 * 2 ** (o.age - firstAge(o.f)));
  const adv: AdvanceView = o.age >= 5 ? { state: 'future', bought: 5, per: 5, cost: 0 }
    : o.bought < 5 ? { state: 'progress', bought: o.bought, per: 5, cost }
      : o.gold >= cost ? { state: 'ready', bought: 5, per: 5, cost } : { state: 'poor', bought: 5, per: 5, cost, shortBy: cost - o.gold };
  if (o.plan && adv.state !== 'future') {
    const path = o.f.paths[slotIndex(o.plan)];
    const t = nextTier(path, o.split[slotIndex(o.plan)]);
    if (t) adv.plan = { slot: o.plan, tierId: t.id };
  }
  return {
    family: o.f, age: o.age, portrait: portrait(o.f, o.age), stats: statsFor(o.f, o.age), boost: o.boost,
    split: o.split, pending: o.pending ?? 0, advance: adv, tracks: tracksFor(o.f, o.lv ?? [4, 3, 2], o.gold, o.mul ?? 1),
    modes: o.modeLocked ? [] : modesFor(o.f), mode: o.mode ?? 'first', modeLocked: o.modeLocked, modeNote: NOTE[o.f.id],
    sell: Math.round(cost * 0.7), canChangeLast: o.canChangeLast, lastSlot: o.lastSlot,
  };
}
function offer(o: {
  f: FamilyDef; age: AgeIndex; split: Split; reason: PickOffer['reason']; gold: number; plan?: PathSlot | null; last?: PathSlot | null;
  current?: PathSlot | null; moreAfter?: number;
}): PickOffer {
  return {
    family: o.f, age: o.age, portrait: portrait(o.f, o.age), pickIndex: splitTotal(o.split), reason: o.reason, split: o.split,
    numbers: numbersFor(o.f, o.age, o.split), plan: o.plan, last: o.last, current: o.current,
    price: o.reason === 'advance' ? Math.round(620 * 2 ** (o.age - 1 - firstAge(o.f))) : undefined, gold: o.gold, moreAfter: o.moreAfter,
  };
}
const nop = () => {};

/* ---------------- stage ---------------- */
function Stage({ age = 2, children, dim, label, hud = true }: { age?: number; children: ComponentChildren; dim?: boolean; label?: string; hud?: boolean }) {
  return (
    <div class="pv-stage" aria-label={label}>
      <div class="pv-board" style={{ backgroundImage: `url(${board(age)})`, opacity: dim ? 0.35 : 0.8 }} />
      {hud && (
        <div class="pv-hud">
          <span class="pv-wave"><span class="ag-lbl">WAVE</span><b>{age * 30 + 15}</b></span>
          <span class="pv-gold">{fmt(1580)}</span>
        </div>
      )}
      {children}
    </div>
  );
}
const Bottom = ({ children }: { children: ComponentChildren }) => <div class="pv-bottom">{children}</div>;

/* ---------------- screens ---------------- */
const shooter = fam('shooter'); const plague = fam('plague'); const storm = fam('storm');
const bombard = fam('bombard'); const marksman = fam('marksman'); const rally = fam('rally'); const treasury = fam('treasury'); const snare = fam('snare');

function PanelScreen(props: { view: TowerView; age?: number; open?: PathSlot }) {
  const [mul, setMul] = useState<BuyMul>(1);
  const [mode, setMode] = useState(props.view.mode);
  return (
    <Stage age={props.age ?? 2}>
      <Bottom>
        <TowerPanel tower={{ ...props.view, mode }} buyMul={mul} onBuyMul={setMul} onUpgrade={nop} onAdvance={nop} onAdvanceChoose={nop}
          onOpenPick={nop} onMode={setMode} onSell={nop} onClose={nop} onTierInfo={nop} onChangeLast={nop} initialOpen={props.open} />
      </Bottom>
    </Stage>
  );
}

function SheetScreen({ o, pre, age }: { o: PickOffer; pre?: PathSlot; age?: number }) {
  return (
    <Stage age={age ?? o.age} dim>
      <PickSheet offer={o} preselect={pre} onTake={nop} onLater={nop} onClose={nop} onFamilyInfo={nop} onTierInfo={nop} />
    </Stage>
  );
}

function RefScreen(p: { family: FamilyId; tower?: { family: FamilyId; split: Split; age: AgeIndex } | null; tierId?: string; statuses?: boolean; tech?: AgeIndex }) {
  const [plans, setPlans] = useState<Partial<Record<FamilyId, PathSlot[]>>>({ shooter: ['A', 'A', 'B'], plague: ['C', 'A'] });
  const f = fam(p.family);
  return (
    <Stage hud={false}>
      <Reference data={data} family={p.family} tech={p.tech ?? 2} tower={p.tower} plans={plans}
        onPlanChange={(id, plan) => setPlans({ ...plans, [id]: plan })} tierId={p.tierId} statuses={p.statuses}
        numbersFor={(t: TierDef) => fillCardNumbers(t.card_numbers, varsFor(f, p.tower?.age ?? 2))} onClose={nop} />
    </Stage>
  );
}

function trayTiles(tech: number, armed: FamilyId | null, gold: number, fresh: FamilyId[] = []): TrayTileProps[] {
  const order: FamilyId[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
  const price: Record<FamilyId, number> = { shooter: 50, bombard: 120, snare: 90, treasury: 150, marksman: 220, rally: 260, plague: 340, storm: 480 };
  return order.map((id) => {
    const f = fam(id);
    const st: TileState = firstAge(f) > tech ? 'locked' : armed === id ? 'armed' : fresh.includes(id) ? 'new' : gold < price[id] ? 'poor' : 'available';
    return { family: f, state: st, price: price[id], icon: portrait(f, firstAge(f)), onClick: nop };
  });
}

const SCREENS: { id: string; title: string; render: () => preact.JSX.Element }[] = [
  { id: 'panel-progress', title: 'Panel: Shooter, Bronze, 3 of 5 upgrades', render: () => <PanelScreen age={1} view={towerView({ f: shooter, age: 1, split: [1, 0, 0], bought: 3, gold: 1580, lastSlot: 'A' })} /> },
  { id: 'panel-ready', title: 'Panel: 5 of 5, Advance with plan chip', render: () => <PanelScreen age={1} view={towerView({ f: shooter, age: 1, split: [1, 0, 0], bought: 5, gold: 1580, plan: 'A', lv: [3, 1, 1] })} /> },
  { id: 'panel-poor', title: 'Panel: 5 of 5, too expensive', render: () => <PanelScreen view={towerView({ f: bombard, age: 2, split: [1, 1, 0], bought: 5, gold: 930, mode: 'thickest' })} /> },
  { id: 'panel-pending', title: 'Panel: Plague, pick waiting, row open', render: () => <PanelScreen open="C" view={towerView({ f: plague, age: 3, split: [1, 0, 0], bought: 2, gold: 1580, pending: 1, mode: 'thickest', boost: 'Boosted by Bell Tower +34% (Mentor x2) · Cool Heads x1.2' })} /> },
  { id: 'panel-future', title: 'Panel: Storm, Future form', render: () => <PanelScreen age={5} view={towerView({ f: storm, age: 5, split: [1, 0, 1], bought: 5, gold: 4200, pending: 1, mode: 'thickest', lv: [31, 12, 25] })} /> },
  { id: 'panel-locked-mode', title: 'Panel: Marksman with Heartseeker, Treasury', render: () => <PanelScreen view={towerView({ f: marksman, age: 2, split: [1, 1, 0], bought: 1, gold: 1580, modeLocked: 'Big first', canChangeLast: true, lastSlot: 'B' })} /> },
  { id: 'panel-rally', title: 'Panel: Rally (no targeting)', render: () => <PanelScreen view={towerView({ f: rally, age: 3, split: [2, 0, 0], bought: 4, gold: 1580 })} /> },
  { id: 'pick-advance', title: 'Pick sheet: advance, nothing selected', render: () => <SheetScreen o={offer({ f: shooter, age: 2, split: [1, 0, 0], reason: 'advance', gold: 1580, last: 'A', moreAfter: 1 })} /> },
  { id: 'pick-selected', title: 'Pick sheet: card selected, remember row', render: () => <SheetScreen pre="B" o={offer({ f: bombard, age: 2, split: [1, 0, 0], reason: 'advance', gold: 1580, plan: 'A' })} /> },
  { id: 'pick-poor', title: 'Pick sheet: not enough gold', render: () => <SheetScreen o={offer({ f: snare, age: 3, split: [1, 1, 0], reason: 'advance', gold: 900 })} /> },
  { id: 'pick-build', title: 'Pick sheet: Storm, pick at build', render: () => <SheetScreen pre="B" o={offer({ f: storm, age: 3, split: [0, 0, 0], reason: 'build', gold: 300 })} /> },
  { id: 'pick-plague', title: 'Pick sheet: Plague, waiting pick, showpieces', render: () => <SheetScreen pre="A" o={offer({ f: plague, age: 5, split: [3, 0, 0], reason: 'banked', gold: 300, plan: 'A' })} /> },
  { id: 'pick-change', title: 'Pick sheet: changing the last pick', render: () => <SheetScreen o={offer({ f: marksman, age: 2, split: [1, 0, 0], reason: 'change', gold: 300, current: 'B' })} /> },
  { id: 'pick-long', title: 'Pick sheet: longest texts (Snare, Treasury)', render: () => <SheetScreen pre="C" o={offer({ f: treasury, age: 4, split: [1, 1, 1], reason: 'advance', gold: 9000, last: 'C' })} /> },
  {
    id: 'result', title: 'Result: card with unlock and epic perk, toast', render: () => (
      <Stage age={2}>
        <div class="pv-top"><ResultCard family={shooter} age={2} portrait={portrait(shooter, 2)} advanced tierId="shooter.volley.2" canChange
          unlock={{ tech: 2, families: [plague], epicPerk: true }} onChange={nop} onOpenPerk={nop} onClose={nop} /></div>
        <Bottom><div class="pv-toastpad"><ResultToast family={shooter} age={2} tierId="shooter.volley.2" canChange onChange={nop} onDismiss={nop} /></div></Bottom>
      </Stage>
    ),
  },
  {
    id: 'result-more', title: 'Result: build pick, banked toast, Bronze unlock', render: () => (
      <Stage age={1}>
        <div class="pv-top"><ResultCard family={storm} age={3} portrait={portrait(storm, 3)} advanced={false} tierId="storm.thunder.1" canChange={false} onChange={nop} onClose={nop} /></div>
        <div class="pv-top2"><ResultCard family={treasury} age={1} portrait={portrait(treasury, 1)} advanced tierId={null} canChange={false}
          unlock={{ tech: 1, families: [marksman, rally], epicPerk: true }} onChange={nop} onChoose={nop} onOpenPerk={nop} onClose={nop} /></div>
        <Bottom><div class="pv-toastpad"><ResultToast family={plague} age={3} tierId={null} canChange={false} onChange={nop} onChoose={nop} /></div></Bottom>
      </Stage>
    ),
  },
  { id: 'ref-shooter', title: 'Reference: Shooter, from a tower', render: () => <RefScreen family="shooter" tower={{ family: 'shooter', split: [2, 1, 0], age: 3 }} /> },
  { id: 'ref-storm', title: 'Reference: Storm (locked tab)', render: () => <RefScreen family="storm" tech={1} /> },
  { id: 'ref-detail', title: 'Reference: tier detail', render: () => <RefScreen family="plague" tower={{ family: 'plague', split: [1, 0, 1], age: 3 }} tierId="plague.corrosion.1" /> },
  { id: 'ref-detail2', title: 'Reference: detail with works-with chips', render: () => <RefScreen family="marksman" tierId="marksman.painter.4" /> },
  { id: 'ref-statuses', title: 'Reference: statuses', render: () => <RefScreen family="shooter" statuses /> },
  {
    id: 'hud', title: 'HUD pieces and age badges', render: () => (
      <Stage age={2} hud={false}>
        <div class="pv-col">
          <AgesHudRow wave={75} per={30} age={2} tech={3} perks={2} epicPerk picks={3} onPerks={nop} onPicks={nop} />
          <AgesHudRow wave={90} per={30} age={2} bossName="Siege Tower" tech={2} perks={1} picks={0} onPerks={nop} onPicks={nop} />
          <AgesHudRow wave={31} per={30} age={1} tech={1} perks={0} picks={1} onPerks={nop} onPicks={nop} />
          <AgesHudRow wave={163} per={30} age={5} tech={5} perks={0} picks={0} onPerks={nop} onPicks={nop} />
          <div class="pv-row"><WorldAge wave={12} per={30} age={0} /><TechChip tech={0} /></div>
          <div class="pv-row"><PerkBadge count={1} onClick={nop} /><PerkBadge count={3} epic onClick={nop} /><PicksBadge count={1} onClick={nop} /><PicksBadge count={12} onClick={nop} /></div>
          <div class="pv-card">
            <span class="ag-lbl">AGE BADGE · XS / SM / MD / LG</span>
            {[0, 1, 2, 3, 4, 5].map((a) => (
              <div class="pv-row" key={a}>
                <AgeBadge age={a} size="xs" />
                <AgeBadge age={a} size="sm" colour={roleColour(data.families[a].id)} />
                <AgeBadge age={a} size="sm" label colour={roleColour(data.families[a].id)} />
                <AgeBadge age={a} size="md" colour={roleColour(data.families[(a + 3) % 8].id)} />
              </div>
            ))}
            <AgeBadge age={3} size="lg" />
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: 'tray', title: 'Build tray: all tile states', render: () => (
      <Stage age={1} hud={false}>
        <div class="pv-col">
          <div class="pv-dock"><BuildTray tiles={trayTiles(0, null, 100)} focus={{ family: marksman, locked: true }} /></div>
          <div class="pv-dock"><BuildTray tiles={trayTiles(1, 'shooter', 240, ['marksman', 'rally'])} focus={{ family: shooter, locked: false }} onCancel={nop} /></div>
          <div class="pv-dock"><BuildTray tiles={trayTiles(3, null, 5000)} /></div>
          <div class="pv-row">
            {(['available', 'armed', 'poor', 'locked', 'new'] as TileState[]).map((s) => (
              <div key={s} class="pv-tile"><TrayTile family={s === 'locked' ? storm : marksman} state={s} price={220} icon={portrait(marksman, 1)} /><span class="ag-lbl">{s}</span></div>
            ))}
          </div>
        </div>
      </Stage>
    ),
  },
  {
    id: 'banners', title: 'World age banner, tech level banner', render: () => (
      <Stage age={1} dim hud={false}>
        <div class="pv-col">
          <WorldAgeBanner age={1} defeated="Mammoth" onClose={nop} changes={[
            'The board is rebuilt: a packed-earth road with stone kerbs, fields and palisades.',
            'Your towers stay exactly as they are.',
            'The swarm is tougher: a toughness step on top of the normal wave growth.',
            'Next: the Medieval Age from wave 61. Its boss, the War Elephant, comes on wave 60.',
          ]} />
          <TechBanner tech={1} family={shooter} portrait={portrait(shooter, 1)} unlocked={[marksman, rally]} epicPerk onOpenPerk={nop} onClose={nop} />
        </div>
      </Stage>
    ),
  },
  {
    id: 'banners2', title: 'Tech banner without new families', render: () => (
      <Stage age={3} dim hud={false}>
        <div class="pv-col">
          <TechBanner tech={4} family={bombard} portrait={portrait(bombard, 4)} unlocked={[]} epicPerk={false} onOpenPerk={nop} onClose={nop} />
          <WorldAgeBanner age={5} defeated="Tank" onClose={nop} changes={['The board becomes the Future city: a maglev guideway of dark glass.', 'Your towers stay exactly as they are.', 'From here the run is endless.']} />
        </div>
      </Stage>
    ),
  },
];

/* ---------------- playable flow ---------------- */
interface FlowTower { f: FamilyDef; age: AgeIndex; split: Split; bought: number; lv: [number, number, number]; pending: number; lastSlot: PathSlot | null; mode: TargetMode }

function Flow() {
  const [gold, setGold] = useState(2400);
  const [tech, setTech] = useState<AgeIndex>(1);
  const [perks, setPerks] = useState(0);
  const [mul, setMul] = useState<BuyMul>(1);
  const [plans, setPlans] = useState<Partial<Record<FamilyId, PathSlot[]>>>({});
  const [last, setLast] = useState<Partial<Record<string, PathSlot>>>({ 'shooter.0': 'A' });
  const [t, setT] = useState<FlowTower>({ f: shooter, age: 1, split: [1, 0, 0], bought: 4, lv: [3, 1, 0], pending: 0, lastSlot: 'A', mode: 'first' });
  const [sheet, setSheet] = useState<null | { reason: PickOffer['reason']; pre?: PathSlot | null }>(null);
  const [result, setResult] = useState<null | { tierId: string | null; unlock: boolean }>(null);
  const [ref, setRef] = useState<null | { tierId?: string }>(null);
  const [canChange, setCanChange] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [perkOpen, setPerkOpen] = useState(false);

  useEffect(() => {
    if (!result || result.unlock) return;
    const id = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(id);
  }, [result]);
  const view = towerView({ f: t.f, age: t.age, split: t.split, bought: t.bought, gold, pending: t.pending, mul, lv: t.lv, mode: t.mode,
    plan: plans[t.f.id]?.[splitTotal(t.split)] ?? null, canChangeLast: canChange, lastSlot: t.lastSlot });
  const pickIdx = splitTotal(t.split);
  const planNow = plans[t.f.id]?.[pickIdx] ?? null;

  const upgrade = (i: 0 | 1 | 2) => {
    const tr = view.tracks[i];
    if (!tr.afford || t.bought >= 5) return;
    const n = Math.min(5 - t.bought, mul === 1 ? 1 : mul === 10 ? 10 : 99);
    const lv = [...t.lv] as [number, number, number]; lv[i] += n;
    setGold(gold - tr.cost); setT({ ...t, lv, bought: t.bought + n });
  };
  const advanceBy = (slot: PathSlot | null, reason: PickOffer['reason']) => {
    // slot null = Later (bank the pick)
    let nt = { ...t };
    let raised = false;
    if (reason === 'advance') {
      setGold(gold - view.advance.cost);
      nt = { ...nt, age: (t.age + 1) as AgeIndex, bought: 0 };
      if (nt.age > tech) { setTech(nt.age); setPerks(perks + 1); raised = true; }
    }
    if (reason === 'change' && t.lastSlot) {
      const s = [...nt.split] as [number, number, number]; s[slotIndex(t.lastSlot)]--; nt.split = s;
    }
    if (reason === 'banked' && slot) nt.pending = Math.max(0, nt.pending - 1);
    if (slot) { nt.split = addToSplit(nt.split, slot); nt.lastSlot = slot; }
    else if (reason === 'advance') nt.pending += 1;
    setT(nt);
    setSheet(null);
    setCanChange(!!slot);
    const tid = slot ? nt.f.paths[slotIndex(slot)].tiers[nt.split[slotIndex(slot)] - 1].id : null;
    setResult({ tierId: tid, unlock: raised });
  };
  const take = (slot: PathSlot, remember: boolean) => {
    const idx = sheet?.reason === 'change' ? pickIdx - 1 : pickIdx;
    if (remember) {
      const plan = [...(plans[t.f.id] ?? [])];
      plan[idx] = slot;
      setPlans({ ...plans, [t.f.id]: plan.slice(0, idx + 1) });
    }
    setLast({ ...last, [`${t.f.id}.${idx}`]: slot });
    advanceBy(slot, sheet!.reason);
  };
  const onAdvance = () => {
    if (planNow) advanceBy(planNow, 'advance');
    else setSheet({ reason: 'advance' });
  };
  const sheetAge = (sheet?.reason === 'advance' ? t.age + 1 : t.age) as AgeIndex;
  const sheetSplit: Split = sheet?.reason === 'change' && t.lastSlot
    ? (t.split.map((n, i) => (i === slotIndex(t.lastSlot!) ? n - 1 : n)) as unknown as Split) : t.split;
  const sheetIdx = splitTotal(sheetSplit);

  return (
    <Stage age={Math.min(5, tech)} hud={false}>
      <div class="pv-flowhud">
        <AgesHudRow wave={58} per={30} age={1} tech={tech} perks={perks} epicPerk={perks > 0} picks={t.pending} onPerks={() => setPerkOpen(true)}
          onPicks={() => { setPanelOpen(true); setSheet({ reason: 'banked' }); }} />
        <div class="pv-goldrow"><span class="ag-price pv-goldbig">{fmt(gold)}</span>
          <button class="ag-btn pv-small" onClick={() => setGold(gold + 1000)}>+1,000 gold</button>
          <button class="ag-btn pv-small" onClick={() => { setCanChange(false); setResult(null); }}>Send wave</button>
          <button class="ag-btn pv-small" onClick={() => setRef({})}>Abilities</button>
        </div>
      </div>
      {!panelOpen && <button class="ag-btn pv-reopen" onClick={() => setPanelOpen(true)}>Select the {formName(t.f, t.age)}</button>}
      {result && result.unlock && (
        <div class="pv-top pv-flowres">
          <ResultCard family={t.f} age={t.age} portrait={portrait(t.f, t.age)} advanced={sheet === null} tierId={result.tierId} canChange={canChange}
            unlock={result.unlock ? { tech: t.age, families: data.families.filter((x) => firstAge(x) === t.age), epicPerk: true } : null}
            onChange={() => { setResult(null); setSheet({ reason: 'change' }); }} onChoose={() => { setResult(null); setSheet({ reason: 'banked' }); }}
            onOpenPerk={() => { setResult(null); setPerkOpen(true); }} onClose={() => setResult({ ...result, unlock: false })} />
        </div>
      )}
      {panelOpen && (
        <Bottom>
          {result && !result.unlock && <div class="pv-toast"><ResultToast family={t.f} age={t.age} tierId={result.tierId} canChange={canChange}
            onChange={() => { setResult(null); setSheet({ reason: 'change' }); }} onChoose={() => { setResult(null); setSheet({ reason: 'banked' }); }} /></div>}
          <TowerPanel tower={view} buyMul={mul} onBuyMul={setMul} onUpgrade={upgrade} onAdvance={onAdvance}
            onAdvanceChoose={() => setSheet({ reason: 'advance', pre: planNow })} onOpenPick={() => setSheet({ reason: 'banked' })}
            onMode={(m) => setT({ ...t, mode: m })} onSell={nop} onClose={() => setPanelOpen(false)}
            onTierInfo={(id) => setRef({ tierId: id })} onChangeLast={() => setSheet({ reason: 'change' })} />
        </Bottom>
      )}
      {sheet && (
        <>
          <div class="pv-dimmer" />
          <PickSheet key={sheet.reason + sheetIdx}
            offer={{ ...offer({ f: t.f, age: sheetAge, split: sheetSplit, reason: sheet.reason, gold, plan: plans[t.f.id]?.[sheetIdx] ?? null,
              last: last[`${t.f.id}.${sheetIdx}`] ?? null, current: sheet.reason === 'change' ? t.lastSlot : null, moreAfter: sheet.reason === 'advance' && t.age + 1 > tech ? 1 : 0 }),
              price: sheet.reason === 'advance' ? view.advance.cost : undefined }}
            preselect={sheet.pre}
            onTake={take} onLater={() => (sheet.reason === 'advance' ? advanceBy(null, 'advance') : setSheet(null))}
            onClose={() => setSheet(null)} onFamilyInfo={() => setRef({})} onTierInfo={(id) => setRef({ tierId: id })} />
        </>
      )}
      {ref && (
        <Reference data={data} family={t.f.id} tech={tech} tower={{ family: t.f.id, split: t.split, age: t.age }} plans={plans}
          onPlanChange={(id, plan) => setPlans({ ...plans, [id]: plan })} tierId={ref.tierId}
          numbersFor={(tier) => fillCardNumbers(tier.card_numbers, varsFor(t.f, t.age))} onClose={() => setRef(null)} />
      )}
      {perkOpen && (
        <div class="ag-scrim pv-perk" onClick={() => setPerkOpen(false)}>
          <div class="pv-card"><b>Epic perk pick</b><p class="mut">The existing perk sheet opens here (not part of these components).</p>
            <button class="ag-btn ag-primary" onClick={() => { setPerks(Math.max(0, perks - 1)); setPerkOpen(false); }}>Take a perk</button></div>
        </div>
      )}
    </Stage>
  );
}

/* ---------------- shell ---------------- */
function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => { const h = () => setHash(location.hash); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  const m = /s=([\w-]+)/.exec(hash);
  if (m) {
    const id = m[1];
    document.body.classList.add('pv-single');
    if (id === 'flow') return <div class="pv-full" key="flow"><Flow /></div>;
    const s = SCREENS.find((x) => x.id === id);
    return <div class="pv-full" key={id}>{s ? s.render() : <p>Unknown screen {id}</p>}</div>;
  }
  document.body.classList.remove('pv-single');
  return (
    <main class="pv-gallery">
      <header class="pv-head">
        <h1>Age of Defense: ages interface</h1>
        <p class="mut">Each phone is 390 x 844. Open one alone: <code>#s=&lt;id&gt;</code>. <a href="#s=flow">Play the flow</a> (panel at 4 of 5, upgrade, Advance, pick, result, reference).</p>
      </header>
      <section class="pv-item">
        <a class="pv-cap" href="#s=flow">flow · playable</a>
        <div class="pv-phone"><Flow /></div>
      </section>
      {SCREENS.map((s) => (
        <section class="pv-item" key={s.id}>
          <a class="pv-cap" href={`#s=${s.id}`}>{s.id} · {s.title}</a>
          <div class="pv-phone">{s.render()}</div>
        </section>
      ))}
      <p class="mut">Families in the data: {data.families.map((f) => `${f.name} (${f.picks} picks, from ${ageName(firstAge(f))})`).join(', ')}.</p>
    </main>
  );
}

render(<App />, document.getElementById('app')!);
