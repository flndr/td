// The five pairings with the Arc as primary: arc+cannon (Cascade Detonation), arc+beam (Lightning Tether),
// arc+gunner (Storm Volley), arc+missile (Seeker Sparks), arc+railgun (Lancing Arc). Each builds on its secondary
// mastery's shared stats (cannon.payload / cannon.radius, beam.lockTime / beam.lockPower, gunner.nth /
// gunner.countPower, missile.seekReach / missile.carryDamage, railgun.passes / railgun.passLoss) and on the
// other mastery's own mechanics through the tower (cannon.concussion, Volatile and Chain Reaction see these
// explosions; gunner.windUp drives Storm Gatling; railgun.exitWound sees these pierces). Nothing of another weapon's
// logic is copied here.
import { CAUSES, type Ctx, type Foe, type Link } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { arcLinks, lastBolt } from './links';
import { boltSpec, HAMMER, SPRAY } from './primary';
import { hitDamage, live, perTower, ref, type Ref } from './shared';
import { CHAIN_BOLT } from './tags';

const EXPLOSION_BIT = 1 << CAUSES.indexOf('explosion');

/** Detonation Loop's ceiling for rule 2: each restart costs two depths (the explosion, then the new chain), and the
 *  core cuts everything at depth 6 (rules.ts MAX_DEPTH), so this only says "as deep as the core allows". Not a design
 *  number: the data's limit is arc+cannon.loops per bolt, counted with ctx.perRoot. */
const LOOP_DEPTH = 6;

/* ================================ arc+cannon: Cascade Detonation ================================ */

/** The Cannon mastery explosion at the end of a chain: {cannon.payload}% of the hit plus {arc+cannon.perJump}% per
 *  jump made, within {cannon.radius}. It is a mastery explosion (its name starts with 'arc+cannon.'), so the Cannon
 *  mastery's own mechanics see it: the target cap (cannon.explosion's explode hook: the {cannon.targets} nearest
 *  enemies, the lead's ruling 5), its stun (cannon.concussion, from Stunning Cascade), Volatile and Chain Reaction.
 *  Named 'arc+cannon.cascade' whoever makes it. */
function cascadeBlast(ctx: Ctx<any>, x: number, y: number, amount: number, jumps: number): void {
  const share = (ctx.stat('cannon.payload') + ctx.stat('arc+cannon.perJump') * jumps) / 100;
  if (!(share > 0) || !(amount > 0)) return;
  ctx.explode(x, y, units(ctx.stat('cannon.radius')), amount * share, { cause: 'explosion', name: CASCADE });
}

const CASCADE = 'arc+cannon.cascade';

/** arc+cannon.cascade: "The last enemy of a chain explodes for {cannon.payload} of the hit's damage plus
 *  {arc+cannon.perJump} per jump made, to every enemy within {cannon.radius}." The bolt's chains (a bolt that
 *  killed its target and found nobody to jump to: the target is the last enemy, 0 jumps). The chains Detonation
 *  Loop restarts carry 'explosion' in their lineage, so rule 2 keeps this one away from them: the loop explodes
 *  its own chains. */
export const cascade = defineMechanic({
  id: 'arc+cannon.cascade',
  makes: 'explosion',
  hooks: {
    chainEnd(ctx, end) {
      if (end.name === CHAIN_BOLT) cascadeBlast(ctx, end.x ?? end.last.x, end.y ?? end.last.y, end.amount, end.jumps);
    },
  },
});

/** arc+cannon.demolition: "Every enemy on the chain explodes as the bolt leaves it, not only the last one." The
 *  enemy a jump leaves explodes with the jumps made up to it (the last one is Cascade's); forks leave from an enemy
 *  that already exploded. Its halved numbers are the keystone's mods. */
export const demolition = defineMechanic<{ amount: number }>({
  id: 'arc+cannon.demolition',
  makes: 'explosion',
  state: () => ({ amount: 0 }),
  hooks: {
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT) ctx.state.amount = spec.amount; },
    jump(ctx, j) {
      if (j.name !== CHAIN_BOLT || j.fork) return;
      cascadeBlast(ctx, j.x0 ?? j.from.x, j.y0 ?? j.from.y, ctx.state.amount, j.index - 1);
    },
  },
});

