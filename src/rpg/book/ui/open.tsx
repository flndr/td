// Chapter 13: what is still open. Nothing has been tuned (the numbers are the design's), which enemies and bosses the
// board still draws with a stand-in (read from the baked art), and the owner's table of guns against enemies as the
// design target, not a measurement.
import type { JSX } from 'preact';
import type { WeaponId } from '../../contract';
import { ARCHETYPE_MARKS } from '../../art/enemy-marks';
import { ARCHETYPE_IDS, BOSS_IDS, ENEMIES, OFFSPRING_IDS, ownArt } from '../foes';
import { SIGNS, TARGET } from '../plan';
import { TABLE_COLS } from '../spec';
import { wname } from '../derive';
import { Mark } from './mark';

export function OpenChapter(): JSX.Element {
  const stand = [...ARCHETYPE_IDS, ...OFFSPRING_IDS, ...BOSS_IDS].filter((id) => !ownArt(id)).map((id) => ENEMIES[id].name);
  return (
    <section id="open" class="bk-chapter bk-open-ch">
      <p class="bk-kicker">Chapter 13</p>
      <h2>Still open</h2>
      <ul class="bk-bullets">
        <li><b>Nothing has been tuned.</b> Every number of the enemies, waves, bosses and guns is the design's, as written down. The owner asked for no balance passes; play will show what needs to move.</li>
        <li><b>Art.</b> {stand.length ? <>Still drawn on the board with a stand-in until their own art is baked: {stand.join(', ')}. The pictures in this book are the concept models.</> : <>Every enemy and boss is drawn with its own art. The pictures in this book are the concept models.</>}</li>
        <li><b>The owner's table below is a target</b>, not a measurement: what each gun should do against each enemy. It has not been measured.</li>
      </ul>
      <h3 id="open-table">The owner's table: guns against enemies <span class="bk-nh-tag">target</span></h3>
      <p>Arc and Beam share one column: where it says ++ or +, at least one of the two should reach it (a small word names the one the owner meant). The {wname('plasma')} column is the owner's own, from the enemy specification; each of its grades comes from a mechanic of the gun, never from a bonus against a named enemy.</p>
      <div class="bk-mxbox" role="region" aria-label="The owner's table, scrolls sideways" tabIndex={0}>
      <table class="bk-mx">
        <thead>
          <tr><th scope="col"><span class="bk-vh">Enemy</span></th>{TABLE_COLS.map((c) => <th key={c.id} scope="col">{c.weapons.map((w) => wname(w as WeaponId).split(' ')[0]).join(' + ')}</th>)}</tr>
        </thead>
        <tbody>
          {ARCHETYPE_IDS.filter((a) => TARGET[a]).map((a) => {
            const t = TARGET[a];
            return (
              <tr key={a}>
                <th scope="row"><Mark svg={ARCHETYPE_MARKS[a]} size={13} />{ENEMIES[a].name}</th>
                {TABLE_COLS.map((c) => {
                  const g = c.grade(a, ENEMIES[a].name);
                  const s = SIGNS[g];
                  return <td key={c.id} class={`s-${s?.cls ?? 'n'}`} title={s ? `${c.weapons.map((w) => wname(w as WeaponId)).join(' or ')} against ${ENEMIES[a].name}: ${s.word}` : ''}>{s?.show ?? g}{c.id === 'ab' && t[5] ? <small>{t[5]}</small> : null}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <p class="bk-mx-key">{Object.entries(SIGNS).map(([k, s]) => <span key={k}><b class={`s-${s.cls}`}>{s.show}</b>{s.word}</span>)}</p>
    </section>
  );
}
