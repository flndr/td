// Top two rows: HUD (wave, lives, gold, speed, pause) and the wave row (level, preview, send).
import { computed, useSignalEffect } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { CanvasIcon } from './CanvasIcon';
import { enemyName, fmt } from './data';
import { GoldIcon, HeartIcon, PauseIcon, PlayIcon, SendIcon, SkullIcon } from './icons';
import {
  act, bonus, canCall, countdown, gold, paused, goldBump, level, lifeHit, lives, preview, speed, started, wave, xpFrac,
} from './store';

const goldText = computed(() => fmt(gold.value));
const livesText = computed(() => fmt(Math.max(0, lives.value)));
const waveText = computed(() => String(Math.max(1, wave.value)));
const speedText = computed(() => `${speed.value}x`);
const speedLabel = computed(() => `Game speed ${speed.value} times. Tap to change.`);
const xpStyle = computed(() => `transform: scaleX(${Math.max(0, Math.min(1, xpFrac.value))})`);
const levelText = computed(() => String(level.value));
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
      <div class="hud-stat lives">
        <HeartIcon size={14} />
        <span ref={lifeRef} class="num" aria-label="Lives">{livesText}</span>
      </div>
      <div class="hud-stat gold">
        <GoldIcon size={14} />
        <span ref={goldRef} class="num" aria-label="Gold">{goldText}</span>
      </div>
      <div class="hud-btns">
        <button class="btn sq speed" aria-label={speedLabel} onClick={() => act().cycleSpeed()}>{speedText}</button>
        <button class={'btn sq' + (paused.value ? ' on' : '')} aria-label={paused.value ? 'Resume' : 'Pause'} onClick={() => act().togglePause()}>
          {paused.value ? <PlayIcon /> : <PauseIcon />}
        </button>
      </div>
    </header>
  );
}

function Preview() {
  const p = preview.value;
  if (!p) return <div class="pv" />;
  const groups = p.groups.filter((g) => g.type !== 'boss').slice(0, p.boss ? 2 : 3);
  return (
    <div class="pv" aria-label={`Next wave ${p.wave}: ${p.groups.map((g) => `${g.count} ${enemyName(g.type)}`).join(', ')}`}>
      <span class="pv-lbl"><span>NEXT<b>{p.wave}</b></span></span>
      {p.boss && (
        <span class="pv-boss"><SkullIcon size={13} />BOSS</span>
      )}
      {groups.map((g) => (
        <span class="pv-g" key={g.type}>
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
      <Preview />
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