/** arc+cannon.finalCharge: "Jumps deal {arc.chainShare} of the hit; the final explosion carries {arc+cannon.perJump}
 *  per jump." The numbers are the keystone's mods (perJump x3, radius +50%, jump damage x0.3), read by the bolt's
 *  chain and the Cascade; this mechanic shows the stored charge gathering at the chain's end (an 'effect' at the
 *  last enemy, r = {cannon.radius}). */
export const finalCharge = defineMechanic({
  id: 'arc+cannon.finalCharge',
  hooks: {
    chainEnd(ctx, end) {
      if (end.name === CHAIN_BOLT) ctx.show(end.x ?? end.last.x, end.y ?? end.last.y, units(ctx.stat('cannon.radius')), end.first.x, end.first.y, end.last);
    },
  },
});

/** arc+cannon.loop: "When the final explosion kills an enemy, a new chain starts from it, up to {arc+cannon.loops}
 *  times per bolt." The new chain is a bolt chain (the bolt's damage, its jumps) from where the enemy died; its end
 *  explodes like the Cascade's (made here: the starter of a chain always sees its end). Reading: one restart per
 *  explosion that kills (the first enemy it kills), so it loops explosion -> chain -> explosion; the count per bolt is
 *  ctx.perRoot (one bolt and everything it set off). */
export const loop = defineMechanic<{ group: number }>({
  id: 'arc+cannon.loop',
  makes: 'chain',
  again: LOOP_DEPTH,
  listens: ['explosion'],
  state: () => ({ group: -1 }),
  hooks: {
    kill(ctx, hit) {
      if (hit.name !== 'arc+cannon.cascade') return;
      if (hit.group !== 0 && hit.group === ctx.state.group) return;
      if (!ctx.perRoot!('loop', ctx.stat('arc+cannon.loops'))) return;
      ctx.state.group = hit.group;
      ctx.chain(hit.enemy, boltSpec(ctx, lastBolt(ctx.tower).amount));
    },
    chainEnd(ctx, end) {
      // only its own restarted chains (they come from an explosion); the bolt's own chain is the Cascade's
      if (end.name !== CHAIN_BOLT || !((ctx.lineage ?? 0) & EXPLOSION_BIT)) return;
      cascadeBlast(ctx, end.x ?? end.last.x, end.y ?? end.last.y, end.amount, end.jumps);
    },
  },
});

/* ================================ arc+beam: Lightning Tether ================================ */


interface Tether { link: Link; a: Ref; b: Ref; base: number; now: number; focal: Ref | null }
const tetherBook = perTower(() => [] as Tether[]);
function tethers(ctx: Ctx<any>): Tether[] {
  const list = tetherBook(ctx.tower);
  for (let k = list.length - 1; k >= 0; k--) {
    const r = list[k];
    if (!(r.link.until > ctx.time) || !live(r.a) || !live(r.b)) list.splice(k, 1);
  }
  return list;
}
/** Lock of a standing link: it fills over {beam.lockTime} of holding (0..1). */
function lockOf(ctx: Ctx<any>, link: Link): number {
  const t = ctx.stat('beam.lockTime');
  return t > 0 ? Math.min(1, link.age / t) : 1;
}
/** Damage per second of a link with this Lock: +{arc+beam.lockDamage}% at full Lock, scaled by {beam.lockPower}.
 *  Reading: the bonus grows with the Lock ("grows stronger the longer it holds") and reaches the full bonus at
 *  full Lock. */
function lockedDps(ctx: Ctx<any>, base: number, lock: number): number {
  return base * (1 + ctx.stat('arc+beam.lockDamage') / 100 * ctx.stat('beam.lockPower') / 100 * lock);
}

