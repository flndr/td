// Top two rows: HUD (wave, gate strength, gold, speed, pause) and the wave row (level, preview, send).
import { computed, useSignalEffect } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { CanvasIcon } from './CanvasIcon';
import { enemyName, fmt } from './data';
import { GateIcon, GoldIcon, PauseIcon, PlayIcon, SendIcon, SkullIcon } from './icons';
import {
  act, bonus, bossBar, canCall, clock, countdown, epicWaiting, gold, paused, goldBump, level, lifeHit, lifeLoss, lives, maxLives, perksWaiting, picksWaiting,
  preview, speed, started, techLevel, wave, wavesToAdvance, worldAge, xpFrac,
} from './store';
import { PerkBadge, PicksBadge, TechChip, WorldAge } from './ages';
import { AGES, clockFirstWave, clockLastWave } from '../data/ages';
import * as M from './machines/store';
import { MachineBadges, MachineWorld } from './machines/MachineHud';

const goldText = computed(() => fmt(gold.value));
const livesText = computed(() => fmt(Math.max(0, lives.value)));
// Gate strength: a number with a small bar (current of maximum) that turns gold, then red, as it runs low.
const gateFrac = computed(() => (maxLives.value > 0 ? Math.max(0, Math.min(1, lives.value / maxLives.value)) : 1));
const gateStyle = computed(() => `transform: scaleX(${gateFrac.value})`);
const gateTone = computed(() => (gateFrac.value > 0.6 ? 'ok' : gateFrac.value > 0.3 ? 'low' : 'crit'));
const waveText = computed(() => fmt(Math.max(1, wave.value)));
const speedText = computed(() => `${speed.value}x`);
const speedLabel = computed(() => `Game speed ${speed.value} times. Tap to change.`);
const xpStyle = computed(() => `transform: scaleX(${Math.max(0, Math.min(1, xpFrac.value))})`);
const levelText = computed(() => fmt(level.value));
const countText = computed(() => (isFinite(countdown.value) ? `${Math.max(0, Math.ceil(countdown.value))}s` : ''));
const bonusText = computed(() => `+${fmt(bonus.value)}`);

// Plays a one-shot Web Animation whenever `trigger` changes (never on first run).
function useKick(trigger: { value: number }, frames: Keyframe[], ms: number) {
  const ref = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useSignalEffect(() => {
    void trigger.value;
    if (first.current) { first.current = false; return; }
    const el = ref.current;
    if (el && typeof el.animate === 'function') el.animate(frames, { duration: ms, easing: 'ease-out' });
  });
  return ref;
}

const BUMP: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }];
const SHAKE: Keyframe[] = [
  { transform: 'translateX(0)', color: 'var(--life)' },
  { transform: 'translateX(-4px)', color: '#fff' },
  { transform: 'translateX(4px)' },
  { transform: 'translateX(-3px)' },
  { transform: 'translateX(2px)' },
  { transform: 'translateX(0)', color: 'var(--life)' },
];

export function Hud() {
  const goldRef = useKick(goldBump, BUMP, 220);
  const lifeRef = useKick(lifeHit, SHAKE, 360);
  return (
    <header class="hud">
      <div class="hud-wave" aria-label="Wave">
        <span class="lbl">WAVE</span>
        <span class="big">{waveText}</span>
      </div>
      <div class={'hud-stat lives gate ' + gateTone.value} aria-label={`Gate strength ${livesText.value} of ${fmt(maxLives.value)}`}>
        <GateIcon size={15} />
        <span class="gate-col">
          <span class="gate-lbl">GATE</span>
          <span ref={lifeRef} class="num">{livesText}</span>
          <span class="gate-bar"><span class="gate-fill" style={gateStyle} /></span>
        </span>
        {lifeLoss.value && <span class="life-loss" key={lifeLoss.value.key} aria-hidden="true">-{fmt(lifeLoss.value.n)}</span>}
      </div>
      <div class="hud-stat gold">
        <GoldIcon size={14} />
        <span ref={goldRef} class="num" aria-label="Gold">{goldText}</span>
      </div>
      {/* Short screens: no ages row, so the tech level sits here (pips and age; pips only on very narrow ones). */}
      {!M.on.value && <div class="short-only short-tech"><TechChip tech={techLevel.value} onClick={() => act().openRef({ fromTower: false })} /></div>}
      <div class="hud-btns">
        <button class="btn sq speed" aria-label={speedLabel} onClick={() => act().cycleSpeed()}>{speedText}</button>
        <button class={'btn sq' + (paused.value ? ' on' : '')} aria-label={paused.value ? 'Resume' : 'Pause'} onClick={() => act().togglePause()}>
          {paused.value ? <PlayIcon /> : <PauseIcon />}
        </button>
      </div>
    </header>
  );
}

