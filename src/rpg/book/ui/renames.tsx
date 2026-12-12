// Chapter 12: every upgrade renamed on 12 December 2026, in one place (data: ../renames.ts), and the short note each
// weapon's chapter carries.
import type { JSX } from 'preact';
import type { WeaponId } from '../../contract';
import { REMOVED, RENAMED_ON, RENAMES, renamesFor } from '../renames';
import { jump } from '../state';

export function RenamesChapter(): JSX.Element {
  return (
    <section id="renamed" class="bk-chapter">
      <p class="bk-kicker">Chapter 12</p>
      <h2>Renamed on {RENAMED_ON}</h2>
      <p>The elements brought words of their own (Heat, Voltage, Overload, Pressure and more). The owner decided that one word means one thing in the whole game, so these older upgrades got new names. Only the names changed: no number, no rule. If you miss an upgrade, it is here.</p>
      <ul class="bk-renames">
        {RENAMES.map((r) => (
          <li key={r.old}>
            <p class="bk-ren-n"><s>{r.old}</s><span aria-label="is now"> → </span><b>{r.now}</b></p>
            <p class="bk-ren-w">{r.where} · {r.why}</p>
          </li>
        ))}
        {REMOVED.map((r) => (
          <li key={r.name}>
            <p class="bk-ren-n"><s>{r.name}</s> <span class="bk-small">removed</span></p>
            <p class="bk-ren-w">{r.why}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The short note under a weapon's line: its renamed upgrades (not their numbers' labels) and a way to the list. */
export function RenameNote({ w }: { w: WeaponId }): JSX.Element | null {
  const rs = renamesFor(w).filter((r) => !/number/.test(r.where));
  if (!rs.length) return null;
  return (
    <p class="bk-renote">
      <span class="bk-lbl">Renamed on {RENAMED_ON}</span>
      {rs.map((r, i) => <span key={r.old}>{i ? ', ' : ''}{r.old} is now <b>{r.now}</b></span>)}.{' '}
      <button class="bk-link-btn" onClick={() => jump('renamed')}>All renames</button>
    </p>
  );
}