/** arc+beam.tether: "Enemies joined by a jump stay tethered for {arc+beam.tetherTime}. A tether deals
 *  {arc+beam.tetherDamage} of the tower's damage per second to both ends; it fills Lock over {beam.lockTime} and at
 *  full Lock deals +{arc+beam.lockDamage} more, scaled by Lock strength ({beam.lockPower})." Every jump of the
 *  tower; a pair already tethered is refreshed. The Lock is the tether's own (its holding time against the Beam
 *  mastery's beam.lockTime, which the gateway halves). */
export const tether = defineMechanic({
  id: 'arc+beam.tether',
  makes: 'link',
  hooks: {
    jump(ctx, j) {
      const secs = ctx.stat('arc+beam.tetherTime');
      if (!(secs > 0) || !j.from.alive || !j.to.alive) return;
      const list = tethers(ctx);
      for (const r of list) {
        if ((r.a.id === j.from.id && r.b.id === j.to.id) || (r.a.id === j.to.id && r.b.id === j.from.id)) { r.link.until = Math.max(r.link.until, ctx.time + secs); return; }
      }
      const base = ctx.s.damage * ctx.stat('arc+beam.tetherDamage') / 100;
      const focal = ctx.has('arc+beam.focal');
      const link = ctx.link({ kind: 'tether', look: 'arc+beam.tether', a: j.from, b: j.to, seconds: secs, dps: focal ? 0 : base });
      if (!ctx.links().includes(link)) return;
      const first = lastBolt(ctx.tower).first;
      list.push({ link, a: ref(j.from), b: ref(j.to), base, now: base, focal: first ? { e: first.e, id: first.id } : null });
    },
    linkTick(ctx, link) {
      const r = tetherBook(ctx.tower).find((x) => x.link === link);
      if (!r) return;
      const lock = lockOf(ctx, link);
      r.now = lockedDps(ctx, r.base, lock);
      link.power = lock;
      link.dps = ctx.has('arc+beam.focal') ? 0 : r.now;
    },
  },
});

/** arc+beam.focusedLinks: "Static links fill Lock as tethers do (over {beam.lockTime}) and gain the same bonus at
 *  full Lock ({arc+beam.lockDamage})." */
export const focusedLinks = defineMechanic({
  id: 'arc+beam.focusedLinks',
  hooks: {
    tick(ctx) {
      for (const r of arcLinks(ctx)) {
        const lock = lockOf(ctx, r.link);
        r.link.power = lock;
        r.link.dps = lockedDps(ctx, r.base, lock);
      }
    },
  },
});

/** arc+beam.web: "Tethers no longer fade while both ends are in the tower's range." (Tether damage +10 points is
 *  the keystone's mod on {arc+beam.tetherDamage}.) The tether's clock stops while both ends are in range. */
export const web = defineMechanic<{ t: number }>({
  id: 'arc+beam.web',
  state: () => ({ t: 0 }),
  hooks: {
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.1) return;
      const dt = ctx.state.t;
      ctx.state.t = 0;
      const list = tethers(ctx);
      if (list.length === 0 || !(ctx.stat('arc+beam.tetherDamage') > 0)) return;
      const inside = ctx.inRange();
      for (const r of list) if (inside.includes(r.a.e) && inside.includes(r.b.e)) r.link.until += dt;
    },
  },
});

/** arc+beam.focal: "Every tether pours its damage into the bolt's first target instead of its two ends, full-Lock
 *  bonus ({beam.lockPower} strength) included." The first target of the bolt that made the tether; if it has died,
 *  the tower's current target. Dealt every 0.25 s as link damage ({arc+beam.tetherDamage} with the Lock bonus
 *  {arc+beam.lockDamage}, computed by the tether). */
export const focal = defineMechanic<{ t: number }>({
  id: 'arc+beam.focal',
  makes: 'link',
  state: () => ({ t: 0 }),
  hooks: {
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.25) return;
      const dt = ctx.state.t;
      ctx.state.t = 0;
      for (const r of tethers(ctx)) {
        const to = live(r.focal) ?? ctx.target;
        if (to && r.now > 0) ctx.damage(to, r.now * dt, { cause: 'link' });
      }
    },
  },
});

