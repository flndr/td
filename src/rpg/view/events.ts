// What each event of a tick looks like. Primary attacks in the weapon's colours, a secondary mastery's
// effects in purple, hybrid keystones in gold (./palette.ts styleOf). A mechanic's own 'effect' gets the look
// its name asks for, or a sensible default by its shape (a line, an area, a point) and lending weapon.
import type { FightEvent, TowerView } from '../sim';
import {
  FX_BLAST, FX_BOLT, FX_BUILD, FX_DISCHARGE, FX_FLASH, FX_IMPACT, FX_LEVEL, FX_LINE, FX_MARK, FX_PLACE, FX_RAIL,
  FX_PLASMA, FX_RING, FX_SCORCH, FX_SELL, FX_SPIKE, FX_STRIKE, FX_STUN, P_COIN, P_DEBRIS, P_DUST, P_EMBER, PL_HIT, PL_PUFF, PL_SHARDS,
} from './fx';
import { N_INFO } from './numbers';
import { styleOf, TINTS, type Style, type Tint } from './palette';
import type { View } from './view';

const MAX_IMPACTS = 10; // per frame
const MAX_LIVE_IMPACTS = 40;
const mz = { x: 0, y: 0, z: 0 };

/** Known effect names and how they look. Unknown names fall back by shape. */
type Look = 'ring' | 'strike' | 'boltSky' | 'discharge' | 'blast' | 'line' | 'bolt' | 'spike' | 'rail';
const LOOKS: Record<string, Look> = {
  'cannon.shockwave': 'ring', 'cannon.aftershock': 'ring', 'cannon.deadZone': 'ring', 'cannon.concussion': 'ring',
  'beam.shockPulse': 'ring', 'missile.shockBlast': 'ring', 'missile+cannon.shockwave': 'ring', 'cannon+gunner.hammer': 'ring',
  'arc+gunner.hammer': 'ring', 'beam+cannon.chargedPulses': 'ring',
  'gunner+arc.thunderstrike': 'boltSky', 'gunner+arc.thunderstorm': 'boltSky', 'cannon+arc.stormFront': 'boltSky',
  'missile+arc.storm': 'boltSky', 'railgun+arc.returnStroke': 'boltSky',
  'missile+beam.orbitalStrike': 'strike', 'beam+missile.relay': 'strike',
  'arc.deathSpark': 'discharge', 'beam+missile.spark': 'discharge', 'beam+arc.discharge': 'discharge', 'arc.overload': 'discharge',
  'gunner+arc.overload': 'discharge', 'cannon+arc.capacitor': 'discharge', 'beam+cannon.rupture': 'blast', 'beam+cannon.chainRupture': 'blast',
  'beam+cannon.criticalPressure': 'blast', 'cannon+beam.meltdown': 'blast', 'arc+cannon.demolition': 'blast',
  'railgun.wake': 'rail', 'railgun+cannon.detonate': 'blast', 'railgun+arc.spine': 'bolt', 'railgun+arc.groundFault': 'bolt',
  'arc+railgun.lance': 'rail', 'arc+railgun.lanceChain': 'rail', 'cannon+beam.lance': 'line', 'beam+arc.pulseArcs': 'bolt',
  'plasma.shieldBlast': 'ring', 'plasma+cannon.detonation': 'blast', 'plasma+cannon.explode': 'blast', 'plasma+arc.capacitor': 'discharge',
  'plasma+arc.live': 'discharge', 'plasma+gunner.hammer': 'ring', 'plasma+railgun.breach': 'ring',
};

