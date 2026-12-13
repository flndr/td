// The director: turns the fight's events into sounds. Pure logic over a Backend (Web Audio in the game, a
// recorder in the tests), so everything here is testable without audio.
//
// How a full board stays readable: per frame, the events of one sound are gathered (count, mean position,
// largest size) and become at most one voice, a little louder when many came together. Each sound then passes a
// token bucket (rate, burst), a shortest gap, its own voice cap and the global voice budget. Fast fire turns into
// beds instead of voices: a spun-up Gatling is a held buzz whose level follows the Gunners' shots per second, and
// the Beam is a held hum that follows how many beams are on the board. The hot path (one event) is a switch and a
// few typed-array writes: no allocation.
import type { WeaponId } from '../contract';
import type { BuildSource, FightEvent, FightView } from '../sim/contract';
import { Rng } from './dsp';
import { ID, RAIL_WHINE_SECONDS, SHARES, SOUNDS, type SoundName } from './recipes';

/** What the director needs from the audio side. */
export interface Backend {
  /** Audio clock, seconds. */
  now(): number;
  /** Whether the sound's buffer is rendered (sounds still rendering are skipped). */
  ready(id: number): boolean;
  /** Starts a voice at `when` (audio clock), `offset` seconds into the buffer; returns how long it sounds, 0 when it
   *  did not start. pan -1..1. */
  play(id: number, variant: number, when: number, gain: number, rate: number, pan: number, offset: number): number;
  /** A held bed: BED_HUM (the Beam), BED_GATLING or BED_FIELD (plasma fields). level 0 = silent. */
  bed(which: number, level: number, rate: number, pan: number): void;
  /** Pulls the fight's sounds down by `depth` (0..1) for `hold` seconds (the gate alarm must be heard). */
  duck(depth: number, hold: number): void;
}

export const BED_HUM = 0;
export const BED_GATLING = 1;
/** The plasma fields' hum (Plasma): follows how many plasma fields lie on the board. */
export const BED_FIELD = 2;

/** Most voices sounding at once over all sounds (interface sounds and priority sounds are not held back by it). */
export const GLOBAL_VOICES = 32;
/** A voice counts against the budgets for its loud part only: tails past this many seconds are quiet. */
export const VOICE_BUSY = 0.8;
/** Minor sounds (ticks, crits, kills) give way once the global budget is this full. */
export const MINOR_SHARE = 0.7;

const K = SOUNDS.length;

/** The plain attack of each weapon (-1: the Beam is a bed, not voices). */
const WEAPON_SOUND: Record<WeaponId, number> = {
  gunner: ID.gun, cannon: ID.cannon, missile: ID.missile, railgun: ID.rail, arc: ID.arc, beam: -1,
  plasma: ID.plasma,
};

/** Plasma's shots by their look (the fire event's name): each form has its own voice. */
const PLASMA_LOOK = new Map<string, number>([
  ['plasma.shot', ID.plasma], ['plasma.lance', ID.plasmaLance], ['plasma.orb', ID.plasmaOrb], ['plasma.fanShot', ID.plasmaFan],
]);

/** A mechanic's own visual ('effect' events) by the words in its name; most effects have no sound of their own. */
const EFFECT_WORDS: readonly (readonly [RegExp, SoundName])[] = [
  [/^plasma\.(shot|lance)$/, 'disrupt'], // a shield broken by a plasma shot (Disrupted)
  [/thunder|storm|returnStroke|orbital|strike/i, 'thunder'],
  [/meltdown|demolition|detonate|criticalPressure/i, 'blastM'],
  [/spark|discharge|overload|capacitor|groundFault|spine/i, 'discharge'],
  [/shock|aftershock|deadZone|concussion|hammer|pulse|rupture/i, 'thump'],
];

export interface DirectorStats {
  /** Per sound id: events that asked for it, voices started, refused by the rate limit, refused by a voice cap. */
  readonly requested: Uint32Array;
  readonly played: Uint32Array;
  readonly limited: Uint32Array;
  readonly budget: Uint32Array;
}

