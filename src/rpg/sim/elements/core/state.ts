// The elemental state of one enemy: one bounded state per element (meter, stacks, time left) and at most
// ELEMENT_LIMITS.contributions contributions by tower per element. Typed arrays, made once per pooled enemy object the
// first time an element touches it, cleared when the object is reused. No object per hit. Owner: CORE.
//
// THE STACKING, REFRESH AND OWNERSHIP RULES (decision 7; tested in tests/rpg_elements_core.test.ts):
// 1. One meter per element per enemy, shared by every tower: build-up adds to it, up to the highest `max` of the
//    towers that applied it (never above ELEMENT_LIMITS.meterMax).
// 2. Refresh: every application sets the status to last at least `seconds` (the applying tower's stat) from now;
//    the status ends when the last contribution's time runs out or the meter falls to 0 (then 'expire' runs).
// 3. Contributions: each tower that applied the element keeps ONE contribution (its potency, the mechanics it had
//    unlocked, the depth of its build-up, its own time, its part of the meter). The same tower applying again
//    renews its own contribution (latest potency and mechanics, longest time, shallowest depth). A new tower takes a
//    free place, else replaces the weakest contribution if it is stronger (by potency); else its build-up still
//    fills the meter but it owns nothing of it.
// 4. Ownership: damage over time is split by the contributions' parts of the meter, each part at its own potency
//    and credited to its own tower. A trigger on the enemy (threshold, death, tick, expire, shield broken) runs
//    once per mechanic, for the strongest contribution that has that mechanic unlocked: ordinary poison never gains
//    a mechanic another tower unlocked.
// 5. Consuming takes from the meter; every contribution keeps its share of what is left.
import { ELEMENT_IDS } from '../../../contract';
import { ELEMENT_LIMITS } from '../../rules';

export const NE = ELEMENT_IDS.length;
export const NC = ELEMENT_LIMITS.contributions;
/** Cooldown slots per element: 0..7 for ctx.readyOn, 8..15 for abilities with a cooldown. */
export const CD_SLOTS = 16;

export class ElemState {
  /** Bit k set while element k's status is on. */
  mask = 0;
  /** Threshold triggers queued (bit k), so that one enemy is queued once per element. */
  pending = 0;
  readonly meter = new Float64Array(NE);
  /** meter / cap, for the views (EnemyView.elementFill). */
  readonly fill = new Float32Array(NE);
  readonly stacks = new Float64Array(NE);
  readonly cap = new Float64Array(NE);
  readonly until = new Float64Array(NE);
  /** The lowest threshold among the contributions that have a threshold ability (0 = none). */
  readonly thr = new Float64Array(NE);
  readonly thrAt = new Float64Array(NE);
  /** The last attack (root) that applied element k and how much it applied (one attack, one application). */
  readonly lastRoot = new Float64Array(NE);
  readonly lastAmt = new Float64Array(NE);
  readonly spreadAt = new Float64Array(NE);
  /** Zone overlap: the window's start and how many zones of element k counted on this enemy in it. */
  readonly zoneWin = new Float64Array(NE);
  readonly zoneCnt = new Uint8Array(NE);
  // contributions, element k at k * NC + i
  readonly cTower = new Int32Array(NE * NC).fill(-1);
  readonly cPot = new Float64Array(NE * NC);
  readonly cMask = new Int32Array(NE * NC);
  readonly cDepth = new Int8Array(NE * NC);
  readonly cUntil = new Float64Array(NE * NC);
  readonly cAmt = new Float64Array(NE * NC);
  readonly cThr = new Float64Array(NE * NC);
  /** The share of the applying hits' damage that LANDED (after armour and the shield multiplier), averaged by the
   *  build-up each brought: the element's damage for this contribution is sized by it (rule B, ELEMENTS_BUILD.md). */
  readonly cLand = new Float64Array(NE * NC);
  readonly cd = new Float64Array(NE * CD_SLOTS);
  /** A second counter per element (ctx.tally), beside the stacks. */
  readonly tally = new Float64Array(NE);
  /** A value per contribution (ctx.own / addOwn / takeOwn): what one tower keeps on this enemy for itself. */
  readonly cVal = new Float64Array(NE * NC);
  // statuses beyond the meters
  frozenUntil = 0;
  freezeImmune = 0;
  /** Pull: tiles moved in its life, the order being carried out (towards lane distance pullTo, `pullLeft` tiles
   *  more, at `pullSpeed` tiles a second), and the anchor for the picture. */
  pullSpent = 0;
  pullTo = 0;
  pullLeft = 0;
  pullSpeed = 0;
  pullAt = -99;
  pullX = 0;
  pullY = 0;
  /** The element of the pull order being carried out (telemetry only), -1 none. */
  pullK = -1;
  healCut = 0;
  healCutUntil = 0;
  healCutBy = -1;
  regenCut = 0;
  regenCutUntil = 0;
  regenCutBy = -1;