export function route(v: View, ev: FightEvent): void {
  const now = v.now;
  switch (ev.type) {
    case 'fire': return fire(v, ev);
    case 'land': return land(v, ev);
    case 'waveClear': {
      if (ev.r >= 0.5) {
        const L = v.fight.lane, n = L.px.length - 1;
        v.nums.pop(N_INFO, ev.r, L.px[n], Math.min(v.fight.rows - 0.2, L.py[n]), now, '+' + Math.round(ev.r) + ' gate');
      }
      return;
    }
    case 'hit': case 'crit': {
      v.en.hit(ev.enemy);
      const e = v.enemyById.get(ev.enemy);
      const crit = ev.type === 'crit';
      const c = ev.cause;
      // how this hit compares with what is usual at this wave: numbers, impacts and shake scale with it
      const rel = c === 'dot' || c === 'zone' || c === 'link' || c === 'element' ? v.relOf(ev.amount) : v.noteHit(ev.tower, ev.amount);
      const h = v.hitH(e);
      const key = (ev.tower + 1) * 4096 + (Math.floor(ev.x) & 63) * 64 + (Math.floor(ev.y + 1) & 63);
      v.nums.damage(key, ev.amount, crit, rel > 5, ev.x, ev.y - h * 1.6, now);
      if (c === 'element') return; // its look is the element's own (statuses, zones, blasts): no impact flare
      if (v.impacts >= MAX_IMPACTS || v.fx.counts[FX_IMPACT] >= MAX_LIVE_IMPACTS) return;
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : null);
      const sc = Math.max(0.75, Math.min(2.6, Math.pow(rel, 0.33)));
      const spec = t && st.fam === 'p' ? t.sheet.spec?.id ?? '' : '';
      if ((c === 'attack' || c === 'repeat') && rel > 8) v.shake(v.S * 0.01 * Math.min(3, Math.log2(rel / 4)));
      if (crit) {
        v.impacts++;
        const it = v.fx.add(FX_IMPACT, now, 0.28, ev.x, ev.y, h, st.tint); it.r = 0.35 * sc; it.big = true;
        v.sparks(Math.round(5 + 3 * sc), st.tint, ev.x, ev.y, h, 3.2 * sc, 0, Math.PI);
        return;
      }
      if (c === 'attack' || c === 'repeat' || c === 'projectile') {
        v.impacts++;
        const w = st.w;
        if (w === 'plasma') { plasmaHit(v, ev, t ? t.weapon : null, spec, h, sc); return; }
        if (t && t.weapon === 'cannon' && c === 'attack' && !ev.name) {
          // the shell's own burst where it lands
          const it = v.fx.add(FX_BLAST, now, 0.4, ev.x, ev.y, 0, st.tint); it.r = 0.42 * sc;
          v.sparks(5, st.tint, ev.x, ev.y, 0.1, 2.6, 0, Math.PI);
          v.smoke(2, ev.x, ev.y, 0.1, 0.45, true);
          return;
        }
        if (t && t.weapon === 'missile' && c === 'attack' && !ev.name) {
          const it = v.fx.add(FX_BLAST, now, 0.35, ev.x, ev.y, h * 0.5, st.tint); it.r = 0.34 * sc;
          v.sparks(5, st.tint, ev.x, ev.y, h, 2.6, 0, Math.PI);
          v.smoke(1, ev.x, ev.y, h, 0.4, true);
          return;
        }
        const a = t ? Math.atan2(ev.y - t.y, ev.x - t.x) : 0;
        if (w === 'railgun' && c === 'attack') {
          if (spec === 'mass') {
            // the slug punches through: a heavy flare and a spray out of the back of every enemy it passes
            const it = v.fx.add(FX_IMPACT, now, 0.3, ev.x, ev.y, h, TINTS.rail); it.r = 0.45 * sc; it.big = true;
            v.sparks(8, TINTS.rail, ev.x, ev.y, h, 4.5, a, 0.5, 0.35);
          }
          return; // otherwise the rail line is the impact
        }
        if (w === 'beam' && c === 'attack') {
          if (spec === 'pulse') { const it = v.fx.add(FX_IMPACT, now, 0.3, ev.x, ev.y, h, st.tint); it.r = 0.5 * sc; it.big = true; v.sparks(8, st.tint, ev.x, ev.y, h, 3.5, 0, Math.PI); }
          return; // a steady beam draws its own impact
        }
        if (spec === 'heavy' && w === 'gunner') {
          const it = v.fx.add(FX_BLAST, now, 0.3, ev.x, ev.y, h * 0.6, st.tint); it.r = 0.26 * sc;
          v.sparks(4, st.tint, ev.x, ev.y, h, 3, a + Math.PI, 1.2, 0.22);
          return;
        }
        if (spec === 'precision' && w === 'gunner') {
          const it = v.fx.add(FX_IMPACT, now, 0.25, ev.x, ev.y, h, TINTS.gold); it.r = 0.32 * sc; it.big = true;
          v.sparks(6, TINTS.gold, ev.x, ev.y, h, 4, a, 0.4, 0.3);
          return;
        }
        if (spec === 'voltage' && w === 'arc') {
          const it = v.fx.add(FX_DISCHARGE, now, 0.22, ev.x, ev.y, h, st.tint); it.r = 0.55 * sc;
          return;
        }
        const it = v.fx.add(FX_IMPACT, now, 0.12, ev.x, ev.y, h, st.tint); it.r = (w === 'arc' ? 0.26 : 0.16) * sc;
        if (t) v.sparks(w === 'gunner' ? 3 : 2, st.tint, ev.x, ev.y, h, 2.4, a + Math.PI, 0.9, 0.18);
        return;
      }
      if (c === 'chain' || c === 'discharge') {
        v.impacts++;
        const it = v.fx.add(FX_IMPACT, now, 0.14, ev.x, ev.y, h, st.tint); it.r = 0.22 * sc;
      }
      return;
    }
    case 'kill': {
      const e = v.enemyById.get(ev.enemy);
      const h = v.hitH(e);
      const big = e && (e.rank === 'champion' || e.rank === 'boss');
      v.sparks(big ? 22 : 5, TINTS.red, ev.x, ev.y, h, big ? 4 : 2.4, 0, Math.PI, 0.35);
      if (!v.low) for (let i = 0; i < (big ? 10 : 3); i++) v.parts.emit(P_DEBRIS, 0, ev.x, ev.y, h, (v.rnd() - 0.5) * 2.4, (v.rnd() - 0.5) * 2.4, 1 + v.rnd() * 1.6, 0.7, 1);
      v.smoke(big ? 4 : 1, ev.x, ev.y, h * 0.6, big ? 0.9 : 0.4, true);
      if (big) {
        const it = v.fx.add(FX_BLAST, now, 0.8, ev.x, ev.y, 0, TINTS.gold); it.r = e!.rank === 'boss' ? 1.8 : 1.1; it.tint2 = TINTS.red;
        const r = v.fx.add(FX_RING, now, 0.7, ev.x, ev.y, 0, TINTS.gold); r.r = it.r * 1.4;
      }
      if (ev.amount > 0) {
        v.parts.emit(P_COIN, 0, ev.x, ev.y, h, (v.rnd() - 0.5) * 0.4, -0.2, 1.8, 0.55, 1);
      }
      return;
    }
    case 'explosion': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'cannon', ev.source);
      if (ev.name.startsWith('plasma.')) return plasmaBlast(v, ev, st);
      blast(v, st, ev.x, ev.y, Math.max(0.3, ev.r));
      const tv = t && st.fam === 'p' ? v.tvs.get(t.id) : undefined;
      if (tv && (tv.spec === 'heavy' || tv.spec === 'cruise' || tv.spec === 'siege') && (t!.weapon === 'cannon' || t!.weapon === 'missile')) {
        // Heavy Artillery, Siege, Cruise: the blast throws a shock ring and shakes the board
        const r = v.fx.add(FX_RING, now, 0.45, ev.x, ev.y, 0, st.tint); r.r = Math.max(0.8, ev.r * 1.5); r.tint2 = TINTS.white;
        v.shake(v.S * 0.015 * tv.pw);
      }
      return;
    }
    case 'chain': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'arc', ev.source);
      if (v.fx.counts[FX_BOLT] > 40) return; // a storm: more segments add nothing readable
      const e = v.enemyById.get(ev.enemy);
      const it = v.fx.add(FX_BOLT, now, 0.2, ev.x, ev.y, 0.2, st.tint);
      it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e); it.z = 0.2; it.w = 0.026;
      if (st.fam === 'h') it.tint2 = TINTS.purple;
      return;
    }
    case 'discharge': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'arc', ev.source);
      const e = v.enemyById.get(ev.enemy);
      const it = v.fx.add(FX_DISCHARGE, now, 0.3, ev.x, ev.y, v.hitH(e), st.tint); it.r = Math.max(0.5, ev.r || 0.7);
      const r = v.fx.add(FX_RING, now, 0.35, ev.x, ev.y, 0, st.tint); r.r = it.r; r.tint2 = st.fam === 'h' ? TINTS.purple : st.tint;
      v.sparks(8, st.tint, ev.x, ev.y, v.hitH(e), 3, 0, Math.PI, 0.25);
      return;
    }
    case 'pierce': {
      if (v.impacts >= MAX_IMPACTS) return;
      v.impacts++;
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf('', t ? t.weapon : 'railgun');
      const e = v.enemyById.get(ev.enemy);
      const h = v.hitH(e);
      const a = t ? Math.atan2(ev.y - t.y, ev.x - t.x) : 0;
      v.sparks(5, st.tint, ev.x, ev.y, h, 3.5, a, 0.45, 0.25);
      const it = v.fx.add(FX_IMPACT, now, 0.16, ev.x, ev.y, h, st.tint); it.r = 0.22;
      return;
    }
    case 'effect': return effect(v, ev);
    case 'elementExplosion': case 'elementSpread': case 'elementChain': case 'elementPull': case 'elementFreeze':
    case 'elementZone': case 'elementTrigger': return v.el.event(ev);
    case 'offspring': case 'heal': case 'shieldDown': case 'shieldUp': case 'cloakIn': case 'cloakOut': case 'phase': return v.en.event(ev);
    case 'stun': {
      const e = v.enemyById.get(ev.enemy);
      const it = v.fx.add(FX_STUN, now, 0.35, ev.x, ev.y, v.hitH(e) * 2.1, TINTS.gold); it.r = 0.3;
      return;
    }
    case 'slow': {
      if (v.low) return;
      for (let i = 0; i < 3; i++) v.parts.emit(P_EMBER, TINTS.frost.g, ev.x + (v.rnd() - 0.5) * 0.3, ev.y, 0.05 + v.rnd() * 0.2, 0, 0, 0.3, 0.5, 0.8);
      return;
    }
    case 'push': {
      if (v.low) return;
      for (let i = 0; i < 3; i++) v.parts.emit(P_DUST, 0, ev.x + (v.rnd() - 0.5) * 0.3, ev.y + (v.rnd() - 0.5) * 0.2, 0.02, (v.rnd() - 0.5) * 0.4, (v.rnd() - 0.5) * 0.4, 0.15, 0.6, 0.8);
      return;
    }
    case 'mark': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : null);
      const e = v.enemyById.get(ev.enemy);
      v.fx.add(FX_MARK, now, 0.32, ev.x, ev.y, v.hitH(e), st.fam === 'p' ? TINTS.red : st.tint);
      return;
    }
    case 'place': {
      v.fx.add(FX_PLACE, now, 0.7, ev.x, ev.y, 0, TINTS.rail);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; v.parts.emit(P_DUST, 0, ev.x + Math.cos(a) * 0.35, ev.y + Math.sin(a) * 0.35, 0.02, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.1, 0.7, 0.9); }
      return;
    }
    case 'sell': {
      v.fx.add(FX_SELL, now, 0.6, ev.x, ev.y, 0, TINTS.gold);
      v.smoke(4, ev.x, ev.y, 0.2, 0.7);
      return;
    }
    case 'build': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const it = v.fx.add(FX_BUILD, now, 0.8, ev.x, ev.y, 0, TINTS.rail);
      if (t && t.build.secondary) it.tint2 = TINTS.purple;
      if (t) { const tv = v.tvs.get(t.id); if (tv) tv.look = null; } // the head may have changed
      return;
    }
    case 'levelUp': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      { const it = v.fx.add(FX_LEVEL, now, 0.55, ev.x, ev.y, 0, TINTS.gold); it.r = 1; }
      for (let i = 0; i < (v.low ? 3 : 8); i++) v.parts.emit(P_EMBER, TINTS.gold.g, ev.x + (v.rnd() - 0.5) * 0.6, ev.y + (v.rnd() - 0.5) * 0.3, 0.1 + v.rnd() * 0.4, 0, 0, 0.8 + v.rnd() * 0.8, 0.9, 1.2);
      if (t) { const tv = v.tvs.get(t.id); if (tv) { tv.levelT = now; tv.look = null; } }
      return;
    }
    case 'xp': {
      return; // the HUD and the tower page show experience: no floating text on the board
    }
    case 'train': {
      for (let i = 0; i < 10; i++) v.parts.emit(P_EMBER, TINTS.gold.g, ev.x + (v.rnd() - 0.5) * 0.7, ev.y, 0.05, 0, 0, 1 + v.rnd(), 0.8, 1);
      return;
    }
    case 'gold': {
      return; // the HUD shows gold: no floating text on the board
    }
    case 'waveStart': {
      const L = v.fight.lane;
      let i = 0;
      while (i < L.py.length - 1 && L.py[i] < 0.3) i++;
      const special = ev.name === 'boss' || ev.name === 'champion';
      const it = v.fx.add(FX_RING, now, 0.9, L.px[i], L.py[i], 0, special ? TINTS.red : TINTS.rail); it.r = special ? 1.6 : 1;
      if (ev.name === 'boss') { v.warnT = now; v.warnBoss = true; }
      return;
    }
    case 'bossSpawn': {
      // an arrival: a shock ring where it enters, a second ring, a flash, the board darkened for a beat
      const e = v.enemyById.get(ev.enemy);
      const boss = !e || e.rank === 'boss';
      const tint = boss ? TINTS.red : TINTS.gold;
      const it = v.fx.add(FX_RING, now, 1.0, ev.x, ev.y, 0, tint); it.r = boss ? 3 : 2.2; it.tint2 = TINTS.gold; it.big = true;
      const i2 = v.fx.add(FX_RING, now + 0.15, 0.9, ev.x, ev.y, 0, TINTS.white); i2.r = boss ? 2 : 1.5;
      const f = v.fx.add(FX_IMPACT, now, 0.45, ev.x, ev.y, 0.3, tint); f.r = boss ? 1.2 : 0.8; f.big = true;
      v.darkT = now; v.shake(v.S * (boss ? 0.04 : 0.025));
      if (boss) { v.warnT = now; v.warnBoss = true; }
      return;
    }
    case 'leak': {
      const it = v.fx.add(FX_RING, now, 0.6, ev.x, Math.min(ev.y, v.fight.rows - 0.3), 0, TINTS.red); it.r = 0.9;
      v.gateFlashT = now; // the gate's own bar flashes red and shakes
      if (now - v.warnT > 4) { v.warnT = now; v.warnBoss = false; } // a pulse, not a strobe while a crowd leaks
      return;
    }
    default: return;
  }
}

