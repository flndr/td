// What each event of a tick looks like. Primary attacks in the weapon's colours, a secondary mastery's
// effects in purple, hybrid keystones in gold (./palette.ts styleOf). A mechanic's own 'effect' gets the look
// its name asks for, or a sensible default by its shape (a line, an area, a point) and lending weapon.
import type { FightEvent } from '../sim';
import {
  FX_BLAST, FX_BOLT, FX_BUILD, FX_DISCHARGE, FX_FLASH, FX_IMPACT, FX_LEVEL, FX_LINE, FX_MARK, FX_PLACE, FX_RAIL,
  FX_RING, FX_SCORCH, FX_SELL, FX_SPIKE, FX_STRIKE, FX_STUN, P_COIN, P_DEBRIS, P_DUST, P_EMBER,
} from './fx';
import { N_GOLD, N_INFO, N_LEVEL, N_XP } from './numbers';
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
};

export function route(v: View, ev: FightEvent): void {
  const now = v.now;
  switch (ev.type) {
    case 'fire': return fire(v, ev);
    case 'land': return land(v, ev);
    case 'waveClear': {
      if (ev.r > 0) {
        const L = v.fight.lane, n = L.px.length - 1;
        v.nums.pop(N_INFO, ev.r, L.px[n], Math.min(v.fight.rows - 0.2, L.py[n]), now, '+' + (Math.round(ev.r * 10) / 10) + ' gate');
      }
      return;
    }
    case 'hit': case 'crit': {
      const e = v.enemyById.get(ev.enemy);
      const crit = ev.type === 'crit';
      v.nums.damage(ev.enemy, ev.amount, crit, ev.x, ev.y - (e ? v.hitH(e) * 1.6 : 0.3), now);
      if (v.impacts >= MAX_IMPACTS || v.fx.counts[FX_IMPACT] >= MAX_LIVE_IMPACTS) return;
      const h = v.hitH(e);
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : null);
      const c = ev.cause;
      if (crit) {
        v.impacts++;
        const it = v.fx.add(FX_IMPACT, now, 0.28, ev.x, ev.y, h, st.tint); it.r = 0.35; it.big = true;
        v.sparks(6, st.tint, ev.x, ev.y, h, 3.2, 0, Math.PI);
        return;
      }
      if (c === 'attack' || c === 'repeat' || c === 'projectile') {
        v.impacts++;
        const w = st.w;
        if (t && t.weapon === 'cannon' && c === 'attack' && !ev.name) {
          // the shell's own burst where it lands
          const it = v.fx.add(FX_BLAST, now, 0.4, ev.x, ev.y, 0, st.tint); it.r = 0.42;
          v.sparks(5, st.tint, ev.x, ev.y, 0.1, 2.6, 0, Math.PI);
          v.smoke(2, ev.x, ev.y, 0.1, 0.45, true);
          return;
        }
        if (t && t.weapon === 'missile' && c === 'attack' && !ev.name) {
          const it = v.fx.add(FX_BLAST, now, 0.35, ev.x, ev.y, h * 0.5, st.tint); it.r = 0.34;
          v.sparks(5, st.tint, ev.x, ev.y, h, 2.6, 0, Math.PI);
          v.smoke(1, ev.x, ev.y, h, 0.4, true);
          return;
        }
        if (w === 'beam' && c === 'attack') return; // the beam draws its own impact
        if (w === 'railgun' && c === 'attack') return; // the rail line is the impact
        const it = v.fx.add(FX_IMPACT, now, 0.12, ev.x, ev.y, h, st.tint); it.r = w === 'arc' ? 0.26 : 0.16;
        if (t) {
          const a = Math.atan2(ev.y - t.y, ev.x - t.x);
          v.sparks(w === 'gunner' ? 3 : 2, st.tint, ev.x, ev.y, h, 2.4, a + Math.PI, 0.9, 0.18);
        }
        return;
      }
      if (c === 'chain' || c === 'discharge') {
        v.impacts++;
        const it = v.fx.add(FX_IMPACT, now, 0.14, ev.x, ev.y, h, st.tint); it.r = 0.22;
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
        if (v.nums.count < 22 || big) v.nums.pop(N_GOLD, ev.amount, ev.x + 0.15, ev.y - h * 1.2, now);
      }
      return;
    }
    case 'explosion': {
      const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
      const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'cannon', ev.source);
      blast(v, st, ev.x, ev.y, Math.max(0.3, ev.r));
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
      v.nums.pop(N_GOLD, ev.amount, ev.x, ev.y - 0.4, now);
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
      v.fx.add(FX_LEVEL, now, 1.3, ev.x, ev.y, 0, TINTS.gold);
      for (let i = 0; i < (v.low ? 4 : 14); i++) v.parts.emit(P_EMBER, TINTS.gold.g, ev.x + (v.rnd() - 0.5) * 0.6, ev.y + (v.rnd() - 0.5) * 0.3, 0.1 + v.rnd() * 0.4, 0, 0, 0.8 + v.rnd() * 0.8, 0.9, 1.2);
      v.nums.pop(N_LEVEL, ev.amount, ev.x, ev.y - 0.5, now, 'LEVEL ' + ev.amount);
      if (t) { const tv = v.tvs.get(t.id); if (tv) { tv.levelT = now; tv.look = null; } }
      return;
    }
    case 'xp': {
      if (v.nums.count > 16 || ev.amount < 1) return;
      v.nums.pop(N_XP, ev.amount, ev.x - 0.2, ev.y - 0.6, now);
      return;
    }
    case 'train': {
      for (let i = 0; i < 10; i++) v.parts.emit(P_EMBER, TINTS.gold.g, ev.x + (v.rnd() - 0.5) * 0.7, ev.y, 0.05, 0, 0, 1 + v.rnd(), 0.8, 1);
      return;
    }
    case 'gold': {
      v.nums.pop(N_GOLD, ev.amount, ev.x, ev.y, now);
      return;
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
      const it = v.fx.add(FX_RING, now, 1.1, ev.x, ev.y, 0, TINTS.red); it.r = 2; it.tint2 = TINTS.gold;
      v.warnT = now; v.warnBoss = true;
      return;
    }
    case 'leak': {
      const it = v.fx.add(FX_RING, now, 0.6, ev.x, Math.min(ev.y, v.fight.rows - 0.3), 0, TINTS.red); it.r = 0.9;
      if (now - v.warnT > 4) { v.warnT = now; v.warnBoss = false; } // a pulse, not a strobe while a crowd leaks
      return;
    }
    default: return;
  }
}