export class Director {
  private readonly be: Backend;
  private readonly rng = new Rng(0xa11d10);
  // rate limiting
  private readonly tokens = new Float64Array(K);
  private readonly refill = new Float64Array(K);
  private readonly lastStart = new Float64Array(K).fill(-1e9);
  private readonly lastVariant = new Int8Array(K).fill(-1);
  // the families' shared buckets (SoundDef.share)
  private readonly shareTokens = new Float64Array(SHARES.length);
  private readonly shareRefill = new Float64Array(SHARES.length);
  // voice budget: end times of the voices of each sound, and of all
  private readonly kindOff = new Int32Array(K + 1);
  private readonly kindEnds: Float64Array;
  private readonly globalEnds = new Float64Array(GLOBAL_VOICES);
  // the frame's gathering
  private readonly cnt = new Int32Array(K);
  private readonly sumX = new Float64Array(K);
  private readonly mag = new Float64Array(K);
  private readonly rateMul = new Float64Array(K);
  private readonly gainMul = new Float64Array(K);
  private readonly touched = new Int16Array(K);
  private nTouched = 0;
  // chains: consecutive jumps of one tower rise in pitch
  private chainTower = -2;
  private chainIdx = 0;
  // the Gunners' shots per second (the Gatling bed)
  private gunShots = 0;
  private gunSumX = 0;
  private gunRate = 0;
  private gunPan = 0;
  private buzz = 0;
  // a Storm's fan: its five shots are one voice (the fan's sound has the five zips in it)
  private fanTower = -2;
  // plasma fields: the hum's level, smoothed
  private fieldLevel = 0;
  // beams: how many, and when the last one was seen
  private beams = 0;
  private beamsOff = -1e9;
  // railgun charge: per tower, the time of its last shot and its interval
  private readonly railId = new Int32Array(32).fill(-1);
  private readonly railLast = new Float64Array(32);
  private readonly railIv = new Float64Array(32);
  private readonly railX = new Float64Array(32);
  private readonly railWhined = new Uint8Array(32);
  // champions and bosses on the board (their death is bigger)
  private readonly bigIds = new Int32Array(16).fill(-1);
  private bigNext = 0;
  private cols = 10;
  private lastFrame = -1;
  private over = false;
  private now = 0;
  readonly stats: DirectorStats = {
    requested: new Uint32Array(K), played: new Uint32Array(K), limited: new Uint32Array(K), budget: new Uint32Array(K),
  };
  private readonly lookCache = new Map<string, number>();
  private readonly effectCache = new Map<string, number>();

  constructor(be: Backend) {
    this.be = be;
    let off = 0;
    for (let i = 0; i < K; i++) { this.kindOff[i] = off; off += SOUNDS[i].voices; this.tokens[i] = SOUNDS[i].burst; }
    for (let i = 0; i < SHARES.length; i++) this.shareTokens[i] = SHARES[i].burst;
    this.kindOff[K] = off;
    this.kindEnds = new Float64Array(off);
    this.resetFrame();
  }

  /** A new fight (or none): beds off, per-fight state forgotten. Rate limits and voices carry on. */
  reset(): void {
    this.chainTower = -2; this.gunRate = 0; this.gunShots = 0; this.buzz = 0; this.beams = 0;
    this.railId.fill(-1); this.bigIds.fill(-1); this.over = false; this.lastFrame = -1;
    this.be.bed(BED_HUM, 0, 1, 0);
    this.be.bed(BED_GATLING, 0, 1, 0);
    this.be.bed(BED_FIELD, 0, 1, 0);
    this.fieldLevel = 0;
    this.resetFrame();
  }

  /** One drawn frame: the events since the last frame, and the fight for what is held (beams, size). */
  frame(events: readonly FightEvent[], view: FightView | null): void {
    const now = (this.now = this.be.now());
    const dt = this.lastFrame < 0 ? 1 / 60 : Math.min(0.25, Math.max(0.001, now - this.lastFrame));
    this.lastFrame = now;
    if (view) this.cols = view.cols > 0 ? view.cols : 10;
    this.chainTower = -2; this.fanTower = -2;
    for (let i = 0; i < events.length; i++) this.event(events[i], view);
    this.holds(view, dt);
    this.rails(now);
    this.flush(now);
  }

