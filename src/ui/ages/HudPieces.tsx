// HUD pieces: world age with waves until it advances and a progress bar, tech level chip,
// waiting level-up perk badge, towers-with-pending-picks badge. Plus a row that lays them out.
import { AgeBadge } from './common';
import { PerkI, PickI, SkullI } from './glyphs';
import { ageName, clampAge } from './helpers';
import type { AgeIndex } from './types';

export interface WorldAgeProps {
  /** Current wave (1-based). */
  wave: number;
  /** Waves per world age (30). */
  per: number;
  /** First wave of this world age (the world clock's; default a * per + 1, a clock starting in the Stone Age). */
  first?: number;
  /** World age now (normally floor((wave - 1) / per), passed in so the game stays the source). */
  age: AgeIndex;
  /** Age boss of this age, shown when the current wave is the boss wave. */
  bossName?: string;
  onClick?: () => void;
}

/** "MEDIEVAL AGE" / "16 waves to Industrial" + bar. In the Future: "endless". */
export function WorldAge({ wave, per, age, first, bossName, onClick }: WorldAgeProps) {
  const a = clampAge(age);
  const start = first !== undefined && first > 0 ? first : a * per + 1;
  const next = start + per;
  const left = Math.max(0, next - Math.max(wave, start));
  const frac = a >= 5 ? 1 : Math.max(0, Math.min(1, (Math.max(wave, start) - start) / per));
  const bossWave = a < 5 && wave === next - 1;
  const line2 = a >= 5 ? 'Endless'
    : bossWave ? <><SkullI size={11} />{bossName ?? 'Age boss'}</>
      : <><b class="ag-tab">{left}</b> <span class="ag-wa-w">{left === 1 ? 'wave' : 'waves'} </span>to {ageName(a + 1)}</>;
  const label = a >= 5 ? 'World: Future Age, endless'
    : `World: ${ageName(a)} Age, ${bossWave ? `boss wave${bossName ? `, ${bossName}` : ''}` : `${left} waves until the ${ageName(a + 1)} Age`}`;
  const inner = (
    <>
      <span class="ag-wa-top">
        <AgeBadge age={a} size="xs" />
        <span class="ag-wa-name">{ageName(a).toUpperCase()}</span>
      </span>
      <span class={'ag-wa-l2' + (bossWave ? ' boss' : '')}>{line2}</span>
      <span class="ag-wa-bar"><i style={{ transform: `scaleX(${frac})` }} /></span>
    </>
  );
  return onClick
    ? <button class="ag-wa" aria-label={label} onClick={onClick}>{inner}</button>
    : <div class="ag-wa" role="group" aria-label={label}>{inner}</div>;
}

/** "TECH" + pips + age name: the highest age any of the player's towers has reached. */
export function TechChip({ tech, onClick }: { tech: AgeIndex; onClick?: () => void }) {
  const inner = (
    <>
      <span class="ag-lbl">TECH</span>
      <span class="ag-tech-v"><AgeBadge age={tech} size="xs" /><span class="ag-tech-n">{ageName(tech)}</span></span>
    </>
  );
  const label = `Tech level: ${ageName(tech)}`;
  return onClick
    ? <button class="ag-tech" aria-label={label} onClick={onClick}>{inner}</button>
    : <div class="ag-tech" role="group" aria-label={label}>{inner}</div>;
}

/** Waiting level-up perk picks. Hidden at zero. */
export function PerkBadge({ count, epic, onClick }: { count: number; epic?: boolean; onClick: () => void }) {
  if (count <= 0) return null;
  return (
    <button class={'ag-hbadge perk' + (epic ? ' epic' : '')} onClick={onClick}
      aria-label={`${count} ${epic ? 'perk picks waiting, one epic' : count === 1 ? 'perk pick waiting' : 'perk picks waiting'}. Choose now`}>
      <PerkI size={16} /><b class="ag-tab">{count}</b><span class="ag-hbadge-t">{count === 1 ? 'perk' : 'perks'}</span>
    </button>
  );
}

/** Towers with banked ability picks. Tapping selects the next such tower. Hidden at zero. */
export function PicksBadge({ count, onClick }: { count: number; onClick: () => void }) {
  if (count <= 0) return null;
  return (
    <button class="ag-hbadge picks" onClick={onClick}
      aria-label={`${count} ability ${count === 1 ? 'pick' : 'picks'} waiting. Show the next tower`}>
      <PickI size={16} /><b class="ag-tab">{count}</b><span class="ag-hbadge-t">{count === 1 ? 'pick' : 'picks'}</span>
    </button>
  );
}

/** One 48 pt row with all four pieces (for the wave row or under the HUD). */
export function AgesHudRow(p: WorldAgeProps & {
  tech: AgeIndex; perks: number; epicPerk?: boolean; picks: number;
  onPerks: () => void; onPicks: () => void; onTech?: () => void;
}) {
  return (
    <div class="ag-hudrow">
      <WorldAge wave={p.wave} per={p.per} age={p.age} bossName={p.bossName} onClick={p.onClick} />
      <TechChip tech={p.tech} onClick={p.onTech} />
      <PerkBadge count={p.perks} epic={p.epicPerk} onClick={p.onPerks} />
      <PicksBadge count={p.picks} onClick={p.onPicks} />
    </div>
  );
}
