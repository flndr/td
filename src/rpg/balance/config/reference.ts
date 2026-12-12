// Reference entities (the owner's brief section 5; CONFIG): the standard Grunt and the unspecialised Gunner as
// analytical baselines, read from the game's data and the game's own functions each time (so a configuration that
// is applied shows in them). They impose nothing on any other enemy or tower.
import { WEAPONS } from '../../data';
import { ENEMIES } from '../../data/enemies';
import { ARCHETYPES } from '../../data/waves';
import { newBuild, sheet } from '../../model';
import { RANGE_UNITS_PER_TILE as RANGE_TILES } from '../../contract';
import { GRUNT_SPEED, PRICE, refHit, xpBetween } from '../../sim/rules';
import { campaignWave } from '../../sim/waves/index';
import type { ReferenceEntity } from './types';

/** The standard Grunt of campaign wave `wave` (default 1): what one Grunt of that wave is in the fight. */
export function referenceGrunt(wave = 1): ReferenceEntity {
  const spec = campaignWave(wave);
  const g = ENEMIES.grunt;
  return {
    id: 'standard-grunt', label: `The standard Grunt of wave ${wave}`, at: wave,
    values: {
      health: spec.gruntHp,
      speed: g.speed * GRUNT_SPEED * spec.speedScale,
      armourHits: g.armour,
      armour: g.armour * refHit(wave),
      referenceHit: refHit(wave),
      shield: g.shield,
      repair: g.repair,
      threat: ARCHETYPES.grunt.threat,
      gate: g.gate,
      waveBudget: spec.budget,
      goldPerThreat: spec.threat > 0 ? spec.gold / spec.threat : 0,
    },
    units: {
      health: 'hit points (the wave generator: WaveSpec.gruntHp)', speed: 'tiles a second', armourHits: 'reference hits',
      armour: 'damage taken off each hit', referenceHit: "damage of a standard Gunner bullet of the wave (rules.ts refHit)",
      shield: 'share of health', repair: 'share of health a second', threat: 'threat cost (a Grunt is 1)', gate: 'gate strength lost on a leak',
      waveBudget: "the wave's threat budget", goldPerThreat: "the wave's kill gold over its threat",
    },
    source: 'src/rpg/data/enemies/grunt.ts, src/rpg/data/waves/index.ts ARCHETYPES.grunt, campaignWave(wave)',
  };
}

/** The unspecialised Gunner at `level` (default 1): no point spent, no form, no second weapon, no element; what
 *  its sheet says (the model: the same numbers the fight uses), and what it cost. */
export function referenceGunner(level = 1): ReferenceEntity {
  const s = sheet(newBuild('gunner', level));
  const st = s.stats;
  return {
    id: 'unspecialised-gunner', label: `The unspecialised Gunner at level ${level}`, at: level,
    values: {
      damage: st.damage, rate: st.rate, dps: s.lines.find((l) => l.id === 'dps')?.value ?? st.damage * st.rate,
      range: st.range, rangeTiles: st.range / RANGE_TILES, crit: st.crit, critMult: st.critMult,
      armourPen: st.armourPen ?? 0, shieldMult: st.shieldMult ?? 1, windUp: st.windUp ?? 0,
      bandMin: WEAPONS.gunner.band?.min ?? 0, bandMax: WEAPONS.gunner.band?.max ?? 0,
      pointsFree: s.pointsFree, price: PRICE.base, experience: xpBetween(1, 0, level),
    },
    units: {
      damage: 'per bullet', rate: 'shots a second', dps: 'direct damage a second (the sheet)', range: 'range units', rangeTiles: 'tiles',
      crit: '% chance', critMult: 'x', armourPen: 'share of armour ignored', shieldMult: 'x against shields', windUp: 's',
      bandMin: 'shots a second (rhythm band)', bandMax: 'shots a second (rhythm band)', pointsFree: 'skill points not spent',
      price: 'gold for the first tower on the board', experience: 'experience from level 1',
    },
    source: 'src/rpg/data/weapons/gunner.ts through the model (src/rpg/model.ts sheet)',
  };
}

/** Both reference entities. */
export const referenceEntities = (wave = 1, level = 1): ReferenceEntity[] => [referenceGrunt(wave), referenceGunner(level)];