/** For the barrels (./aim.ts): a tower's own instant line in a 'fire' event (a rail or any line with its real end,
 *  an Arc's bolt, the Sniper's crack, a Pulsed Laser's pulse), as fire() below draws it: where it ends (tiles, the
 *  height included) into out. False for anything else (a projectile, a beam's start, a mechanic's line). */
export function towerLine(v: View, ev: FightEvent, out: { x: number; y: number; z: number }): boolean {
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  if (!t || Math.abs(ev.x - t.x) >= 0.05 || Math.abs(ev.y - t.y) >= 0.05) return false;
  const st = styleOf(ev.name, t.weapon, ev.source);
  const spec = st.fam === 'p' ? t.sheet.spec?.id ?? '' : '';
  out.x = ev.x1; out.y = ev.y1;
  if (ev.r === 1 && st.w !== 'arc') { out.z = 0.18; return true; }
  const lined = st.w === 'arc' || t.weapon === 'arc' || (t.weapon === 'gunner' && spec === 'precision') || (t.weapon === 'beam' && spec === 'pulse');
  if (!lined) return false;
  out.z = v.hitH(ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : v.enemyById.get(t.target));
  return true;
}

/** The view lays a tower's own line along its drawn barrel and measures it (View.lineShot). The Pixi test page routes
 *  events through a stand-in of the view without it: nothing then. */