function fire(v: View, ev: FightEvent): void {
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  const weapon = t ? t.weapon : ev.weapon;
  if (!weapon) return;
  const now = v.now;
  const st = styleOf(ev.name, weapon, ev.source);
  const tint = st.tint;
  // a mechanic's line or bolt starts where it was launched; the tower's own attack at its muzzle
  const fromTower = !!t && Math.abs(ev.x - t.x) < 0.05 && Math.abs(ev.y - t.y) < 0.05;
  if (fromTower) v.muzzle(t!, mz); else { mz.x = ev.x; mz.y = ev.y; mz.z = 0.2; }
  const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : t ? v.enemyById.get(t.target) : undefined;
  // instant lines carry their real end (r = 1): drawn exactly from start to end, whatever the weapon
  if (ev.r === 1 && st.w !== 'arc') {
    const it = v.fx.add(FX_RAIL, now, weapon === 'railgun' ? 0.42 : 0.32, mz.x, mz.y, mz.z, tint);
    it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = 0.18; it.w = weapon === 'railgun' ? 0.04 : 0.03;
    it.tint2 = st.fam === 'p' ? TINTS.white : st.tint2;
    flash(v, fromTower, tint, 0.1, weapon === 'railgun' ? 0.34 : 0.22);
    return;
  }
  if (st.w === 'arc' || weapon === 'arc') {
    const it = v.fx.add(FX_BOLT, now, 0.17, mz.x, mz.y, mz.z, tint);
    it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e); it.w = fromTower ? 0.032 : 0.026; it.big = fromTower;
    if (st.fam === 'h') it.tint2 = TINTS.purple;
    flash(v, fromTower, tint, 0.08, 0.22);
    return;
  }
  if (!fromTower) return; // a mechanic's projectile: its flight is drawn from the projectile itself
  const lots = v.impacts >= MAX_IMPACTS;
  switch (weapon) {
    case 'gunner': {
      if (lots && t!.shots % 3) return;
      flash(v, fromTower, tint, 0.06, st.fam === 'p' ? 0.2 : 0.26);
      return;
    }
    case 'cannon': flash(v, fromTower, tint, 0.12, 0.42); v.smoke(3, mz.x, mz.y, mz.z, 0.45); return;
    case 'missile': flash(v, fromTower, tint, 0.08, 0.24); v.smoke(1, mz.x, mz.y, mz.z, 0.35); return;
    case 'railgun': flash(v, fromTower, tint, 0.1, 0.3); return;
    case 'beam': if (t!.shots % 20 === 1) flash(v, fromTower, tint, 0.1, 0.22); return;
  }
}

/** A shell, bomblet, missile or rocket that ended its flight without hitting anyone itself: a burst there. */
function land(v: View, ev: FightEvent): void {
  const t = ev.tower >= 0 ? v.fight.tower(ev.tower) : null;
  const weapon = t ? t.weapon : ev.weapon ?? 'cannon';
  const st = styleOf(ev.name, weapon, ev.source);
  const small = ev.name.includes('bomblet') || ev.name.includes('rocket') || ev.name.includes('pod');
  const r = small ? 0.3 : weapon === 'cannon' ? 0.5 : 0.38;
  const it = v.fx.add(FX_BLAST, v.now, 0.45, ev.x, ev.y, 0, st.tint); it.r = r;
  if (st.fam === 'h') it.tint2 = TINTS.purple;
  v.sparks(small ? 4 : 7, st.tint, ev.x, ev.y, 0.1, 2.6, 0, Math.PI, 0.3);
  v.smoke(small ? 1 : 2, ev.x, ev.y, 0.1, r, true);
  if (!small && v.fx.counts[FX_SCORCH] < (v.low ? 0 : 6)) { const s = v.fx.add(FX_SCORCH, v.now, 1.6, ev.x, ev.y, 0, st.tint); s.r = r * 0.6; }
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


