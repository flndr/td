// One full game with one policy and one seed on the game's own fight (createFight), and its summary: how far it
// got, what it built and when, the gold, the first leak. A plain function, for trying policies before (and beside)
// the runner's full-game mode; it drives the fight exactly as ./types.ts says a runner must.
import type { ElementId, LaneId } from '../../contract';
import { LANES } from '../../contract';
import { ELEMENTS } from '../../data';
import { createFight } from '../../sim';
import type { FightApi, TowerView } from '../../sim/contract';
import { NODE_BY_ID } from '../scenario/wish';
import { attachPolicy } from './attach';
import { DECISION_TICKS, type GameSummary, type PlayerPolicy, type TowerSummary } from './types';

export interface PlayOptions {
  /** Stop once this wave is cleared (default 100: the whole campaign). */
  maxWave?: number;
  /** Keep the whole command log in the summary (default false: counts only). */
  log?: boolean;
  /** Hard cap on ticks (default 60 * 60 * 120: two hours of fight time). */
  maxTicks?: number;
  /** A fight to play on instead of a new createFight({ seed }) (tests: a fight made elsewhere with the same seed). */
  fight?: FightApi;
}

interface Track {
  t: TowerView;
  placedWave: number;
  levelsFrom: number;
  levels: number[];
  formWave: number;
  secondaryWave: number;
  elementWave: number;
  keystoneWave: number;
}

const keystones = (t: TowerView) => Object.keys(t.build.ranks).filter((id) => id.startsWith('e:') && (t.build.ranks[id] ?? 0) > 0 && NODE_BY_ID.get(id)?.kind === 'keystone');

export function playGame(policy: PlayerPolicy, seed: number, opts: PlayOptions = {}): GameSummary {
  const maxWave = opts.maxWave ?? 100;
  const maxTicks = opts.maxTicks ?? 60 * 60 * 120;
  const f = opts.fight ?? createFight({ seed });
  const reader = f.subscribe();
  const startGold = f.gold;
  const player = attachPolicy(policy, f, { seed });
  const tracks = new Map<number, Track>();
  const gateByWave: number[] = [];
  let firstLeak = 0, cleared = 0, ticks = 0, lastWave = 0;

  const look = () => {
    for (const t of f.towers) {
      let tr = tracks.get(t.id);
      if (!tr) {
        const placed = player.log.find((c) => c.cmd === 'place' && c.ok && c.tower === t.id);
        tr = { t, placedWave: placed ? placed.wave : f.wave, levelsFrom: 0, levels: [], formWave: 0, secondaryWave: 0, elementWave: 0, keystoneWave: 0 };
        tracks.set(t.id, tr);
      }
      tr.t = t;
      if (!tr.formWave && t.sheet.spec) tr.formWave = Math.max(1, f.wave);
      if (!tr.secondaryWave && t.build.secondary) tr.secondaryWave = Math.max(1, f.wave);
      if (!tr.elementWave && t.build.element) tr.elementWave = Math.max(1, f.wave);
      if (!tr.keystoneWave && keystones(t).length) tr.keystoneWave = Math.max(1, f.wave);
    }
  };
  const read = () => {
    for (const e of reader.drain()) {
      if (e.type === 'waveClear') cleared = Math.max(cleared, e.amount);
      else if (e.type === 'leak' && !firstLeak) firstLeak = Math.max(1, f.wave);
    }
  };

  player.act();
  look();
  if (!f.started) throw new Error(`policy ${policy.id} did not start the game (its first act() must call the first wave)`);
  let stoppedBy: GameSummary['stoppedBy'] = 'ticks';
  for (;;) {
    for (let k = 0; k < DECISION_TICKS && !f.over; k++) {
      f.step();
      ticks++;
      if (f.wave !== lastWave) {
        lastWave = f.wave;
        gateByWave[f.wave - 1] = Math.round(f.gate * 10) / 10;
        for (const t of f.towers) {
          const tr = tracks.get(t.id);
          if (!tr) continue;
          if (!tr.levels.length) tr.levelsFrom = f.wave;
          tr.levels.push(t.level);
        }
      }
    }
    read();
    if (f.over) { stoppedBy = 'lost'; break; }
    if (f.campaign?.won) { stoppedBy = 'won'; break; }
    if (cleared >= maxWave || f.wave > maxWave) { stoppedBy = 'max'; break; }
    if (ticks >= maxTicks) break;
    player.act();
    look();
  }
  reader.close();
  look();

  const towers: TowerSummary[] = [...tracks.values()].filter((tr) => f.tower(tr.t.id)).map((tr) => {
    const t = tr.t;
    const lanes: Partial<Record<LaneId, number>> = {};
    for (const l of LANES) { const r = t.build.ranks[`p:${t.weapon}/${l}`] ?? 0; if (r) lanes[l] = r; }
    const el = (t.build.element ?? null) as ElementId | null;
    let branch: string | null = null;
    if (el) {
      let most = 0;
      for (const b of ELEMENTS[el].branches) {
        const pts = ELEMENTS[el].nodes.filter((n) => n.branch === b.id).reduce((s, n) => s + (t.build.ranks[n.id] ?? 0), 0);
        if (pts > most) { most = pts; branch = b.id; }
      }
    }
    return {
      id: t.id, c: t.c, r: t.r, weapon: t.weapon,
      form: t.sheet.spec?.id ?? null,
      secondary: t.build.secondary,
      synergy: t.sheet.synergy?.id ?? null,
      element: el, elementBranch: branch, elementKeystones: keystones(t),
      targeting: t.targeting,
      placedWave: tr.placedWave, level: t.level, levelsFrom: tr.levelsFrom, levels: tr.levels,
      formWave: tr.formWave, secondaryWave: tr.secondaryWave, elementWave: tr.elementWave, keystoneWave: tr.keystoneWave,
      dealt: Math.round(t.dealt), kills: t.kills, spent: Math.round(t.spent), lanes,
    };
  });
  const commands: Record<string, [number, number]> = {};
  let placing = 0, training = 0;
  for (const c of player.log) {
    const k = (commands[c.cmd] ??= [0, 0]);
    k[c.ok ? 0 : 1]++;
    if (c.ok && c.cmd === 'place') placing += c.gold;
    if (c.ok && c.cmd === 'train') training += c.gold;
  }
  return {
    policy: policy.id, seed, maxWave,
    wave: stoppedBy === 'max' ? Math.min(f.wave, maxWave) : f.wave, cleared, won: !!f.campaign?.won, lost: f.over, stoppedBy,
    gate: Math.round(f.gate * 10) / 10, firstLeak, leaked: f.stats.leaked,
    time: Math.round(f.time), ticks,
    gold: { start: startGold, earned: Math.round(f.stats.goldEarned), placing: Math.round(placing), training: Math.round(training), left: Math.floor(f.gold) },
    gateByWave, towers, commands, stuck: [...player.stuck()], log: opts.log ? player.log : [],
  };
}