function lineShot(v: View, t: TowerView, it: { x: number; y: number; z: number; x1: number; y1: number; z1: number }, ev: FightEvent): void {
  if (typeof v.lineShot === 'function') v.lineShot(t, it, ev.name, ev);
}

function fire(v: View, ev: FightEvent): void {
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  const weapon = t ? t.weapon : ev.weapon;
  if (!weapon) return;
  const now = v.now;
  const st = styleOf(ev.name, weapon, ev.source);
  let tint = st.tint;
  // a mechanic's line or bolt starts where it was launched; the tower's own attack at its muzzle
  const fromTower = !!t && Math.abs(ev.x - t.x) < 0.05 && Math.abs(ev.y - t.y) < 0.05;
  if (fromTower) v.muzzle(t!, mz); else { mz.x = ev.x; mz.y = ev.y; mz.z = 0.2; }
  const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : t ? v.enemyById.get(t.target) : undefined;
  // the tower's specialization keystone (primary attacks only) and how hard it hits against this wave
  const tv = t ? v.tvs.get(t.id) : undefined;
  const spec = st.fam === 'p' && tv ? tv.spec : '';
  const pw = tv ? Math.min(1.4, tv.pw) : 1; // lines thicken with power, within reason
  // instant lines carry their real end (r = 1): drawn exactly from start to end, whatever the weapon
  if (ev.r === 1 && st.w !== 'arc') {
    if (weapon === 'railgun' && spec === 'mass') {
      // Mass Driver: one enormous slug: a thick white-blue line, shock rings along its path, a hard kick
      tint = TINTS.mass;
      const it = v.fx.add(FX_RAIL, now, 0.6, mz.x, mz.y, mz.z, tint);
      it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = 0.18; it.w = 0.085 * pw; it.n = 1; it.tint2 = TINTS.white;
      if (fromTower) lineShot(v, t!, it, ev);
      flash(v, fromTower, tint, 0.16, 0.6 * pw);
      if (fromTower) { v.smoke(3, mz.x, mz.y, mz.z, 0.5); v.shake(v.S * 0.02 * pw); }
      return;
    }
    const side = ev.name === 'railgun.side';
    if (weapon === 'railgun' && spec === 'velocity' && !side) tint = TINTS.hyper;
    const it = v.fx.add(FX_RAIL, now, weapon === 'railgun' ? (spec === 'velocity' ? 0.6 : 0.42) : 0.32, mz.x, mz.y, mz.z, tint);
    it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = 0.18;
    if (fromTower) lineShot(v, t!, it, ev);
    // Hypervelocity: a needle-thin white line that lingers; Multi-Rail: the side lines are as visible as the main
    it.w = weapon === 'railgun' ? (spec === 'velocity' ? 0.024 : side ? 0.034 : 0.04) * pw : 0.03 * pw;
    if (spec === 'velocity') it.n = 2;
    it.tint2 = st.fam === 'p' ? TINTS.white : st.tint2;
    flash(v, fromTower, tint, 0.1, (weapon === 'railgun' ? 0.34 : 0.22) * pw);
    if (fromTower) v.el.accent(t, ev.x1, ev.y1, 0.18);
    return;
  }
  if (st.w === 'arc' || weapon === 'arc') {
    // Chain Lightning: longer-lived, branching bolts; High Voltage: thick white-hot bolts; the Network keystone: thin
    // bolts (its standing links carry it)
    if (spec === 'voltage') tint = TINTS.volt;
    const it = v.fx.add(FX_BOLT, now, spec === 'chain' ? 0.24 : 0.17, mz.x, mz.y, mz.z, tint);
    it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e);
    if (fromTower) lineShot(v, t!, it, ev);
    it.w = (fromTower ? (spec === 'voltage' ? 0.07 : spec === 'network' ? 0.022 : 0.032) : 0.026) * pw;
    it.big = fromTower; it.n = spec === 'chain' ? 1 : 0;
    if (st.fam === 'h') it.tint2 = TINTS.purple;
    flash(v, fromTower, tint, 0.08, (spec === 'voltage' ? 0.36 : 0.22) * pw);
    if (fromTower) v.el.accent(t, ev.x1, ev.y1, it.z1);
    return;
  }
  if (!fromTower) return; // a mechanic's projectile: its flight is drawn from the projectile itself
  const lots = v.impacts >= MAX_IMPACTS;
  switch (weapon) {
    case 'gunner': {
      if (spec === 'precision') {
        // Sniper: a crack of light from the barrel straight to the target
        const it = v.fx.add(FX_LINE, now, 0.22, mz.x, mz.y, mz.z, TINTS.gold);
        it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e); it.w = 0.022 * pw;
        lineShot(v, t!, it, ev);
        flash(v, true, TINTS.gold, 0.12, 0.4 * pw);
        return;
      }
      if (lots && spec !== 'heavy' && t!.shots % 3) return;
      flash(v, true, tint, spec === 'heavy' ? 0.1 : 0.06, (spec === 'heavy' ? 0.36 : spec === 'rapid' ? 0.26 : st.fam === 'p' ? 0.2 : 0.26) * pw);
      if (spec === 'heavy') v.smoke(1, mz.x, mz.y, mz.z, 0.3);
      return;
    }
    case 'cannon': {
      // Heavy Artillery and Siege: a huge flash, a smoke ring and a kick
      const heavy = spec === 'heavy' || spec === 'siege';
      flash(v, true, tint, heavy ? 0.16 : 0.12, (heavy ? 0.65 : 0.42) * pw);
      v.smoke(heavy ? 5 : 3, mz.x, mz.y, mz.z, heavy ? 0.65 : 0.45);
      if (heavy) v.shake(v.S * 0.012 * pw);
      return;
    }
    case 'missile': {
      const big = spec === 'cruise';
      flash(v, true, tint, big ? 0.14 : 0.08, (big ? 0.42 : spec === 'swarm' ? 0.16 : 0.24) * pw);
      v.smoke(big ? 3 : 1, mz.x, mz.y, mz.z, big ? 0.5 : 0.35);
      return;
    }
    case 'railgun': flash(v, true, tint, 0.1, 0.3 * pw); return;
    case 'plasma': {
      // a rose flash at the muzzle: small for the plain shot, heavy for the Lance, wide for the Storm's fan (one flash
      // for the five shots), soft for the orb's lob
      const n = ev.name, big = n === 'plasma.lance' || spec === 'heavy', fan = n === 'plasma.fanShot' || spec === 'flurry';
      if (tv) { if (now - tv.pf < 0.05) return; tv.pf = now; }
      if (lots && !big && t!.shots % 2) return;
      flash(v, true, tint, big ? 0.14 : fan ? 0.09 : 0.08, (big ? 0.42 : fan ? 0.5 : spec === 'containment' ? 0.32 : 0.24) * pw);
      return;
    }
    case 'beam': {
      if (spec === 'pulse') {
        // Pulsed Laser: no steady beam, one heavy pulse a second: a thick bright bolt of light to the target
        const it = v.fx.add(FX_RAIL, now, 0.32, mz.x, mz.y, mz.z, TINTS.focus);
        it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e); it.w = 0.09 * pw; it.tint2 = TINTS.beam;
        lineShot(v, t!, it, ev);
        flash(v, true, TINTS.focus, 0.14, 0.45 * pw);
        return;
      }
      if (t!.shots % 20 === 1) flash(v, true, tint, 0.1, 0.22);
      return;
    }
  }
}

