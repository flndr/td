// Plasma's own tree (p:plasma): the plain shot with Disrupted, the fields of the Spread lane and the Plasma Field,
// and the mechanics of the three forms (Plasma Lance, Plasma Field, Plasma Storm) and their upgrades. Numbers only
// from the sheet (ctx.stat); distances are range units converted with units().
import type { Ctx, Hit, Shot } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { SUNDER } from '../railgun/shared';
import { disruptSeconds, isAttack, layField, marks, payFields, pct, rangeTiles } from './shared';

/** A hit of a Plasma shot: the attack (and its repeats) or a shot of a Storm fan. */
function shotHit(ctx: Ctx<any>, hit: Hit): boolean {
  return isAttack(hit.shot) || ctx.flagged(hit.shot, marks().FAN);
}

/** Per-hit memory of the shield before the hit (preHit and hit run back to back for one hit). */
interface Pre { shield: number }
/** True when this hit broke the shield it met (it had one before, it has none now). */
const broke = (pre: Pre, hit: Hit): boolean => pre.shield > 0 && hit.enemy.shield <= 0;

/** plasma.shot (the root): "Shots fly at {plasma.speed} to where the target will be and strike only it; shields
 *  take {shieldMult} damage from them. A shot that breaks a shield leaves the enemy Disrupted: its shield cannot
 *  regrow for {plasma.disrupt}, whoever hits it next."
 *  The flight and the lead are the core's 'projectile' delivery (aimed: before its first hit it can only hit its
 *  target, and it misses a target that turns or speeds up); this sets the speed and the look. The shield multiplier
 *  is the sheet's (the core applies the tower's shieldMult to every hit). Disrupted: the hit of a shot (the attack,
 *  a repeat, a fan shot) that takes the shield from above 0 to 0 calls ctx.disrupt for disruptSeconds; the shards
 *  are an 'effect' event of this mechanic (of plasma.lance on a Lance). Every Plasma tower pays its fields here. */
export const shot = defineMechanic<Pre>({
  id: 'plasma.shot',
  listens: ['attack', 'repeat', 'projectile'],
  state: () => ({ shield: 0 }),
  hooks: {
    tick(ctx) { payFields(ctx); },
    fire(ctx, s) {
      if (!isAttack(s)) return;
      s.speed = units(ctx.stat('plasma.speed'));
      if (!s.look) s.look = 'plasma.shot';
    },
    preHit(ctx, hit) { ctx.state.shield = shotHit(ctx, hit) ? hit.enemy.shield : 0; },
    hit(ctx, hit) {
      if (!shotHit(ctx, hit) || !broke(ctx.state, hit)) return;
      ctx.disrupt!(hit.enemy, disruptSeconds(ctx, hit.shot));
      if (!ctx.has('plasma.lance')) ctx.show(hit.enemy.x, hit.enemy.y, hit.enemy.r, undefined, undefined, hit.enemy);
    },
  },
});

/** plasma.field (the Spread lane; the Plasma Field form): "Each attack leaves a field of plasma of radius
 *  {plasma.fieldRadius} under its target for {plasma.fieldTime}: every enemy in it takes {plasma.fieldDamage} of the
 *  shot's damage a second. A tower's fields do not add up on one enemy ..." Where an attack's shot ends its flight
 *  (on the enemy it hit, or where a missed or orphaned shot or orb comes down), a field of fieldDamage % of the
 *  shot's damage a second; paid by plasma.shot under the stacking rule (./shared.ts payFields). One field per shot of
 *  the attack (a salvo's shots each leave one); a Storm's side shots leave none. */
export const field = defineMechanic({
  id: 'plasma.field',
  hooks: {
    land(ctx, l) {
      if (!isAttack(l.shot) || ctx.flagged(l.shot, marks().FAN)) return;
      const share = pct(ctx.stat('plasma.fieldDamage'));
      if (!(share > 0)) return;
      const at = l.enemy ?? null;
      layField(ctx, {
        x: at ? at.x : l.x, y: at ? at.y : l.y, r: units(ctx.stat('plasma.fieldRadius')),
        seconds: ctx.stat('plasma.fieldTime'), dps: l.shot.damage * share, name: 'plasma.field',
      });
    },
  },
});

