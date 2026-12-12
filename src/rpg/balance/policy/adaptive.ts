// The engine of the seven rule-following policies (everything but the scripted reference). One loop, the bots' own
// (scripts/rpg-bots.ts runBot): every decision it either places the next tower of its roster, or trains its lowest
// tower, then spends every tower's points along that tower's wish list (the bots' buildWish and spendWish), then
// calls the next wave if its pace says so. What makes the policies differ is only their AdaptiveDef: which towers in
// which order with which builds and targeting, how many towers, how much of the gold goes to training, what gold
// is kept back, and when waves are called. Nothing here is tuned to win.
import { ELEMENTS } from '../../data';
import { elementOptions, offer, secondaryOptions } from '../../model';
import type { ElementId, WeaponId } from '../../contract';
import type { TargetMode } from '../../sim/contract';
import { buildWish, spendWish, type BuildSpec, type Wish } from '../scenario/wish';
import { chooseTile } from './place';
import { makeRng, type Rng } from './rng';
import type { PlayerPolicy, PolicyFight, PolicyPlayer, PolicySetup } from './types';

/** One tower of a policy's roster. */
export interface TowerPlan {
  /** The build (the bots' BuildSpec: weapon, form, lanes, second weapon and synergy, element and branch order). */
  spec: BuildSpec;
  /** The human's split: the first two lanes share the points before the form (no lane pushed to the end first). */
  split?: boolean;
  /** Element points spread over the branches a layer at a time (never a keystone) instead of one branch first. */
  spreadElement?: boolean;
  /** Targeting set when placed (only if the game offers that mode for the tower). Default: the weapon's own. */
  targeting?: TargetMode;
  /** Stand next to the roster's tower `near` (an index into the towers placed so far), within 2.5 tiles if a tile
   *  is free there. */
  near?: number;
}

/** What one adaptive policy is. */
export interface AdaptiveDef {
  id: string;
  description: string;
  doesNot: string;
  /** Made once per game with the policy's seeded generator: the k-th tower to place (k from 0). */
  roster(rng: Rng): (k: number) => TowerPlan;
  /** Most towers on the board while wave `wave` is the last sent. */
  cap(wave: number): number;
  /** Share of all the gold it spends that may go to training (0..1). Once the board is at its cap, training may
   *  take everything (`trainWhenCapped`). */
  trainShare: number;
  trainWhenCapped: boolean;
  /** No training before this wave has been sent (default 0). */
  trainFrom?: number;
  /** Gold it keeps back from any spending (default 0). */
  reserve?(f: PolicyFight): number;
  /** A further condition before placing a new tower (default always). `state` gives the gate's history. */
  placeIf?(f: PolicyFight, state: { leakWave: number; placedWave: number }): boolean;
  /** 'timer': only the first wave is called (the game's countdown sends the rest); 'clear': the next wave is called
   *  as soon as the lane is empty (and the game takes a call). */
  calls: 'timer' | 'clear';
}

/** A spread order of an element's nodes: each branch's first node, then each branch's second ..., keystones left out. */
export function spreadElementOrder(el: ElementId): string[] {
  const def = ELEMENTS[el];
  const byBranch = def.branches.map((b) => def.nodes.filter((n) => n.branch === b.id && n.kind !== 'keystone').map((n) => n.id));
  const out: string[] = [];
  for (let i = 0; i < Math.max(...byBranch.map((x) => x.length)); i++) for (const b of byBranch) if (b[i]) out.push(b[i]);
  return out;
}

/** The wish list of one plan (the bots' buildWish, with a spread element order when asked). */
export function wishOf(plan: TowerPlan): Wish {
  const wish = buildWish(plan.spec, !!plan.split);
  if (wish.element && plan.spreadElement) wish.element = { id: wish.element.id, nodes: spreadElementOrder(wish.element.id) };
  return wish;
}