/** A shell, bomblet, missile or rocket that ended its flight without hitting anyone itself: a burst there. */
function land(v: View, ev: FightEvent): void {
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  const weapon = t ? t.weapon : ev.weapon ?? 'cannon';
  const st = styleOf(ev.name, weapon, ev.source);
  if (st.w === 'plasma') {
    // an orb (or a shot) that came down on the ground: a rose flash; the field it leaves draws its own splash
    const it = v.fx.add(FX_PLASMA, v.now, 0.18, ev.x, ev.y, 0.06, st.tint); it.n = PL_HIT; it.r = 0.3;
    v.sparks(v.el.lvl === 2 ? 4 : 2, st.tint, ev.x, ev.y, 0.08, 2.2, 0, Math.PI, 0.25);
    return;
  }
  const small = ev.name.includes('bomblet') || ev.name.includes('rocket') || ev.name.includes('pod');
  const r = small ? 0.3 : weapon === 'cannon' ? 0.5 : 0.38;
  const it = v.fx.add(FX_BLAST, v.now, 0.45, ev.x, ev.y, 0, st.tint); it.r = r;
  if (st.fam === 'h') it.tint2 = TINTS.purple;
  v.sparks(small ? 4 : 7, st.tint, ev.x, ev.y, 0.1, 2.6, 0, Math.PI, 0.3);
  v.smoke(small ? 1 : 2, ev.x, ev.y, 0.1, r, true);
  if (!small && v.fx.counts[FX_SCORCH] < (v.low ? 0 : 6)) { const s = v.fx.add(FX_SCORCH, v.now, 1.6, ev.x, ev.y, 0, st.tint); s.r = r * 0.6; }
}

