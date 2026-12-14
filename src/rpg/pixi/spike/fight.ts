// The late fight for the Pixi spike: the game's own simulation set up as the late-fight page sets it up
// (buildLateBoard of src/rpg/dev/late.ts: 24 towers of mixed guns, wave 92, speed 2, the same seed every time),
// stepped each frame, the next wave called as soon as the fight takes a call so that the lane stays full (as
// src/rpg/live/crowd/fight.ts does). Nothing here changes the rules: the page only reads the fight.
//
// "Enemies twice / three times": extra copies of every living enemy, drawn beside it in BOTH drawings. They are
// pictures only (the fight never sees them): a wrapper hands the drawings the fight with the copies added to its
// list of enemies. With the enemies as fought, the drawings get the fight itself (no wrapper, no cost).
import { buildLateBoard, LATE_SPEED, LATE_WAVE } from '../../dev/late';
import type { EnemyView, FightEvent, FightTest } from '../../sim';

export interface LateFight {
  readonly fight: FightTest;
  /** Living enemies after the last step. */
  readonly alive: number;
  /** Waves the page sent early to keep the board full (with the fight's own command, callWave). */
  readonly called: number;
  /** Steps the fight by real seconds dt. */
  step(dt: number): void;
  readonly problems: readonly string[];
  readonly placed: number;
}

export function createLateFight(): LateFight {
  const lb = buildLateBoard();
  const fight = lb.fight;
  let called = 0, alive = 0;
  const count = (): void => { alive = 0; for (const e of fight.enemies) if (e.alive) alive++; };
  count();
  return {
    fight, problems: lb.problems, placed: lb.placed,
    get alive() { return alive; },
    get called() { return called; },
    step(dt) {
      fight.frame(dt);
      count();
      if (alive < 150 && fight.canCall && fight.wave >= LATE_WAVE) { if (fight.callWave().ok) called++; }
    },
  };
}

export { LATE_SPEED, LATE_WAVE };

/** One copy of a living enemy: every field a drawing reads, copied each frame, the place moved beside it. */
class EnemyCopy implements EnemyView {
  id = 0; alive = true; kind: EnemyView['kind'] = 'mite'; rank: EnemyView['rank'] = 'normal'; wave = 0;
  x = 0; y = 0; hx = 0; hy = 1; r = 0.13; d = 0; walk = 0;
  hp = 0; maxHp = 0; shield = 0; maxShield = 0; armor = 0; status = 0; charge = 0; lock = 0; flash = 0;
  disrupted = 0; speed = 0;
  elements = 0; elementFill: ArrayLike<number> | null = null; elementTop = -1; elementTopFill = 0;
  elementStacks: ArrayLike<number> | null = null; elementUntil: ArrayLike<number> | null = null;
  pullX = 0; pullY = 0;
  arch: EnemyView['arch'] = undefined; family: EnemyView['family'] = undefined; tier: EnemyView['tier'] = undefined;
  mods = 0; child = false; armourHits = 0; repair = 0; hidden = 0; cloakIn = Infinity; offspringLeft = -1;
  protectGives = 0; protectRadius = 0; protectGets = 0;

  copy(e: EnemyView, k: number, side: number): void {
    // beside it: across its heading, a third of a tile per copy
    const off = 0.32 * side;
    this.id = e.id + 10_000_000 * k; this.alive = e.alive; this.kind = e.kind; this.rank = e.rank; this.wave = e.wave;
    this.x = e.x - e.hy * off; this.y = e.y + e.hx * off; this.hx = e.hx; this.hy = e.hy; this.r = e.r;
    this.d = e.d - 0.01 * k; this.walk = e.walk + 0.37 * k;
    this.hp = e.hp; this.maxHp = e.maxHp; this.shield = e.shield; this.maxShield = e.maxShield; this.armor = e.armor;
    this.status = e.status; this.charge = e.charge; this.lock = e.lock; this.flash = e.flash;
    this.disrupted = e.disrupted ?? 0; this.speed = e.speed ?? 0;
    this.elements = e.elements ?? 0; this.elementFill = e.elementFill ?? null; this.elementTop = e.elementTop ?? -1;
    this.elementTopFill = e.elementTopFill ?? 0; this.elementStacks = e.elementStacks ?? null; this.elementUntil = e.elementUntil ?? null;
    this.pullX = (e.pullX ?? e.x) - e.hy * off; this.pullY = (e.pullY ?? e.y) + e.hx * off;
    this.arch = e.arch; this.family = e.family; this.tier = e.tier; this.mods = e.mods ?? 0; this.child = e.child ?? false;
    this.armourHits = e.armourHits ?? 0; this.repair = e.repair ?? 0; this.hidden = e.hidden ?? 0; this.cloakIn = e.cloakIn ?? Infinity;
    this.offspringLeft = e.offspringLeft ?? -1;
    this.protectGives = e.protectGives ?? 0; this.protectRadius = e.protectRadius ?? 0; this.protectGets = e.protectGets ?? 0;
  }
}

/** The fight as the drawings see it with copies: a Proxy that answers `enemies` (and enemy(id)) with the living
 *  enemies and their copies, everything else from the fight itself. `refresh()` once per frame after the step. */
export class Crowd {
  private list: EnemyView[] = [];
  private pool: EnemyCopy[] = [];
  private byId = new Map<number, EnemyView>();
  readonly view: FightTest;
  /** Copies per living enemy: 0, 1 or 2. */
  extra = 0;
  constructor(readonly fight: FightTest) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    this.view = new Proxy(fight, {
      get(target, key) {
        if (key === 'enemies') return self.list;
        if (key === 'enemy') return (id: number) => self.byId.get(id) ?? target.enemy(id);
        const v = Reflect.get(target, key, target) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
      },
    });
  }
  /** Rebuilds the list from the fight's enemies (every frame while copies are on). */
  refresh(): void {
    const src = this.fight.enemies;
    const L = this.list;
    L.length = 0;
    this.byId.clear();
    let p = 0;
    for (const e of src) {
      L.push(e);
      if (!e.alive) continue;
      for (let k = 1; k <= this.extra; k++) {
        let c = this.pool[p];
        if (!c) { c = new EnemyCopy(); this.pool[p] = c; }
        p++;
        c.copy(e, k, k === 1 ? 1 : -1);
        L.push(c);
        this.byId.set(c.id, c);
      }
    }
  }
}

/** Events are read by each drawing through its own reader of the fight (FightTest.subscribe). */
export type { FightEvent };