/** arc+beam.snapLine: "A tether at full Lock (after {beam.lockTime}) snaps: {arc+beam.snap} of the tower's damage to
 *  both ends at once, and both are stunned for {arc+beam.snapStun}." The snap is stored energy released (cause 'discharge'); the
 *  tether ends with it. */
export const snapLine = defineMechanic({
  id: 'arc+beam.snapLine',
  makes: 'discharge',
  hooks: {
    tick(ctx) {
      for (const r of tethers(ctx)) {
        if (lockOf(ctx, r.link) < 1) continue;
        const amount = ctx.s.damage * ctx.stat('arc+beam.snap') / 100;
        for (const end of [r.a.e, r.b.e]) { ctx.damage(end, amount, { cause: 'discharge' }); ctx.stun(end, ctx.stat('arc+beam.snapStun')); }
        ctx.show(r.a.e.x, r.a.e.y, 0, r.b.e.x, r.b.e.y, r.b.e);
        r.link.end();
      }
    },
  },
});

/* ================================ arc+gunner: Storm Volley ================================ */


interface Volley { last: number; stacks: number; held: number; heldUntil: number }
const volleys = perTower<Volley>(() => ({ last: -1, stacks: 0, held: 0, heldUntil: 0 }));
function stacksNow(v: Volley, time: number): number { return Math.max(v.stacks, time < v.heldUntil ? v.held : 0); }

/** arc+gunner.volley: "Each bolt on the same enemy as the last adds +{arc+gunner.stackShare} points of jump damage,
 *  up to {arc+gunner.stackMax} times; stacks are kept {arc+gunner.stackHold} after a switch. Every bolt counts as a
 *  hit for the Gunner mastery (every {gunner.nth} hits)." Reading of "kept after a switch": on a switch the stacks
 *  reached so far still count for stackHold seconds while a new row builds on the new enemy (the higher of the two
 *  counts). The bolt is the tower's attack, so the Gunner mastery's counter (gunner.count) counts it by itself. */
export const volley = defineMechanic({
  id: 'arc+gunner.volley',
  hooks: {
    fire(ctx, shot) {
      const v = volleys(ctx.tower);
      const id = shot.target ? shot.target.id : -1;
      const max = ctx.stat('arc+gunner.stackMax');
      if (v.last === id || (ctx.has('arc+gunner.scatter') && v.last !== -1)) v.stacks = Math.min(max, v.stacks + 1);
      else if (v.last !== -1) {
        v.held = stacksNow(v, ctx.time);
        v.heldUntil = ctx.time + ctx.stat('arc+gunner.stackHold');
        v.stacks = 0;
      }
      v.last = id;
    },
    chain(ctx, spec) {
      if (spec.name !== CHAIN_BOLT) return;
      spec.share += Math.min(ctx.stat('arc+gunner.stackMax'), stacksNow(volleys(ctx.tower), ctx.time)) * ctx.stat('arc+gunner.stackShare') / 100;
    },
  },
});

/** arc+gunner.spray (Spark Spray): "Every {gunner.nth}th bolt forks at every jump; when that bolt is a hammer, the
 *  next one does." Every nth bolt the tower fires (its own count of bolts, with the Gunner mastery's {gunner.nth}). */
export const spray = defineMechanic<{ n: number }>({
  id: 'arc+gunner.spray',
  orders: { fire: 1 },                         // after Hammer Bolt, which flags its bolt first
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      const nth = ctx.stat('gunner.nth');
      if (!(nth >= 1) || ++ctx.state.n < nth) return;
      // a hammer bolt keeps its own shape: the spray passes to the next bolt (both count every bolt alike)
      if (ctx.flagged(shot, HAMMER)) { ctx.state.n = nth - 1; return; }
      ctx.state.n = 0;
      ctx.flag(shot, SPRAY);
    },
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT && ctx.flagged(spec.shot, SPRAY)) spec.fork = 1; },
  },
});

/** arc+gunner.hammer (Hammer Bolt): "Every {gunner.nth}th bolt is a hammer: {arc+gunner.hammerMult} damage, scaled
 *  by the repeat damage ({gunner.countPower}), and {arc+gunner.hammerJumps} more jumps." */