  /** An interface sound. */
  ui(name: SoundName): void {
    const id = ID[name];
    if (id === undefined) return;
    this.now = this.be.now();
    this.stats.requested[id]++;
    this.tryPlay(id, 0, 1, 1, 1, this.now, 0);
  }

  /** Any sound by name, once (the dev page). x in tiles, -1 = centre. */
  play(name: SoundName, x = -1, rate = 1, gain = 1): boolean {
    const id = ID[name];
    if (id === undefined) return false;
    this.now = this.be.now();
    this.stats.requested[id]++;
    return this.tryPlay(id, x < 0 ? 0 : this.pan(x), 1, rate, gain, this.now, 0);
  }

  /* ---------------------------------------------------------------- events */

  private event(ev: FightEvent, view: FightView | null): void {
    switch (ev.type) {
      case 'fire': return this.fire(ev);
      case 'explosion': return this.explosion(ev);
      case 'chain': return this.chain(ev);
      case 'discharge': return this.gather(ID.discharge, ev.x, 1, 1, 1);
      case 'effect': {
        const id = this.effectSound(ev.name);
        if (id >= 0) this.gather(id, ev.x, 1, 1, 1);
        return;
      }
      case 'crit': return this.gather(ID.crit, ev.x, 1, 1, 1);
      case 'kill': return this.gather(this.isBig(ev.enemy) ? ID.bigKill : ID.kill, ev.x, 1, 1, 1);
      case 'levelUp': return this.gather(ID.levelUp, ev.x, 1, 1, 1);
      case 'train': return this.gather(ID.train, -1, 1, 1, 1);
      case 'gold': return this.gather(ID.gold, -1, 1, 1, 1);
      case 'waveStart': return this.gather(ID.waveStart, -1, 1, 1, 1);
      case 'waveClear': return this.gather(ID.waveClear, -1, 1, 1, 1);
      case 'bossSpawn': {
        const e = view ? view.enemy(ev.enemy) : null;
        this.bigIds[this.bigNext] = ev.enemy; this.bigNext = (this.bigNext + 1) & 15;
        return this.gather(e && e.rank === 'boss' ? ID.boss : ID.champion, -1, 1, 1, 1);
      }
      case 'leak': return this.gather(ID.leak, ev.x, 1, 1, 1);
      case 'gameOver': this.over = true; return this.gather(ID.gameOver, -1, 1, 1, 1);
      default: return; // hits (too many to voice: the shots and blasts carry them), statuses, tower bookkeeping
    }
  }

  private fire(ev: FightEvent): void {
    const w = ev.weapon;
    if (!w) return;
    const c = ev.cause;
    const pl = ev.name.charCodeAt(0) === 112 /* p */ ? PLASMA_LOOK.get(ev.name) : undefined;
    if (pl === ID.plasmaFan) { if (ev.tower === this.fanTower) return; this.fanTower = ev.tower; }
    const id = pl !== undefined ? pl : c === 'attack' || c === 'repeat' || !ev.name ? WEAPON_SOUND[w] : this.lookSound(ev.name, w);
    if (w === 'gunner' && (c === 'attack' || c === 'repeat')) { this.gunShots++; this.gunSumX += ev.x; }
    if (w === 'railgun' && c === 'attack') this.railFire(ev.tower, ev.x);
    if (id < 0) return;
    // the build's colour: a keystone's shot is a touch lower and heavier, a secondary's launch a touch softer
    const src: BuildSource | null | undefined = ev.source;
    const rate = src === 'keystone' ? 0.93 : 1;
    const gain = src === 'keystone' ? 1.12 : src === 'secondary' || (pl === undefined && c !== 'attack' && c !== 'repeat') ? 0.75 : 1;
    this.gather(id, ev.x, 1, rate, gain);
  }

