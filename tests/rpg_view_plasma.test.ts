// The board's colours for Plasma (src/rpg/view/palette.ts): the pure part of the renderer that can be checked
// without a canvas. The gun's own effects are the artist's rose-pink; what it lends as a second weapon is purple,
// as for every gun; a pairing's effect keeps the shape of the gun it borrows.
import { describe, expect, test } from 'bun:test';
import { WEAPON_IDS } from '../src/rpg/contract';
import { styleOf, TINT_LIST, TINTS, WEAPON_TINT } from '../src/rpg/view/palette';

describe('Plasma on the board: colours', () => {
  test('every gun has its own tint, each with its own baked glow; Plasma is the rose-pink #FF3A8C', () => {
    expect(WEAPON_TINT.plasma.main.toUpperCase()).toBe('#FF3A8C');
    const used = new Set(WEAPON_IDS.map((w) => WEAPON_TINT[w].g));
    expect(used.size).toBe(WEAPON_IDS.length);
    // the glow index is the tint's place in the baked sprites, and the particles keep a 32-bit mask of tints
    TINT_LIST.forEach((t, i) => expect(t.g).toBe(i));
    expect(TINT_LIST.length).toBeLessThanOrEqual(32);
  });

  test("Plasma's own shots, fields and blasts are rose; lent ones are purple; keystones gold", () => {
    for (const look of ['plasma.shot', 'plasma.lance', 'plasma.orb', 'plasma.fanShot', 'plasma.field', 'plasma.shieldBlast', '']) {
      const st = styleOf(look, 'plasma', 'primary');
      expect(st.tint).toBe(TINTS.plasma);
      expect(st.w).toBe('plasma');
    }
    // a gun with Plasma as its second weapon: its plasma fields and rounds are purple, shaped as Plasma
    const lent = styleOf('plasma.lend', 'cannon', 'secondary');
    expect(lent.tint).toBe(TINTS.purple);
    expect(lent.w).toBe('plasma');
    const round = styleOf('gunner+plasma.round', 'gunner', 'secondary');
    expect(round.tint).toBe(TINTS.purple);
    expect(round.tint2).toBe(TINTS.plasma);
    expect(round.w).toBe('plasma');
    // Plasma with another gun as its second weapon: that gun's kind of effect, in purple
    const charged = styleOf('plasma+arc.live', 'plasma', 'secondary');
    expect(charged.tint).toBe(TINTS.purple);
    expect(charged.w).toBe('arc');
    expect(styleOf('plasma.lance', 'plasma', 'keystone').tint).toBe(TINTS.gold);
  });
});