export const hammer = defineMechanic<{ n: number }>({
  id: 'arc+gunner.hammer',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      const nth = ctx.stat('gunner.nth');
      if (!(nth >= 1) || ++ctx.state.n < nth) return;
      ctx.state.n = 0;
      shot.damage *= ctx.stat('arc+gunner.hammerMult') * ctx.stat('gunner.countPower') / 100;
      shot.look = 'arc+gunner.hammer';
      ctx.flag(shot, HAMMER);
    },
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT && ctx.flagged(spec.shot, HAMMER)) spec.jumps += ctx.stat('arc+gunner.hammerJumps'); },
  },
});

/** arc+gunner.scatter (Scatter Volley): "Each shot is a volley: besides the bolt at the target, {arc+gunner.scatter}
 *  more bolts strike other enemies in range, each with {arc+gunner.scatterShare} of the damage, and each starts its
 *  own chain. Stacks count every bolt." The extra bolts are repeats of the attack (cause 'repeat': they chain, count
 *  for Storm Volley's stacks and the hit counter; by rule 2 they never scatter again) at the enemies in range the
 *  tower's targeting mode ranks next after its target. With fewer enemies in range, fewer extra bolts. The stack
 *  rule is in Storm Volley ({arc+gunner.stackShare} per stack, {arc+gunner.stackMax} at most). */
export const scatter = defineMechanic({
  id: 'arc+gunner.scatter',
  makes: 'repeat',
  hooks: {
    fire(ctx, shot) {
      const n = Math.floor(ctx.stat('arc+gunner.scatter'));
      const tgt = shot.target;
      if (!(n >= 1) || !tgt) return;
      const mode = ctx.tower.targeting;
      const score = (e: Foe) => mode === 'first' ? e.d : mode === 'last' ? -e.d : mode === 'strong' ? e.hp + e.shield : -Math.hypot(e.x - ctx.tower.x, e.y - ctx.tower.y);
      const list = ctx.inRange().filter((e) => e.id !== tgt.id).sort((p, q) => score(q) - score(p));
      const share = ctx.stat('arc+gunner.scatterShare') / 100;
      for (let k = 0; k < Math.min(n, list.length); k++) ctx.repeat({ target: list[k], damage: share, look: 'arc+gunner.scatter' });
    },
  },
});

/* ================================ arc+missile: Seeker Sparks ================================ */

const SEEKER = shotFlag('arc+missile.seek');
const HUNTER = shotFlag('arc+missile.hunterSwarm');

/** Up to n enemies within `reach` of (x, y), not in `skip`: the nearest first, the strongest first with Target
 *  Priority. */
function pickTargets(ctx: Ctx<any>, x: number, y: number, reach: number, n: number, skip: readonly number[]): Foe[] {
  const strong = ctx.has('arc+missile.priority');
  const list = ctx.near(x, y, reach).filter((e) => !skip.includes(e.id));
  list.sort((p, q) => strong ? (q.hp + q.shield) - (p.hp + p.shield) : Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
  return list.slice(0, Math.max(0, n));
}

/** arc+missile.seek: "Jumps that find no enemy within jump range become homing sparks that reach
 *  {missile.seekReach}, each with {missile.carryDamage} of a jump's damage." The bolt's leftover jumps
 *  (ChainEnd.left) fly from the chain's last enemy at distinct enemies within reach that the chain did not hit;
 *  a jump's damage = the share the next jump would have had. With Pursuit Lock the leftovers turn back instead. */
export const seek = defineMechanic<{ seen: number[]; share: number; growth: number }>({
  id: 'arc+missile.seek',
  makes: 'projectile',
  state: () => ({ seen: [], share: 0, growth: 0 }),
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== CHAIN_BOLT) return;
      const st = ctx.state;
      st.seen.length = 0;
      if (spec.origin) st.seen.push(spec.origin.id);
      st.share = spec.share; st.growth = spec.growth;
    },
    jump(ctx, j) { if (j.name === CHAIN_BOLT) ctx.state.seen.push(j.to.id); },
    chainEnd(ctx, end) {
      if (end.name !== CHAIN_BOLT || end.left < 1 || ctx.has('arc+missile.lock')) return;
      const st = ctx.state;
      const dmg = end.amount * Math.max(0, st.share + st.growth * end.jumps) * ctx.stat('missile.carryDamage') / 100;
      const from = end.last;
      for (const e of pickTargets(ctx, from.x, from.y, units(ctx.stat('missile.seekReach')), end.left, st.seen)) {
        // sparks fly for real (they hit what they cross): they leave from the edge of the enemy they spring from
        const d = Math.max(1e-6, Math.hypot(e.x - from.x, e.y - from.y)), off = Math.min(d / 2, from.r + 0.25);
        const x = from.x + (e.x - from.x) / d * off, y = from.y + (e.y - from.y) / d * off;
        ctx.launch({ kind: 'spark', look: 'arc+missile.seek', x, y, target: e, damage: dmg, homing: true, flags: [SEEKER] });
      }
    },
  },
});

