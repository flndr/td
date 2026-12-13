// Screen: the roster. Example towers to open at once, the seven weapons to start a tower from, the later ones.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { LATER_WEAPONS, PATHS, WEAPON_IDS } from '../contract';
import { WEAPONS } from '../data';
import { sheet } from '../model';
import { Frame } from './common';
import { examples } from './examples';
import { IcNext, IcStar } from './icons';
import { Portrait } from './portrait';
import { build, newTower, openTower, reopen } from './store';

export function Roster(): JSX.Element {
  const ex = useMemo(() => examples(), []);
  const b = build.value;
  let cont: string | null = null;
  try { if (b) cont = `${sheet(b).weapon.name} · level ${b.level}`; } catch { cont = null; }
  return (
    <Frame title="Towers" sub="Every tower is a build"
      foot={cont
        ? <button type="button" class="rp-btn rp-btn-cyan rp-wide" onClick={reopen}>Continue: {cont}<IcNext /></button>
        : <p class="rp-foot-note">Pick a weapon to start a tower at level 1, or open a ready example.</p>}>
      {ex.length > 0 && (
        <section class="rp-sec">
          <h2 class="rp-h2">Ready examples <span>max level, built by the rules</span></h2>
          <div class="rp-exlist">
            {ex.map((e) => {
              const s = sheet(e.build);
              return (
                <button key={e.id} type="button" class="rp-ex" onClick={() => openTower(e.build)}>
                  <Portrait weapon={e.build.weapon} spec={s.spec?.id ?? null} secondary={e.build.secondary} class="rp-ex-pic" frame={56 / 74} label={e.title} />
                  <span class="rp-ex-t"><b>{e.title}</b><span>{e.sub}</span></span>
                  <span class="rp-ex-n"><span class="rp-lbl">DPS</span><b class="rp-num">{e.dps}</b><span class="rp-lbl">Lv {e.build.level}</span></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section class="rp-sec">
        <h2 class="rp-h2">New tower <span>one weapon for life</span></h2>
        <div class="rp-wgrid">
          {WEAPON_IDS.map((w) => {
            const d = WEAPONS[w];
            return (
              <button key={w} type="button" class="rp-wcard" onClick={() => newTower(w)}>
                <Portrait weapon={w} spec={null} secondary={null} class="rp-wcard-pic" frame={0.56} label={d.name} />
                <b>{d.name}</b>
                <span class="rp-wcard-l">{d.line}</span>
                <span class="rp-wcard-p">{PATHS[w].map((p) => p.keystoneName).join(' · ')}</span>
                {d.stub && <span class="rp-tag">placeholder data</span>}
              </button>
            );
          })}
        </div>
      </section>
      <section class="rp-sec">
        <h2 class="rp-h2">Later <span>not in the first roster</span></h2>
        <ul class="rp-later">
          {LATER_WEAPONS.map((w) => <li key={w.id}><span>{w.name}</span><em>later</em></li>)}
        </ul>
      </section>
      <p class="rp-fine"><IcStar size={12} /> A prototype of the tower screens: no fight yet. Levels can be set freely on each tower.</p>
    </Frame>
  );
}
