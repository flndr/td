// The reference scripted defence: a player that follows a stored build sequence (./sequence.ts) exactly. Steps one
// at a time in order (each waits for its wave and its gold; nothing after it happens first); each tower's points
// and element points in their order as its levels bring them. It decides nothing of its own beyond the sequence's
// two settings (`calls`, `then`), so it is the stable benchmark: a change in the game shows as a change in how far
// the same sequence gets, never as a change in what it chose.
import type { WeaponId } from '../../contract';
import { elementOptions, offer, secondaryOptions } from '../../model';
import { bestTile } from '../scenario/build';
import { parseItem } from './sequence';
import type { LoadedSequence, PlayerPolicy, PolicyFight, PolicyPlayer } from './types';

/** A refusal that time cures: not enough points yet, not the level yet, or not between waves yet. */
const waits = (blockers: readonly string[]) => blockers.length > 0 && blockers.every((b) => /^Costs |^Needs tower level|^Needs a form first|^Change between waves/.test(b));

export function scriptedPolicy(seq: LoadedSequence, id: string = seq.source.id): PlayerPolicy {
  const src = seq.source;
  return {
    id,
    description: `Follows the stored build sequence '${src.id}' exactly: ${src.description}`,
    doesNot: 'Decides nothing of its own: no reaction to leaks, enemies or gold beyond its steps; a step it cannot do yet holds back every later step.',
    start(): PolicyPlayer {
      let step = 0;
      const ids = new Map<string, number>();               // tower name -> the fight's tower id
      const order: string[] = [];                          // names in the order placed
      const cursor = new Map<string, { p: number; e: number }>();
      const stuck: string[] = [];
      const dead = new Set<string>();                      // queues that can never go on ('steps', '<name>', '<name>.element')
      const stop = (key: string, why: string) => { if (!dead.has(key)) { dead.add(key); stuck.push(why); } };

      const doSteps = (f: PolicyFight) => {
        while (!dead.has('steps') && step < src.steps.length) {
          const s = src.steps[step];
          const at = `steps[${step}]`;
          if (s.wave !== undefined && f.wave < s.wave) return;
          if ('place' in s) {
            const tw = seq.towers[s.place];
            const q = f.placeQuote();
            if (!q.ok) { stop('steps', `${at}: cannot place ${s.place}: ${q.reason}`); return; }
            if (!q.afford) return;
            const tile = s.at === 'best' ? bestTile(f, tw.weapon) : s.at;
            if (!tile) { stop('steps', `${at}: no free tile left for ${s.place}`); return; }
            const r = f.place(tw.weapon, tile[0], tile[1]);
            if (!r.ok) { if (r.code !== 'gold') stop('steps', `${at}: cannot place ${s.place} at [${tile}]: ${r.reason}`); return; }
            ids.set(s.place, r.tower.id);
            order.push(s.place);
            cursor.set(s.place, { p: 0, e: 0 });
            if (tw.targeting && r.tower.targeting !== tw.targeting) {
              const t = f.setTargeting(r.tower.id, tw.targeting);
              if (!t.ok) stop('steps', `${at}: ${s.place} cannot aim ${tw.targeting}: ${t.reason}`);
            }
          } else if ('train' in s) {
            const id = ids.get(s.train)!;
            const t = f.tower(id);
            if (!t) { stop('steps', `${at}: tower ${s.train} is gone`); return; }
            if (t.level < s.to) {
              if (!f.trainQuote(id, 1).afford) return;
              const r = f.train(id, 1);
              if (!r.ok) { if (r.code !== 'gold') stop('steps', `${at}: cannot train ${s.train}: ${r.reason}`); return; }
              continue;                                      // the same step again until the level is reached
            }
          } else {
            const r = f.setTargeting(ids.get(s.target)!, s.mode);
            if (!r.ok) { stop('steps', `${at}: ${s.target} cannot aim ${s.mode}: ${r.reason}`); return; }
          }
          step++;
        }
      };

      const trainLowest = (f: PolicyFight) => {
        for (let guard = 0; guard < 40; guard++) {
          let low: { id: number; level: number } | null = null;
          for (const name of order) {
            const t = f.tower(ids.get(name)!);
            if (t && t.level < 40 && (!low || t.level < low.level)) low = { id: t.id, level: t.level };
          }
          if (!low || !f.trainQuote(low.id, 1).afford || !f.train(low.id, 1).ok) return;
        }
      };

      const spend = (f: PolicyFight, name: string) => {
        const id = ids.get(name)!;
        const plan = seq.towers[name];
        const cur = cursor.get(name)!;
        // build points
        for (let guard = 0; guard < 200 && !dead.has(name) && cur.p < plan.points.length; guard++) {
          const t = f.tower(id);
          if (!t) return;
          const item = plan.points[cur.p];
          const it = parseItem(item);
          if (typeof it === 'string') { stop(name, `towers.${name}.points[${cur.p}]: ${it}`); break; }
          if ('secondary' in it) {
            if (t.build.secondary === it.secondary) { cur.p++; continue; }
            const opt = secondaryOptions(t.build).find((o) => o.weapon === it.secondary);
            if (!opt?.can) { if (!waits(opt?.blockers ?? [])) stop(name, `towers.${name}.points[${cur.p}]: ${opt?.blockers.join(' ')}`); break; }
            const r = f.pickSecondary(id, it.secondary as WeaponId);
            if (!r.ok) { stop(name, `towers.${name}.points[${cur.p}]: ${r.reason}`); break; }
            continue;
          }
          const want = it.rank ?? offer(t.build, it.node).rankMax;
          if ((t.build.ranks[it.node] ?? 0) >= want) { cur.p++; continue; }
          const o = offer(t.build, it.node);
          if (!o.can) { if (!waits(o.blockers)) stop(name, `towers.${name}.points[${cur.p}]: ${o.blockers.join(' ')}`); break; }
          const r = f.buy(id, it.node);
          if (!r.ok) { stop(name, `towers.${name}.points[${cur.p}]: ${r.reason}`); break; }
        }
        // the element, then its points
        if (!plan.element || dead.has(`${name}.element`) || !f.pickElement) return;
        const key = `${name}.element`;
        let t = f.tower(id);
        if (!t) return;
        if (t.build.element !== plan.element) {
          const opt = elementOptions(t.build, { waveRunning: f.waveRunning }).find((o) => o.element === plan.element);
          if (!opt?.can) { if (!waits(opt?.blockers ?? [])) stop(key, `towers.${name}.element: ${opt?.blockers.join(' ')}`); return; }
          const r = f.pickElement(id, plan.element);
          if (!r.ok) { stop(key, `towers.${name}.element: ${r.reason}`); return; }
        }
        for (let guard = 0; guard < 100 && cur.e < plan.elementPoints.length; guard++) {
          t = f.tower(id);
          if (!t) return;
          const it = parseItem(plan.elementPoints[cur.e]);
          if (typeof it === 'string' || 'secondary' in it) { stop(key, `towers.${name}.elementPoints[${cur.e}]: not a node`); return; }
          const o = offer(t.build, it.node, { waveRunning: f.waveRunning });
          if ((t.build.ranks[it.node] ?? 0) >= (it.rank ?? o.rankMax)) { cur.e++; continue; }
          if (!o.can) { if (!waits(o.blockers)) stop(key, `towers.${name}.elementPoints[${cur.e}]: ${o.blockers.join(' ')}`); return; }
          const r = f.buy(id, it.node);
          if (!r.ok) { stop(key, `towers.${name}.elementPoints[${cur.e}]: ${r.reason}`); return; }
        }
      };

      return {
        act(f: PolicyFight): void {
          if (f.over) return;
          doSteps(f);
          if (step >= src.steps.length && src.then === 'train-lowest') trainLowest(f);
          for (const name of order) spend(f, name);
          if (!f.started) f.callWave();
          else if (src.calls === 'clear' && f.enemies.length === 0 && f.canCall) f.callWave();
        },
        stuck: () => stuck,
      };
    },
  };
}