/** A plasma shot's hit: a small rose flash 0.3 tile across (0.15 s); the Lance's bright flash 0.6 tile across with a
 *  thin ring widening to 1 tile; a Storm shot's flash is small (its blast is the puff). */
function plasmaHit(v: View, ev: FightEvent, weapon: FightEvent['weapon'], spec: string, h: number, sc: number): void {
  const st = styleOf(ev.name, weapon, ev.source);
  const n = ev.name, big = n === 'plasma.lance' || (spec === 'heavy' && st.fam === 'p'), fan = n === 'plasma.fanShot' || (spec === 'flurry' && st.fam === 'p');
  const k = Math.min(1.5, Math.sqrt(sc));
  const it = v.fx.add(FX_PLASMA, v.now, big ? 0.25 : fan ? 0.1 : 0.15, ev.x, ev.y, h, st.tint);
  it.n = PL_HIT; it.big = big; it.r = (big ? 0.34 : fan ? 0.1 : 0.17) * k;
  if (!fan) v.sparks(big ? 6 : 2, st.tint, ev.x, ev.y, h, big ? 3 : 2.2, 0, Math.PI, big ? 0.3 : 0.18);
}

/** Plasma's own blasts: the Storm's small blasts (a rose puff 0.12 s and three or four sparks) and Shield Blast (the
 *  shards burst outward as a rose ring 2 tiles across); any other plasma blast as a puff of its size. */