  clear(): void {
    this.mask = 0; this.pending = 0;
    this.meter.fill(0); this.fill.fill(0); this.stacks.fill(0); this.cap.fill(0); this.until.fill(0); this.thr.fill(0);
    this.thrAt.fill(-99); this.lastRoot.fill(0); this.lastAmt.fill(0); this.spreadAt.fill(-99); this.zoneWin.fill(-99); this.zoneCnt.fill(0);
    this.cTower.fill(-1); this.cPot.fill(0); this.cMask.fill(0); this.cDepth.fill(0); this.cUntil.fill(0); this.cAmt.fill(0); this.cThr.fill(0); this.cLand.fill(1);
    this.cd.fill(-99); this.tally.fill(0); this.cVal.fill(0); this.healCutBy = -1; this.regenCutBy = -1;
    this.frozenUntil = 0; this.freezeImmune = 0;
    this.pullSpent = 0; this.pullTo = 0; this.pullLeft = 0; this.pullSpeed = 0; this.pullAt = -99; this.pullX = 0; this.pullY = 0;
    this.healCut = 0; this.healCutUntil = 0; this.regenCut = 0; this.regenCutUntil = 0;
  }
  constructor() { this.clear(); }

  /** Copies another state (a dead enemy kept past its tick). */
  copyFrom(o: ElemState): void {
    for (const key of Object.keys(this) as (keyof ElemState)[]) {
      const v = this[key] as unknown;
      if (ArrayBuffer.isView(v)) (v as Float64Array).set(o[key] as unknown as Float64Array);
      else if (typeof v === 'number') (this as unknown as Record<string, number>)[key] = o[key] as unknown as number;
    }
  }

  /** Ends element k's status (meter, stacks, contributions). */
  end(k: number): void {
    this.mask &= ~(1 << k); this.pending &= ~(1 << k);
    this.meter[k] = 0; this.fill[k] = 0; this.stacks[k] = 0; this.tally[k] = 0; this.cap[k] = 0; this.until[k] = 0; this.thr[k] = 0;
    for (let i = k * NC, n = i + NC; i < n; i++) { this.cTower[i] = -1; this.cPot[i] = 0; this.cMask[i] = 0; this.cAmt[i] = 0; this.cThr[i] = 0; this.cUntil[i] = 0; this.cDepth[i] = 0; this.cLand[i] = 1; this.cVal[i] = 0; }
  }

  /** Scales every contribution's part of element k's meter (after a consume or a decay). */
  scale(k: number, f: number): void {
    for (let i = k * NC, n = i + NC; i < n; i++) this.cAmt[i] *= f;
  }

  /** The lowest threshold among element k's contributions (0 = none). */
  lowestThr(k: number): number {
    let t = 0;
    for (let i = k * NC, n = i + NC; i < n; i++) if (this.cTower[i] >= 0 && this.cThr[i] > 0 && (t === 0 || this.cThr[i] < t)) t = this.cThr[i];
    return t;
  }
}