export function adaptivePolicy(def: AdaptiveDef): PlayerPolicy {
  return {
    id: def.id,
    description: def.description,
    doesNot: def.doesNot,
    start(setup: PolicySetup): PolicyPlayer {
      const rng = makeRng(setup.seed, def.id);
      const roster = def.roster(rng);
      const cache = new Map<WeaponId, Float64Array>();
      const plans = new Map<number, { plan: TowerPlan; wish: Wish }>();   // tower id -> its plan
      const placedIds: number[] = [];                                        // roster index -> tower id
      let next: TowerPlan | null = null;
      let spentPlacing = 0, spentTraining = 0;
      let leakWave = 0, placedWave = 0, gateSeen = -1;

      const place = (f: PolicyFight): boolean => {
        next ??= roster(placedIds.length);
        const w = next.spec.weapon;
        let near: { x: number; y: number; radius: number } | undefined;
        if (next.near !== undefined && placedIds[next.near] !== undefined) {
          const t = f.tower(placedIds[next.near]);
          if (t) near = { x: t.x, y: t.y, radius: 2.5 };
        }
        const tile = chooseTile(f, w, cache, rng, near);
        if (!tile) return false;
        const res = f.place(w, tile[0], tile[1]);
        if (!res.ok) return false;
        spentPlacing += res.cost;
        placedIds.push(res.tower.id);
        plans.set(res.tower.id, { plan: next, wish: wishOf(next) });
        if (next.targeting && f.modes(res.tower.id).includes(next.targeting) && res.tower.targeting !== next.targeting) f.setTargeting(res.tower.id, next.targeting);
        placedWave = f.wave;
        next = null;
        return true;
      };

      return {
        act(f: PolicyFight): void {
          if (f.over) return;
          if (f.gate < gateSeen) leakWave = f.wave;
          gateSeen = f.gate;
          // gold: one decision a time, as the bots: place the next tower, else train the lowest
          const reserve = def.reserve?.(f) ?? 0;
          const q = f.placeQuote();
          const capped = f.towers.length >= def.cap(f.wave);
          const placeOk = !capped && q.ok && q.afford && f.gold - q.cost >= reserve && (def.placeIf?.(f, { leakWave, placedWave }) ?? true);
          let placed = false;
          if (placeOk || f.towers.length === 0) placed = q.afford && q.ok && place(f);
          if (!placed && f.towers.length && f.wave >= (def.trainFrom ?? 0)) {
            let lowest = f.towers[0];
            for (const t of f.towers) if (t.level < lowest.level) lowest = t;
            if (lowest.level < 40) {
              const tq = f.trainQuote(lowest.id, 1);
              const share = (capped && def.trainWhenCapped) || spentTraining + tq.cost <= def.trainShare * (spentPlacing + spentTraining + tq.cost);
              if (tq.afford && share && f.gold - tq.cost >= reserve) {
                const r = f.train(lowest.id, 1);
                if (r.ok) spentTraining += r.cost;
              }
            }
          }
          // points: every tower along its wish (the bots' spending), the element only once the tower owns a form
          for (const t of f.towers) {
            const p = plans.get(t.id);
            if (!p) continue;
            const elementDue = !!p.wish.element && t.level >= 14 && (t.build.element !== p.wish.element.id || (t.sheet.element?.pointsFree ?? 0) > 0);
            if (t.pointsFree <= 0 && !elementDue) continue;
            // the model is asked first, so a purchase the rules do not allow yet is not sent to the game at all (the
            // same decision as a refused command, without filling the log with refusals)
            spendWish(t, p.wish,
              (id) => offer(t.build, id, { waveRunning: f.waveRunning }).can && f.buy(t.id, id).ok,
              (w) => !!secondaryOptions(t.build).find((o) => o.weapon === w)?.can && f.pickSecondary(t.id, w).ok,
              () => f.respec(t.id).ok,
              (e) => (f.pickElement && elementOptions(t.build, { waveRunning: f.waveRunning }).find((o) => o.element === e)?.can ? f.pickElement(t.id, e).ok : false));
          }
          // the pace
          if (!f.started) f.callWave();
          else if (def.calls === 'clear' && f.enemies.length === 0 && f.canCall) f.callWave();
        },
      };
    },
  };
}