/** plasma.lance (Plasma Lance): "One heavy shot at a time, slower in flight ({plasma.speed}); shields take
 *  {shieldMult}, and a shield it breaks stays down {plasma.disrupt}." The numbers are the form's mods (x4.6 damage,
 *  x0.5625 rate, shieldMult +0.5 to the cap of 3, disrupt +2, speed x0.71); this gives the shot its look and keeps the
 *  tower's `charge` meter (progress to the next heavy shot: the muzzle's gathering glow), and makes the shards when
 *  a heavy shot breaks a shield (Disrupted itself is plasma.shot's). */
export const lance = defineMechanic<{ last: number; pre: number }>({
  id: 'plasma.lance',
  state: () => ({ last: -1, pre: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      const f = ctx.target && st.last >= 0 ? Math.min(1, (ctx.time - st.last) * Math.max(0.1, ctx.stat('rate'))) : 0;
      ctx.meter('charge', f);
    },
    fire(ctx, s) {
      if (!isAttack(s)) return;
      s.look = 'plasma.lance';
      s.size = Math.max(s.size, 1.6);
      ctx.state.last = ctx.time;
    },
    preHit(ctx, hit) { ctx.state.pre = isAttack(hit.shot) ? hit.enemy.shield : 0; },
    hit(ctx, hit) {
      if (!isAttack(hit.shot) || !(ctx.state.pre > 0) || hit.enemy.shield > 0) return;
      ctx.show(hit.enemy.x, hit.enemy.y, hit.enemy.r, undefined, undefined, hit.enemy);
    },
    off(ctx) { ctx.meter('charge', 0); },
  },
});

/** plasma.orb (Plasma Field): "The gun lobs a slow orb ({plasma.speed}) to where the target will be; it hits the
 *  enemy it lands on and splashes into a field where it lands, even if its target has hidden or died."
 *  The orb flies at {plasma.speed} (3 tiles a second) to the led point, as the core's aimed shot: it hits its target
 *  if the target is still where it was led to, and otherwise comes down at that point. Its arc is drawn (kind
 *  'shell', look 'plasma.orb'); the field is plasma.field's, laid wherever the orb ends. */
export const orb = defineMechanic({
  id: 'plasma.orb',
  hooks: {
    fire(ctx, s) {
      if (!isAttack(s)) return;
      s.kind = 'shell';
      s.look = 'plasma.orb';
    },
  },
});

/** plasma.fanShot (Plasma Storm): "Every attack is a fan of {plasma.fan} shots spread over {plasma.fanAngle}; each
 *  strikes the first enemy in its way and blasts the enemies within {plasma.blastRadius} of it for {plasma.blast} of
 *  its damage." The attack's own shot flies at the target (led) and strikes the first enemy on its way; the others
 *  leave with it, evenly spread over the fan's width around it, as straight shots to the end of the range that
 *  strike the first enemy they cross (cause 'projectile': a second projectile for the elements). Each shot that
 *  strikes an enemy blasts the others around it (cause 'explosion'). */