/** arc+missile.priority (Target Priority): "Jumps and sparks pick the enemy with the most health in reach instead of
 *  the nearest." The bolt's chains (ChainSpec.pick) and both kinds of sparks (pickTargets). */
export const priority = defineMechanic({
  id: 'arc+missile.priority',
  hooks: {
    chain(_ctx, spec) { if (spec.name === CHAIN_BOLT) spec.pick = 'strong'; },
  },
});

/** arc+missile.warhead (Warhead Sparks): "A spark explodes where it lands: {arc+missile.sparkBlast} of its damage to
 *  enemies within {arc+missile.sparkRadius}." Seeker and Hunter sparks. */
export const warhead = defineMechanic({
  id: 'arc+missile.warhead',
  makes: 'explosion',
  listens: ['projectile'],
  hooks: {
    land(ctx, l) {
      if (!ctx.flagged(l.shot, SEEKER) && !ctx.flagged(l.shot, HUNTER)) return;
      ctx.explode(l.x, l.y, units(ctx.stat('arc+missile.sparkRadius')), l.shot.damage * ctx.stat('arc+missile.sparkBlast') / 100);
    },
  },
});

/** arc+missile.hunterSwarm: "Every bolt also launches {arc+missile.swarm} homing sparks at other enemies within
 *  {missile.seekReach}, each with {missile.carryDamage} of the hit; each starts its own chain of
 *  {arc+missile.swarmJumps} jump(s)." Sparks fly from the tower at other enemies within reach of the bolt's target;
 *  where one lands, a chain (the bolt's jump range and share) leaves its enemy. It sees its own sparks land whatever
 *  it makes (the launcher always does); rule 2 keeps spark hits from launching more sparks. */
export const hunterSwarm = defineMechanic({
  id: 'arc+missile.hunterSwarm',
  makes: 'projectile',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced !== 0) return;
      const dmg = hitDamage(hit) * ctx.stat('missile.carryDamage') / 100;
      const e = hit.enemy;
      for (const o of pickTargets(ctx, e.x, e.y, units(ctx.stat('missile.seekReach')), ctx.stat('arc+missile.swarm'), [e.id])) {
        ctx.launch({ kind: 'spark', look: 'arc+missile.hunterSwarm', target: o, damage: dmg, homing: true, flags: [HUNTER] });
      }
    },
    land(ctx, l) {
      if (!ctx.flagged(l.shot, HUNTER) || !l.enemy) return;
      ctx.chain(l.enemy, {
        name: 'arc+missile.hunterSwarm', cause: 'chain', amount: l.shot.damage, jumps: ctx.stat('arc+missile.swarmJumps'),
        range: units(ctx.stat('arc.chainRange')), share: ctx.stat('arc.chainShare') / 100,
        pick: ctx.has('arc+missile.priority') ? 'strong' : 'near',
      });
    },
  },
});

/** arc+missile.relentless (Relentless Bolt): "The chain ignores jump range: every jump hunts the nearest enemy not
 *  yet hit, anywhere within {missile.seekReach}; the jumps follow one another every {arc+missile.huntDelay}." The
 *  bolt's chains reach {missile.seekReach}, and after each jump the rest of the chain waits {arc+missile.huntDelay}
 *  (ChainSpec.delay: the core runs it from the enemy reached; the first jump leaves at once). */