function plasmaBlast(v: View, ev: FightEvent, st: Style): void {
  const now = v.now, r = Math.max(0.2, ev.r);
  if (ev.name === 'plasma.shieldBlast') {
    const g = v.fx.add(FX_RING, now, 0.3, ev.x, ev.y, 0, st.tint); g.r = r; g.big = true; g.tint2 = st.tint;
    const it = v.fx.add(FX_PLASMA, now, 0.2, ev.x, ev.y, 0.3, st.tint); it.n = PL_HIT; it.r = 0.4;
    v.sparks(10, st.tint, ev.x, ev.y, 0.3, 3.5, 0, Math.PI, 0.3);
    return;
  }
  const many = v.fx.counts[FX_PLASMA];
  if (many > 60) return; // a swarm under several Storms: the shots' own flashes carry it
  const it = v.fx.add(FX_PLASMA, now, 0.12, ev.x, ev.y, 0.2, st.tint); it.n = PL_PUFF; it.r = r;
  if (many < 30) v.sparks(v.el.lvl === 2 ? 3 + (v.rnd() < 0.5 ? 1 : 0) : 1, st.tint, ev.x, ev.y, 0.2, 2.4, 0, Math.PI, 0.3);
}

function flash(v: View, on: boolean, tint: Tint, life: number, r: number): void {
  if (!on) return;
  const f = v.fx.add(FX_FLASH, v.now, life, mz.x, mz.y, mz.z, tint); f.r = r;
}

function blast(v: View, st: Style, x: number, y: number, r: number): void {
  const now = v.now;
  const it = v.fx.add(FX_BLAST, now, 0.55, x, y, 0, st.tint); it.r = r;
  if (st.fam === 'h') it.tint2 = TINTS.purple;
  if (v.fx.counts[FX_SCORCH] < (v.low ? 0 : 6)) { const s = v.fx.add(FX_SCORCH, now, 2, x, y, 0, st.tint); s.r = r * 0.55; }
  v.sparks(Math.min(18, 6 + Math.round(r * 8)), st.tint, x, y, 0.12, 2.5 + r * 2.5, 0, Math.PI, 0.4);
  if (!v.low) for (let i = 0; i < 4; i++) v.parts.emit(P_DEBRIS, 0, x, y, 0.1, (v.rnd() - 0.5) * 3 * r, (v.rnd() - 0.5) * 3 * r, 1.2 + v.rnd() * 1.5, 0.8, 1.2);
  v.smoke(Math.min(5, 2 + Math.round(r * 2)), x, y, 0.2, r * 0.9, true);
}

