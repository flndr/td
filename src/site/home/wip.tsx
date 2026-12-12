// The "work in progress" plate under the landing page's hero: a workshop sign in the game's own look. Hazard
// stripes that drift, a tower being built (the game's portrait, drawn as a blueprint and filled in from the
// ground up by a scan line), and four status lights for what is in and what still moves.
// The four lines are written here by hand: change them when the state changes. The README shows the same plate
// as a picture (src/site/assets/rpg/wip-sign.png), taken from this component by scripts/wip-sign.cjs.
import './wip.css';
import { RPG } from 'virtual:site-rpg';
import { Tower } from './tower';

type State = 'in' | 'moving' | 'open';
/** What stands where: 'in' (done, green), 'moving' (being worked on, amber, pulsing), 'open' (not checked yet). */
const STATUS: { label: string; word: string; state: State }[] = [
  { label: 'Lanes, forms, pairings', word: 'In', state: 'in' },
  { label: 'Eight elements', word: 'New', state: 'in' },
  { label: '13 enemies, 6 bosses, 100 waves', word: 'New', state: 'in' },
  { label: 'Balance', word: 'Tuning', state: 'moving' },
  { label: 'Second-weapon hardware', word: 'Rendering', state: 'moving' },
  { label: 'On a real phone', word: 'Plays', state: 'in' },
];

export function WipSign() {
  const b = __SITE_BUILD__;
  // the tower on the plate: a specialized Gunner with a second weapon's hardware where that picture exists
  const key = ['gunner/rapid+arc', 'gunner/rapid', 'gunner/plain'].find((k) => RPG.portraits[k]) ?? 'gunner/plain';
  return (
    <section class="wip-sec" aria-label="Work in progress">
      <div class="s-wrap">
        <div class="wip" id="wip-sign">
          <i class="wip-stripe" aria-hidden="true" />
          <div class="wip-in">
            <div class="wip-bay" aria-hidden="true">
              <div class="wip-plan"><Tower k={key} label="" frame={0.86} /></div>
              <div class="wip-real"><Tower k={key} label="" frame={0.86} /></div>
              <i class="wip-scan" />
            </div>
            <div class="wip-copy">
              <span class="wip-kick">Early build</span>
              <h2 class="wip-h">Work in progress</h2>
              <p class="wip-p">Playable from the first wave on. Numbers, art and sound are still moving.</p>
              <p class="wip-build">build <code>{b.commit}</code> · {b.date}</p>
            </div>
            <ul class="wip-status">
              {STATUS.map((s) => (
                <li key={s.label} class={'is-' + s.state}>
                  <i aria-hidden="true" /><span>{s.label}</span><b>{s.word}</b>
                </li>
              ))}
            </ul>
          </div>
          <i class="wip-stripe" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