export const fanShot = defineMechanic({
  id: 'plasma.fanShot',
  makes: 'projectile',
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    fire(ctx, s) {
      if (!isAttack(s)) return;
      s.sweep = true;
      s.look = 'plasma.fanShot';
      const n = Math.floor(ctx.stat('plasma.fan'));
      if (n <= 1 || !s.target) return;
      const width = ctx.stat('plasma.fanAngle') * Math.PI / 180;
      const t = ctx.tower;
      const base = Math.atan2(s.ty - t.y, s.tx - t.x);
      const reach = rangeTiles(ctx);
      const step = n > 1 ? width / (n - 1) : 0;
      // the n directions -width/2 .. +width/2; the one nearest the middle is the attack's own shot
      const mid = Math.round((n - 1) / 2);
      for (let i = 0; i < n; i++) {
        if (i === mid) continue;
        const a = base - width / 2 + i * step;
        ctx.launch({
          kind: 'bullet', look: 'plasma.fanShot', delivery: 'projectile', cause: 'projectile',
          tx: t.x + Math.cos(a) * reach, ty: t.y + Math.sin(a) * reach,
          damage: s.damage, speed: s.speed || units(ctx.stat('plasma.speed')), sweep: true, crit: 'roll', flags: [marks().FAN], flagsFrom: s,
        });
      }
    },
    land(ctx, l) {
      if (!l.enemy || !(isAttack(l.shot) || ctx.flagged(l.shot, marks().FAN))) return;
      fanBlast(ctx, l.shot, l.x, l.y, l.enemy);
    },
  },
});

function fanBlast(ctx: Ctx<any>, s: Shot, x: number, y: number, enemy: import('../../contract').Foe): void {
  const amount = s.damage * pct(ctx.stat('plasma.blast'));
  const r = units(ctx.stat('plasma.blastRadius'));
  if (amount > 0 && r > 0) ctx.explode(x, y, r, amount, { exclude: enemy, cause: 'explosion', name: 'plasma.fanShot' });
}

/** plasma.melt (Melting Point): "Lance shots strip {plasma.melt} of their target's armour for {plasma.meltTime},
 *  against every tower." The Railgun's armour strip reused: one shared shred on the enemy (railgun.sunder's tag, the
 *  strongest kept, under the core's cap on armour removed), set by every heavy shot that hits. */
export const melt = defineMechanic({
  id: 'plasma.melt',
  hooks: {
    hit(ctx, hit) {
      if (!isAttack(hit.shot) || !hit.enemy.alive) return;
      const v = Math.max(pct(ctx.stat('plasma.melt')), ctx.tag(hit.enemy, SUNDER));
      if (v > 0) ctx.setTag(hit.enemy, SUNDER, v, ctx.stat('plasma.meltTime'));
    },
  },
});

/** plasma.shieldBlast (Shield Blast): "A shield the lance breaks blasts: {plasma.shieldBlast} of the full shield's
 *  size to every other enemy within {plasma.shieldBlastRadius}." On the heavy shot's hit that breaks a shield: an
 *  explosion at the enemy of shieldBlast % of its full shield (EnemyView.maxShield), sparing the enemy itself. */
export const shieldBlast = defineMechanic<Pre>({
  id: 'plasma.shieldBlast',
  makes: 'explosion',
  state: () => ({ shield: 0 }),
  hooks: {
    preHit(ctx, hit) { ctx.state.shield = isAttack(hit.shot) ? hit.enemy.shield : 0; },
    hit(ctx, hit) {
      if (!isAttack(hit.shot) || !broke(ctx.state, hit)) return;
      const e = hit.enemy;
      const amount = e.maxShield * pct(ctx.stat('plasma.shieldBlast'));
      if (amount > 0) ctx.explode(e.x, e.y, units(ctx.stat('plasma.shieldBlastRadius')), amount, { exclude: e, name: 'plasma.shieldBlast' });
    },
  },
});

/** plasma.cling (Clinging Plasma): "Enemies that leave a field keep taking its damage for {plasma.cling}." Paid in
 *  ./shared.ts payFields: every enemy a field of the tower pays carries the field's damage a second for
 *  {plasma.cling}; one that stands in none of the tower's fields keeps taking it (cause 'dot', the Beam's Scorch in
 *  kind) until that runs out. Inside a field it takes only the field (never both). */
export const cling = defineMechanic({
  id: 'plasma.cling',
  hooks: {},
});

export const PRIMARY = [shot, field, lance, orb, fanShot, melt, shieldBlast, cling];