  private explosion(ev: FightEvent): void {
    const r = ev.r > 0 ? ev.r : 0.5;
    const n = ev.name;
    let id: number;
    if (n.charCodeAt(0) === 109 /* m */ && n.startsWith('missile')) id = ID.missileBlast;
    else if (n === 'plasma.fanShot') id = ID.plasmaPop; // a Storm shot's small blast: a pop, not a shell's bang
    else id = r < 0.9 ? ID.blastS : r < 1.7 ? ID.blastM : ID.blastL;
    this.gather(id, ev.x, r, 1, ev.source === 'keystone' ? 1.1 : 1);
  }

  private chain(ev: FightEvent): void {
    if (ev.tower === this.chainTower) this.chainIdx++;
    else { this.chainTower = ev.tower; this.chainIdx = 0; }
    const i = this.chainIdx < 8 ? this.chainIdx : 8;
    const id = ID.chainTick;
    this.stats.requested[id]++;
    // a run of quick ticks, each a whole tone higher
    this.tryPlay(id, this.pan(ev.x), 1, Math.pow(2, (i * 2) / 12), 1 - i * 0.04, this.now + i * 0.028, 0);
  }

  private lookSound(name: string, w: WeaponId): number {
    let id = this.lookCache.get(name);
    if (id === undefined) {
      // 'gunner+missile.rocket': a launch of the secondary's kind sounds like that weapon
      const plus = name.indexOf('+'), dot = name.indexOf('.');
      const other = plus > 0 ? name.slice(plus + 1, dot > plus ? dot : undefined) as WeaponId : null;
      id = other && other in WEAPON_SOUND ? WEAPON_SOUND[other] : WEAPON_SOUND[w];
      this.lookCache.set(name, id);
    }
    return id;
  }

  private effectSound(name: string): number {
    let id = this.effectCache.get(name);
    if (id === undefined) {
      id = -1;
      for (const [re, s] of EFFECT_WORDS) if (re.test(name)) { id = ID[s]; break; }
      this.effectCache.set(name, id);
    }
    return id;
  }

  private isBig(enemy: number): boolean {
    if (enemy < 0) return false;
    for (let i = 0; i < 16; i++) if (this.bigIds[i] === enemy) { this.bigIds[i] = -1; return true; }
    return false;
  }

  private gather(id: number, x: number, mag: number, rate: number, gain: number): void {
    if (this.cnt[id] === 0) { this.touched[this.nTouched++] = id; this.rateMul[id] = rate; this.gainMul[id] = gain; }
    else { if (rate < this.rateMul[id]) this.rateMul[id] = rate; if (gain > this.gainMul[id]) this.gainMul[id] = gain; }
    this.cnt[id]++;
    this.sumX[id] += x < 0 ? this.cols / 2 : x;
    if (mag > this.mag[id]) this.mag[id] = mag;
    this.stats.requested[id]++;
  }

  /* ---------------------------------------------------------------- held sounds */