function effect(v: View, ev: FightEvent): void {
  const now = v.now;
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  const st = styleOf(ev.name, t ? t.weapon : ev.weapon, ev.source);
  const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : undefined;
  const h = e ? v.hitH(e) : 0.2;
  if ((ev.name === 'plasma.shot' || ev.name === 'plasma.lance') && ev.enemy >= 0) {
    // a shield broken by a plasma shot: its ring cracks into shards (6, the Lance's 8) thrown out and fading in 0.3 s;
    // the enemy then carries the Disrupted mark (./enemies.ts)
    const x = e ? e.x : ev.x, y = e ? e.y : ev.y;
    const R = e ? Math.max(0.22, e.r * 1.2) * v.unitGrow(e) : 0.3;
    const it = v.fx.add(FX_PLASMA, now, 0.3, x, y, h * 0.96, st.tint);
    it.n = PL_SHARDS; it.big = ev.name === 'plasma.lance'; it.r = R * 1.05; it.w = Math.max(0.2, h * 1.24);
    return;
  }
  const isLine = (ev.x1 !== 0 || ev.y1 !== 0) && (Math.abs(ev.x1 - ev.x) + Math.abs(ev.y1 - ev.y) > 0.05);
  let look = LOOKS[ev.name];
  if (!look) {
    if (isLine) look = st.w === 'arc' ? 'bolt' : st.w === 'railgun' ? 'rail' : 'line';
    else if (ev.r > 0) look = st.w === 'cannon' || st.w === 'missile' ? 'blast' : st.w === 'arc' ? 'discharge' : 'ring';
    else look = 'spike';
  }
  const r = ev.r > 0 ? ev.r : 0.6;
  switch (look) {
    case 'ring': {
      const it = v.fx.add(FX_RING, now, 0.45, ev.x, ev.y, 0, st.tint); it.r = r; it.tint2 = st.tint2;
      const f = v.fx.add(FX_IMPACT, now, 0.2, ev.x, ev.y, 0.1, st.tint); f.r = Math.min(0.6, r * 0.5);
      return;
    }
    case 'blast': blast(v, st, ev.x, ev.y, r); return;
    case 'discharge': {
      const it = v.fx.add(FX_DISCHARGE, now, 0.3, ev.x, ev.y, h, st.tint); it.r = r;
      v.sparks(6, st.tint, ev.x, ev.y, h, 3, 0, Math.PI, 0.25);
      return;
    }
    case 'strike': {
      const it = v.fx.add(FX_STRIKE, now, 0.55, ev.x, ev.y, 0, st.tint); it.r = Math.max(0.25, r * 0.5);
      blast(v, st, ev.x, ev.y, r * 0.8);
      return;
    }
    case 'boltSky': {
      const it = v.fx.add(FX_BOLT, now, 0.25, ev.x + (v.rnd() - 0.5) * 0.4, ev.y - 0.1, 3.2, st.tint);
      it.x1 = ev.x; it.y1 = ev.y; it.z1 = h * 0.5; it.w = 0.05; it.big = true;
      if (st.fam === 'h') it.tint2 = TINTS.purple;
      const d = v.fx.add(FX_DISCHARGE, now, 0.3, ev.x, ev.y, 0.1, st.tint); d.r = Math.max(0.5, r * 0.8);
      const g = v.fx.add(FX_RING, now, 0.4, ev.x, ev.y, 0, st.tint); g.r = Math.max(0.6, r);
      return;
    }
    case 'bolt': case 'line': case 'rail': {
      const x1 = isLine ? ev.x1 : ev.x, y1 = isLine ? ev.y1 : ev.y;
      const type = look === 'bolt' ? FX_BOLT : look === 'rail' ? FX_RAIL : FX_LINE;
      const it = v.fx.add(type, now, look === 'bolt' ? 0.2 : 0.35, ev.x, ev.y, 0.2, st.tint);
      it.x1 = x1; it.y1 = y1; it.z1 = 0.2; it.w = look === 'bolt' ? 0.028 : 0.035; it.tint2 = st.tint2;
      return;
    }
    default: {
      const it = v.fx.add(FX_SPIKE, now, 0.35, ev.x, ev.y, h * 0.6, st.tint); it.r = 0.35; it.tint2 = st.fam === 'h' ? TINTS.purple : st.tint;
    }
  }
}


