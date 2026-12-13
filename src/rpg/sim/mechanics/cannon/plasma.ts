// cannon+plasma, Plasma Shells; synergies Crater Field and Molten Core. Builds on the Plasma mastery's lent field
// (owned by the Plasma implementer: mechanics/plasma/shared.ts lendField: {plasma.lendShare} of the hit a second for
// {plasma.lendTime}, x{plasma.lendShield} against shields, the stacking rule, paid by plasma.lend as the second
// weapon's damage) and on this folder's blast (shared.ts landBlast: where a shell comes down, its radius and its
// damage). Nothing of the field is written here: this pairing decides which hits leave one (every shell's blast) and
// how wide. Owner: PAIRS-A.
import { defineMechanic } from '../../registry';
import { lendField } from '../plasma/shared';
import { landBlast, pct } from './shared';

/**
 * Plasma Shells (gateway): "Every blast leaves a plasma field in its crater for {plasma.lendTime},
 * {cannon+plasma.width} as wide as the blast ({cannon.blastRadius}): every enemy in it takes {plasma.lendShare} of
 * the shell a second, {plasma.lendShield} against shields."
 * Every blast of the tower's shells (landBlast: wherever a shell of its attack comes down, a guided or flying-on
 * shell at each enemy it reaches; bomblets are not shells), centred where the blast is (Breaching Charge's thrown
 * blast included), radius the blast's ({cannon.blastRadius}, a hammer shell's wider) x width. "The shell" is the
 * shell's damage (Blast.shell: what the blast and the bomblets take their share of). Every blast leaves a field, so
 * the lent field's "one every {plasma.lendGuard}" guard does not apply (lendField free). Crater Field is numbers only
 * (3 s, 50% wider).
 * Molten Core (cannon+plasma.molten, a switch read here): a shell that lands on a living enemy (Landing.enemy: the
 * target, if still within its hit radius) leaves its field riding on that enemy for {cannon+plasma.coreTime} at
 * {cannon+plasma.coreStrength} the strength, the same width; on empty ground, or once its enemy died of the shell,
 * the crater field as above.
 */
export const crater = defineMechanic({
  id: 'cannon+plasma.crater',
  hooks: {
    land(ctx, l) {
      const b = landBlast(ctx, l);
      if (!b || !(b.shell > 0)) return;
      const r = b.r * pct(ctx.stat('cannon+plasma.width'));
      const e = b.enemy;
      if (ctx.has('cannon+plasma.molten') && e && e.alive) {
        lendField(ctx, e.x, e.y, b.shell, {
          r, free: true, follow: e, name: 'cannon+plasma.molten',
          seconds: ctx.stat('cannon+plasma.coreTime'), share: ctx.stat('cannon+plasma.coreStrength'),
        });
      } else lendField(ctx, b.x, b.y, b.shell, { r, free: true, name: 'cannon+plasma.crater' });
    },
  },
});

/** Molten Core: "A shell that lands on an enemy leaves its plasma on it instead of in the crater: the field rides on
 *  that enemy for {cannon+plasma.coreTime} at {cannon+plasma.coreStrength} strength. A shell that lands on empty
 *  ground leaves its crater field." Laid by Plasma Shells above (it knows the blast); a switch, no hook of its own. */
export const molten = defineMechanic({ id: 'cannon+plasma.molten', hooks: {} });

export const PLASMA = [crater, molten];