// World age with the waves until it advances, tech level, and the badges for waiting picks and perks.
function World() {
  if (M.on.value) return <MachineWorld />; // the tree's three ages, and what each opens
  const a = worldAge.value;
  // The component counts from the wave number; the game's wavesToAdvance is the source of truth, so the
  // wave passed in is the one that makes the component's count agree with it.
  const left = wavesToAdvance.value;
  const ck = clock.value;
  const last = clockLastWave(ck, a); // the age-boss wave of this age on the game's clock
  const w = isFinite(left) && a < 5 ? last + 1 - Math.max(1, left) : Math.max(1, wave.value);
  const bossNow = isFinite(left) && left === 0;
  return (
    <WorldAge wave={bossNow ? last : w} per={ck.ageWaves} first={clockFirstWave(ck, a)} age={a}
      bossName={AGES[a]?.boss} onClick={() => act().openRef({ fromTower: false })} />
  );
}

export function Badges() {
  if (M.on.value) return <MachineBadges />; // item picks, the stash, machines with points
  return (
    <>
      <PerkBadge count={perksWaiting.value} epic={epicWaiting.value > 0} onClick={() => act().openPerks()} />
      <PicksBadge count={picksWaiting.value} onClick={() => act().nextPickTower()} />
    </>
  );
}

/** Tall screens: its own row. Short screens hide it and show a compact copy in the wave row. */
export function AgesRow() {
  return (
    <div class="ag-hudrow agesrow">
      <World />
      {!M.on.value && <TechChip tech={techLevel.value} onClick={() => act().openRef({ fromTower: false })} />}
      <Badges />
    </div>
  );
}

/** In the wave row while a boss or champion is out: health left as a bar and a number. */
function BossBar() {
  const b = bossBar.value;
  if (!b) return null;
  return (
    <div class={'boss-bar' + (b.age ? ' age' : '')} role="status" aria-label={`${b.name}: ${Math.ceil(b.frac * 100)}% health left`}>
      <span class="boss-row">
        <span class="boss-n">{b.name}</span>
        <span class="boss-v">{fmt(b.left)}<span class="boss-of"> / {fmt(b.max)}</span></span>
      </span>
      <span class="boss-track"><span class="boss-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, b.frac))})` }} /></span>
    </div>
  );
}

function Preview() {
  const p = preview.value;
  if (!p) return <div class="pv" />;
  // Kinds that explain a hard wave come first, marked: armour (Brutes, Wardens) and Menders.
  const key = (t: string): number => (p.healers && t === 'healer' ? 0 : p.armoured && (t === 'brute' || t === 'shield') ? 1 : 2);
  const groups = p.groups.filter((g) => g.type !== 'boss').sort((a, b) => key(a.type) - key(b.type)).slice(0, p.boss ? 2 : 3);
  const mark = (t: string): string => (t === 'healer' ? ' heal' : (t === 'brute' || t === 'shield') && p.armoured ? ' arm' : '');
  const traits = [p.armoured ? 'armoured' : '', p.healers ? 'with Menders' : ''].filter(Boolean).join(', ');
  return (
    <div class={'pv' + (p.armoured ? ' armoured' : '') + (p.healers ? ' healers' : '')}
      aria-label={`Next wave ${p.wave}${traits ? ` (${traits})` : ''}: ${p.groups.map((g) => `${g.count} ${enemyName(g.type)}`).join(', ')}`}>
      <span class="pv-lbl"><span>NEXT<b>{p.wave}</b></span></span>
      {p.boss && (
        <span class="pv-boss"><SkullIcon size={13} />BOSS</span>
      )}
      {groups.map((g) => (
        <span class={'pv-g' + mark(g.type)} key={g.type}>
          <CanvasIcon kind="enemy" type={g.type} size={16} />
          <span>{g.count}</span>
        </span>
      ))}
    </div>
  );
}

export function WaveRow() {
  const go = started.value;
  return (
    <div class="waverow">
      <div class="lvl" aria-label="Player level">
        <span class="lvl-n"><span class="lbl">LV</span>{levelText}</span>
        <span class="xpbar"><span class="xpfill" style={xpStyle} /></span>
      </div>
      <div class="short-only short-world"><World /></div>
      {/* While a boss or champion is out its health bar takes the preview's place (never over the board). */}
      {bossBar.value ? <BossBar /> : <Preview />}
      <div class="short-only short-badges"><Badges /></div>
      {go ? (
        <button class={'btn send' + (canCall.value ? '' : ' poor')} aria-label="Send the next wave now for bonus gold" onClick={() => act().sendWave()}>
          <span class="send-top"><SendIcon size={12} />{countText}</span>
          <span class="send-bonus"><GoldIcon size={10} />{bonusText}</span>
        </button>
      ) : (
        <button class="btn start" aria-label="Start the first wave" onClick={() => act().sendWave()}>
          START
        </button>
      )}
    </div>
  );
}