export const relentless = defineMechanic({
  id: 'arc+missile.relentless',
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== CHAIN_BOLT) return;
      spec.range = Math.max(spec.range, units(ctx.stat('missile.seekReach')));
      spec.delay = Math.max(spec.delay ?? 0, ctx.stat('arc+missile.huntDelay'));
    },
  },
});

/** arc+missile.lock (Pursuit Lock): "Jumps with no new enemy to reach turn back and strike the bolt's first target,
 *  at full jump damage." Each leftover jump of a bolt chain: a strike from the last enemy to the first, with the
 *  jump share ({arc.chainShare}) of the hit. */
export const pursuitLock = defineMechanic({
  id: 'arc+missile.lock',
  makes: 'chain',
  again: 1,                                    // the bolt's own chain runs at depth 1; chains made by effects do not turn back
  hooks: {
    chainEnd(ctx, end) {
      if (end.name !== CHAIN_BOLT || end.left < 1 || !end.first.alive) return;
      const dmg = end.amount * ctx.stat('arc.chainShare') / 100;
      for (let k = 0; k < end.left; k++) ctx.zap(end.x ?? end.last.x, end.y ?? end.last.y, end.first, dmg);
    },
  },
});

/* ================================ arc+railgun: Lancing Arc ================================ */

/** arc+railgun.lance: "Every jump pierces up to {railgun.passes} enemies on its line, each taking the jump's damage
 *  less {railgun.passLoss}." Every chain of the tower (the core's ChainSpec pierce along each jump's segment). */
export const lance = defineMechanic({
  id: 'arc+railgun.lance',
  hooks: {
    chain(ctx, spec) {
      spec.pierce = Math.max(spec.pierce, ctx.stat('railgun.passes'));
      spec.pierceLoss = ctx.stat('railgun.passLoss') / 100;
    },
  },
});

/** arc+railgun.overshoot: "The bolt pierces its first target and up to {railgun.passes} more enemies on that line,
 *  losing {railgun.passLoss} per enemy, before the chain starts." The bolt becomes an instant line through its
 *  target (the core's 'line' delivery); the chain leaves the first enemy it hit. */
export const overshoot = defineMechanic({
  id: 'arc+railgun.overshoot',
  order: 1,
  hooks: {
    fire(ctx, shot) {
      if (ctx.has('arc+railgun.breachBolt')) return;
      shot.delivery = 'line';
      shot.pierce = ctx.stat('railgun.passes');
      shot.pierceLoss = ctx.stat('railgun.passLoss') / 100;
    },
  },
});

/** arc+railgun.lanceChain (Lance Chain): "Jumps reach twice as far, and lances lose no damage." Both are the
 *  keystone's mods (arc.chainRange x2, railgun.passLoss x0); this mechanic makes sure no lance loses damage
 *  whatever else changed the chain. */
export const lanceChain = defineMechanic({
  id: 'arc+railgun.lanceChain',
  order: 1,
  hooks: {
    chain(_ctx, spec) { spec.pierceLoss = 0; },
  },
});

/** arc+railgun.breachBolt: "The bolt pierces every enemy in a line up to the tower's range; the chain starts from
 *  the last enemy pierced." An instant line with no pierce limit of its own (the core's cap holds) and, reading
 *  the text, no loss along the line; arc.chain starts the chain from the landing. */
export const breachBolt = defineMechanic({
  id: 'arc+railgun.breachBolt',
  order: 1,
  hooks: {
    fire(_ctx, shot) {
      shot.delivery = 'line';
      shot.pierce = Infinity;
      shot.pierceLoss = 0;
    },
  },
});

export const PAIRS = [
  cascade, demolition, finalCharge, loop,
  tether, focusedLinks, web, focal, snapLine,
  volley, spray, hammer, scatter,
  seek, priority, warhead, hunterSwarm, relentless, pursuitLock,
  lance, overshoot, lanceChain, breachBolt,
];