/* ---------------------------------------------------------------- text */

const TARGET_NAMES: Record<string, string> = { thickest: 'crowd', strong: 'strongest', armoured: 'armoured', first: 'first', fast: 'fastest', last: 'last', weak: 'weakest', support: 'support', shielded: 'shielded', near: 'first' };

/** One tower as a short line: 'railgun/mass +gunner el:corrosion(armour-dissolution, keystone) L31 @[4,3] w0'. */
export function towerLine(t: TowerSummary): string {
  const parts = [`${t.weapon}/${t.form ?? 'no form'}`];
  if (t.secondary) parts.push(`+${t.secondary}${t.synergy ? ` (${t.synergy.split('/')[1]})` : ''}`);
  if (t.element) parts.push(`el:${t.element}${t.elementBranch ? `:${t.elementBranch}` : ''}${t.elementKeystones.length ? ' (keystone)' : ''}`);
  return `${parts.join(' ')} L${t.level} on ${TARGET_NAMES[t.targeting] ?? t.targeting} at [${t.c},${t.r}] placed w${t.placedWave}`;
}

/** The summary as text: the outcome, the gold, the board at the end, the levels every 10 waves. */
export function formatSummary(s: GameSummary): string {
  const out: string[] = [];
  const how = s.won ? 'won the campaign' : s.lost ? `lost at wave ${s.wave}` : s.stoppedBy === 'max' ? `reached wave ${s.wave} (the limit)` : `stopped at wave ${s.wave} (the tick cap)`;
  out.push(`${s.policy} seed ${s.seed}: ${how}; gate ${s.gate}; first leak ${s.firstLeak ? `wave ${s.firstLeak}` : 'none'}; ${s.leaked} enemies leaked; ${Math.floor(s.time / 60)} min ${s.time % 60} s of fight (measured)`);
  out.push(`gold: started ${s.gold.start}, earned ${s.gold.earned}, placing ${s.gold.placing}, training ${s.gold.training}, left ${s.gold.left}`);
  out.push(`commands: ${Object.entries(s.commands).map(([k, [ok, no]]) => `${k} ${ok}${no ? ` (${no} refused)` : ''}`).join(', ')}`);
  if (s.stuck.length) out.push(`STUCK: ${s.stuck.join('; ')}`);
  out.push(`board at the end (${s.towers.length} towers):`);
  for (const t of s.towers) {
    const miles = [t.formWave && `form w${t.formWave}`, t.secondaryWave && `2nd w${t.secondaryWave}`, t.elementWave && `element w${t.elementWave}`, t.keystoneWave && `element keystone w${t.keystoneWave}`].filter(Boolean).join(', ');
    const lanes = Object.entries(t.lanes).map(([l, n]) => `${l} ${n}`).join(' ');
    out.push(`  #${t.id} ${towerLine(t)}; ${miles || 'no milestone'}; lanes ${lanes || 'none'}; dealt ${t.dealt}, kills ${t.kills}, gold in ${t.spent}`);
  }
  const marks: number[] = [];
  for (let w = 10; w <= s.wave; w += 10) marks.push(w);
  if (marks.length) {
    out.push(`levels when waves ${marks.join(', ')} were sent:`);
    for (const t of s.towers) out.push(`  #${t.id} ${t.weapon.padEnd(7)} ${marks.map((w) => { const i = w - t.levelsFrom; return String(i >= 0 && i < t.levels.length ? t.levels[i] : '-').padStart(3); }).join(' ')}`);
    out.push(`gate:        ${marks.map((w) => String(Math.round(s.gateByWave[w - 1] ?? 0)).padStart(3)).join(' ')}`);
  }
  return out.join('\n');
}
