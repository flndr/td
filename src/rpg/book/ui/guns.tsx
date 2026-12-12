// The guns' rhythm (in the weapons' introduction, chapter 3): the six guns at level 1 side by side, each gun's rhythm
// band, the Speed lane, salvos with the Gunner as second weapon, and the three numbers of the damage pipeline (armour
// ignored, against shields, wind-up). Read from the weapons' data (WeaponDef.band and base, the lanes, the pairings
// with the Gunner) and the fight's rules; the sentences around them are the book's.
import type { JSX } from 'preact';
import type { WeaponId } from '../../contract';
import { shapeOf } from '../../ui/shape';
import { STATS, W, WEAPON_IDS, pairOf, wname } from '../derive';
import { SHIELD_MULT, WINDUP_PAUSE, defaultMode, num, pct, pipeline, tiles } from '../foes';

/** A gun's level-1 numbers: shots a second, damage a hit, how many at once (a salvo), range in tiles, continuous. */
export function level1(w: WeaponId): { rate: number; damage: number; salvo: number; range: number; continuous: boolean } {
  const d = W(w);
  const b = d?.base ?? {};
  const salvo = (d?.directDps?.times ?? []).map((id) => STATS.get(id)).find((s) => s && !s.unit && (s.base ?? 0) > 1)?.base ?? 1;
  return { rate: b.rate ?? 0, damage: b.damage ?? 0, salvo, range: tiles(b.range ?? 0), continuous: d?.directDps?.formula === 'continuous' };
}
const stat = (w: WeaponId, id: string): number => Number(W(w)?.base?.[id] ?? pipeline(id));
const speedStep = (w: WeaponId): string => shapeOf(w)?.lanes.find((l) => l.lane === 'speed')?.ranks[0]?.text ?? '';

export function GunsTable(): JSX.Element {
  return (
    <table class="bk-gun-t bk-l1">
      <thead><tr><th scope="col">Gun</th><th scope="col">Shots a second</th><th scope="col">Damage a hit</th><th scope="col">Range, tiles</th></tr></thead>
      <tbody>
        {WEAPON_IDS.map((w) => {
          const g = level1(w);
          return (
            <tr key={w}>
              <th scope="row">{wname(w)}</th>
              <td>{g.continuous ? 'steady beam' : g.salvo > 1 ? `${num(g.rate)} salvos of ${g.salvo}` : num(g.rate)}</td>
              <td>{g.continuous ? `${num(g.damage)} a second` : num(g.damage)}</td>
              <td>{num(g.range)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function RhythmSection(): JSX.Element {
  return (
    <div class="bk-rhythm">
      <h3 id="guns-rhythm">Six guns, six rhythms</h3>
      <p>Each gun fires to its own beat: a hose of small bullets at one end, one huge slug every few seconds at the other. The six at level 1, before any point is spent:</p>
      <GunsTable />
      <ul class="bk-bullets">
        <li><b>A band nothing breaks.</b> Each gun's shots a second stay inside its band, whatever lanes, forms, second weapons, synergies or elements are bought. Fire rate bought beyond the band is not lost: it becomes damage per shot at the same worth. A form may have a band of its own (chapter 3).</li>
        <li><b>The Speed lane on the slow guns</b> is half fire rate, half damage per shot; on the Gunner it stays fire rate.</li>
        <li><b>The Gunner as a second weapon</b> adds salvos on a slow gun (several shells, slugs, missiles or bolts at once, then the gun's normal pause), never a faster stream.</li>
        <li><b>Armour and shields.</b> Some guns ignore part of an enemy's armour, and each gun has its own multiplier against shields (below). A tower's total against shields stays between x{num(SHIELD_MULT.min)} and x{num(SHIELD_MULT.max)}.</li>
        <li><b>Wind-up.</b> A gun with a wind-up needs that long before its first shot after a pause (no target for {num(WINDUP_PAUSE)} s or more).</li>
      </ul>
      <div class="bk-rguns">
        {WEAPON_IDS.map((w) => {
          const d = W(w);
          const band = d?.band;
          const gun = pairOf(w, 'gunner');
          const pen = stat(w, 'armourPen'), sh = stat(w, 'shieldMult'), wind = stat(w, 'windUp');
          return (
            <article key={w} class="bk-rgun">
              <h4>{wname(w)}</h4>
              <dl>
                <div><dt>Band</dt><dd>{band ? bandText(band, level1(w).salvo > 1) : 'none: a steady beam'}</dd></div>
                <div><dt>Speed lane</dt><dd>{speedStep(w)} a step</dd></div>
                {gun ? <div><dt>With the Gunner</dt><dd>{gun.name}: {gun.gateway?.text}</dd></div> : null}
                <div><dt>Armour ignored</dt><dd>{pen > 0 ? pct(pen) : 'none'}</dd></div>
                <div><dt>Against shields</dt><dd>x{num(sh)}</dd></div>
                {wind > 0 ? <div><dt>Wind-up</dt><dd>{num(wind)} s</dd></div> : null}
                <div><dt>Starts on</dt><dd>{defaultMode(w)}</dd></div>
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/** "0.8 to 1.2 a second" for a form or gun with a band; '' without. */
export const bandText = (band: { min: number; max: number } | undefined, salvos = false): string => (band ? `${num(band.min)} to ${num(band.max)} ${salvos ? 'salvos' : 'shots'} a second` : '');