  private holds(view: FightView | null, dt: number): void {
    // Gatling: shots per second, smoothed over about a third of a second
    const inst = this.gunShots / dt;
    this.gunRate += (inst - this.gunRate) * (1 - Math.exp(-dt / 0.3));
    if (this.gunShots > 0) {
      const x = this.pan(this.gunSumX / this.gunShots);
      this.gunPan += (x - this.gunPan) * 0.2;
    }
    this.gunShots = 0; this.gunSumX = 0;
    const b = Math.min(1, Math.max(0, (this.gunRate - 12) / 45));
    this.buzz = this.over ? 0 : b;
    this.be.bed(BED_GATLING, Math.pow(this.buzz, 0.7), 0.94 + 0.12 * this.buzz, this.gunPan);
    // Beam: how many beams are on, how hard they burn
    let n = 0, power = 0, sx = 0;
    if (view && !this.over) {
      const links = view.links;
      for (let i = 0; i < links.length; i++) {
        const l = links[i];
        if (l.kind !== 'beam') continue;
        n++; power += l.power; sx += l.x0;
      }
    }
    // a beam lights up after a quiet spell (not at every retarget)
    if (n > 0 && this.beams === 0 && this.now - this.beamsOff > 0.35) this.gather(ID.beamOn, sx / n, 1, 1, 1);
    if (n > 0) this.beamsOff = this.now;
    this.beams = n;
    if (n === 0) this.be.bed(BED_HUM, 0, 1, 0);
    else this.be.bed(BED_HUM, Math.min(1.5, 0.8 + 0.3 * Math.log2(n)), 0.94 + 0.12 * Math.min(1, power / n), this.pan(sx / n));
    // plasma fields: one held hum whatever their number (a little louder with more, never a wall)
    let nf = 0, fx = 0;
    const fields = view && !this.over ? view.fields : null;
    if (fields) for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (f.look.charCodeAt(0) !== 112 /* p */ || !f.look.startsWith('plasma')) continue;
      nf++; fx += f.x;
    }
    const want = nf === 0 ? 0 : Math.min(1.3, 0.65 + 0.22 * Math.log2(nf));
    this.fieldLevel += (want - this.fieldLevel) * (1 - Math.exp(-dt / 0.25));
    if (this.fieldLevel < 0.02 && want === 0) { this.fieldLevel = 0; this.be.bed(BED_FIELD, 0, 1, 0); }
    else this.be.bed(BED_FIELD, this.fieldLevel, 0.97 + 0.06 * Math.min(1, nf / 12), nf > 0 ? this.pan(fx / nf) : 0);
  }

  private railFire(tower: number, x: number): void {
    let slot = -1, free = -1, oldest = 0;
    for (let i = 0; i < 32; i++) {
      if (this.railId[i] === tower) { slot = i; break; }
      if (this.railId[i] < 0 && free < 0) free = i;
      if (this.railLast[i] < this.railLast[oldest]) oldest = i;
    }
    const now = this.now;
    if (slot < 0) {
      slot = free >= 0 ? free : oldest;
      this.railId[slot] = tower; this.railIv[slot] = 0; this.railLast[slot] = now;
    } else {
      const iv = now - this.railLast[slot];
      if (iv > 0.2 && iv < 6) this.railIv[slot] = this.railIv[slot] > 0 ? this.railIv[slot] * 0.6 + iv * 0.4 : iv;
      this.railLast[slot] = now;
    }
    this.railX[slot] = x;
    this.railWhined[slot] = 0;
  }

  /** The charge whine of each railgun, timed to end on its next shot (from its own rhythm). */
  private rails(now: number): void {
    if (this.over) return;
    for (let i = 0; i < 32; i++) {
      if (this.railId[i] < 0) continue;
      const last = this.railLast[i], iv = this.railIv[i];
      if (now - last > 8) { this.railId[i] = -1; continue; }
      if (this.railWhined[i] || iv < 0.5) continue;
      const lead = Math.min(RAIL_WHINE_SECONDS - 0.05, iv * 0.5);
      const t0 = last + iv - lead;
      if (now < t0) continue;
      this.railWhined[i] = 1;
      if (now > last + iv) continue; // late: skip rather than whine after the shot
      this.stats.requested[ID.railWhine]++;
      this.tryPlay(ID.railWhine, this.pan(this.railX[i]), 1, 1, 1, now, RAIL_WHINE_SECONDS - lead + (now - t0));
    }
  }

  /* ---------------------------------------------------------------- playing */

  private flush(now: number): void {
    const trained = this.cnt[ID.train] > 0;
    let leak = false;
    for (let k = 0; k < this.nTouched; k++) {
      const id = this.touched[k];
      const n = this.cnt[id];
      if (id === ID.levelUp && trained) continue;
      let rate = this.rateMul[id], gain = this.gainMul[id];
      const m = this.mag[id];
      if (id === ID.blastS || id === ID.blastM || id === ID.blastL) {
        gain *= Math.min(1.25, 0.8 + 0.2 * m);
        rate *= Math.max(0.85, Math.min(1.1, 1.12 - 0.08 * m));
      } else if (id === ID.missileBlast) {
        rate *= Math.max(0.75, Math.min(1.25, 1.3 - 0.3 * m));
        gain *= Math.min(1.25, 0.85 + 0.15 * m);
      } else if (id === ID.gun) gain *= 1 - 0.55 * this.buzz;
      // many of one sound in one frame: one voice, louder (+6 dB at most)
      if (n > 1) gain *= Math.min(2, 1 + 0.3 * Math.log2(n));
      const played = this.tryPlay(id, this.pan(this.sumX[id] / n), n, rate, gain, now, 0);
      if (played && id === ID.leak) leak = true;
    }
    if (leak) this.be.duck(0.5, 0.45);
    this.resetFrame();
  }

  private resetFrame(): void {
    for (let k = 0; k < this.nTouched; k++) {
      const id = this.touched[k];
      this.cnt[id] = 0; this.sumX[id] = 0; this.mag[id] = 0;
    }
    this.nTouched = 0;
  }

  private pan(x: number): number {
    const p = (x / this.cols) * 2 - 1;
    return (p < -1 ? -1 : p > 1 ? 1 : p) * 0.7;
  }

  /** Rate limit, voice caps, variation; starts the voice. `n` events stand behind it (for the counts). */
  private tryPlay(id: number, pan: number, n: number, rateMul: number, gainMul: number, when: number, offset: number): boolean {
    const d = SOUNDS[id];
    const st = this.stats;
    if (d.loop || !this.be.ready(id)) return false;
    const now = this.now;
    const ui = d.bus === 'ui';
    // token bucket and shortest gap
    let tk = this.tokens[id] + (now - this.refill[id]) * d.rate;
    if (tk > d.burst) tk = d.burst;
    this.tokens[id] = tk; this.refill[id] = now;
    if (tk < 1 || when - this.lastStart[id] < d.gap) { st.limited[id] += n; return false; }
    // its family's shared bucket
    const sh = d.share ?? -1;
    let stk = 0;
    if (sh >= 0) {
      stk = this.shareTokens[sh] + (now - this.shareRefill[sh]) * SHARES[sh].rate;
      if (stk > SHARES[sh].burst) stk = SHARES[sh].burst;
      this.shareTokens[sh] = stk; this.shareRefill[sh] = now;
      if (stk < 1) { st.limited[id] += n; return false; }
    }
    // this sound's own voices
    const o0 = this.kindOff[id], o1 = this.kindOff[id + 1];
    let slot = -1;
    for (let i = o0; i < o1; i++) if (this.kindEnds[i] <= now) { slot = i; break; }
    if (slot < 0) { st.budget[id] += n; return false; }
    // all voices
    const ge = this.globalEnds;
    let g = 0;
    for (let i = 1; i < GLOBAL_VOICES; i++) if (ge[i] < ge[g]) g = i;
    const free = ge[g] <= now;
    if (!free && !ui && !d.priority) { st.budget[id] += n; return false; }
    if (d.minor) {
      let busy = 0;
      for (let i = 0; i < GLOBAL_VOICES; i++) if (ge[i] > now) busy++;
      if (busy > GLOBAL_VOICES * MINOR_SHARE) { st.budget[id] += n; return false; }
    }
    // variation: another variant than last time, pitch and level
    let v = 0;
    if (d.variants > 1) {
      v = Math.floor(this.rng.next() * (d.variants - 1));
      if (v >= this.lastVariant[id]) v++;
      this.lastVariant[id] = v;
    }
    const rate = rateMul * (d.pitch ? Math.pow(2, (this.rng.bi() * d.pitch) / 12) : 1);
    const gain = gainMul * (d.level ? Math.pow(10, (this.rng.bi() * d.level) / 20) : 1);
    const len = this.be.play(id, v, when, gain, rate, pan, offset);
    if (len <= 0) return false;
    this.tokens[id] = tk - 1;
    if (sh >= 0) this.shareTokens[sh] = stk - 1;
    this.lastStart[id] = when;
    const end = when + (len < VOICE_BUSY ? len : VOICE_BUSY);
    this.kindEnds[slot] = end;
    if (free || !ui) ge[g] = end; // interface voices only take a free slot
    st.played[id]++;
    return true;
  }

  /** Voices sounding now (all sounds), for the dev page and the tests. */
  voices(): number {
    let n = 0;
    for (let i = 0; i < GLOBAL_VOICES; i++) if (this.globalEnds[i] > this.be.now()) n++;
    return n;
  }
}
