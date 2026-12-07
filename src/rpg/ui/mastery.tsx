// Screen: choosing the secondary mastery. The five other weapons in a grid; the chosen candidate is PREVIEWED
// as what it does with this tower's primary (the pairing), before anything is spent. Confirm spends the gateway's
// points through pickSecondary().
import type { JSX } from 'preact';
import type { WeaponId } from '../contract';
import { RULES, WEAPONS } from '../data';
import { secondaryOptions } from '../model';
import { Glyph } from './bridge';
import { Frame, Points, wname } from './common';
import { IcCheck, IcLock, IcStar } from './icons';
import { Portrait } from './portrait';
import { useUi } from './ctx';

export function Mastery(): JSX.Element {
  const ui = useUi();
  const { candidate } = ui;
  const s = ui.sheet.value;
  const b = ui.build.value;
  const opts = secondaryOptions(b);
  const pickId: WeaponId | null = candidate.value && opts.some((o) => o.weapon === candidate.value) ? candidate.value : opts[0]?.weapon ?? null;
  const pick = opts.find((o) => o.weapon === pickId) ?? null;
  const gw = pick ? WEAPONS[pick.weapon].secondary.nodes[0] : undefined;
  const cost = gw?.cost[0] ?? RULES.gateway.cost;
  const already = b.secondary;
  const confirm = (): void => {
    if (pick && ui.pick(pick.weapon)) { ui.say(`${wname(pick.weapon)} mastery unlocked.`); ui.go('trees', 'secondary'); }
  };
  return (
    <Frame title="Secondary mastery" sub={`for the ${s.weapon.name}${s.spec ? ' · ' + s.spec.keystoneName : ''}`} onBack={() => ui.back()}
      right={<Points free={s.pointsFree} />}
      foot={pick && (
        <>
        {!already && !pick.can && pick.blockers[0] && <p class="rp-foot-why"><IcLock size={13} /> {pick.blockers[0]}</p>}
        <button type="button" class="rp-btn rp-btn-purple rp-wide" disabled={!pick.can || !!already} onClick={confirm}>
          {already ? `${wname(already)} is fitted` : `Unlock ${wname(pick.weapon)} mastery`}
          {!already && <span class="rp-cost"><IcStar size={14} /> {cost}</span>}
        </button>
        </>
      )}>
      {already && (
        <p class="rp-warn">This tower already has the {wname(already)} mastery. {ui.host.reset ? 'Reset its points on the tower page to choose another.' : 'It stays for this tower.'}</p>
      )}
      <div class="rp-sgrid" role="radiogroup" aria-label="Secondary weapon">
        {opts.map((o) => {
          const on = o.weapon === pickId;
          const note = already === o.weapon ? 'Fitted' : !o.pair ? 'Not designed' : o.can ? 'Ready' : 'Locked';
          return (
            <button key={o.weapon} type="button" role="radio" aria-checked={on} class={`rp-scell${on ? ' is-on' : ''}${o.can ? '' : ' is-locked'}`}
              onClick={() => { candidate.value = o.weapon; }}>
              <Glyph id={o.weapon} size={28} />
              <b>{wname(o.weapon)}</b>
              <span>{!o.can && !already ? <IcLock size={11} /> : on ? <IcCheck size={11} /> : null}{note}</span>
            </button>
          );
        })}
      </div>
      {pick && (
        <section class="rp-preview" aria-live="polite">
          <div class="rp-preview-top">
            <Portrait weapon={b.weapon} spec={s.spec?.id ?? null} secondary={pick.weapon} class="rp-preview-pic" frame={0.8}
              label={`${s.weapon.name} with ${wname(pick.weapon)} hardware`} />
            <div>
              <span class="rp-lbl">{s.weapon.name} + {wname(pick.weapon)}</span>
              <h2 class="rp-pairname is-purple">{pick.pair ? pick.pair.name : 'Not designed yet'}</h2>
              {pick.pair && <p class="rp-role">{pick.pair.role}</p>}
            </div>
          </div>
          {pick.pair ? (
            <>
              <p class="rp-pairtext">{pick.pair.text}</p>
              <ul class="rp-bullets">{pick.pair.bullets.map((x) => <li key={x}><IcCheck size={14} />{x}</li>)}</ul>
              <div class="rp-atonce"><span class="rp-lbl">At once, with the gateway</span><p>{pick.pair.gateway.text}</p></div>
            </>
          ) : (
            <p class="rp-pairtext">Nobody has designed what {wname(pick.weapon)} does on a {s.weapon.name} yet. Its signature: {WEAPONS[pick.weapon].secondary.signature}.</p>
          )}
          <div class="rp-costline">
            <span><IcStar size={13} /> {cost} points</span>
            <span>from level {RULES.gateway.level}</span>
            <span>this tower: level {b.level}, <IcStar size={12} /> {s.pointsFree} free</span>
          </div>
          {!already && pick.blockers.map((x) => <p key={x} class="rp-block"><IcLock size={13} /> {x}</p>)}
        </section>
      )}
    </Frame>
  );
}
