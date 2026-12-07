// The fight's damage meter on the tower page: what this tower has really dealt, split by primary weapon, second
// weapon and keystones, with its biggest contributors. It answers "what does my second weapon add?" with the
// fight's own count instead of a sheet number. Shown only where the host has a meter (the game, not the
// prototype page).
import type { JSX } from 'preact';
import { wshortName } from './common';
import { useUi } from './ctx';

const SOURCES = ['primary', 'secondary', 'keystone'] as const;
type Source = (typeof SOURCES)[number];
/** Contributors listed under the bar. */
const ROWS = 5;

export function Meter(): JSX.Element | null {
  const ui = useUi();
  const m = ui.host.meter?.() ?? null;
  if (!m) return null;
  const s = ui.sheet.value;
  const b = ui.build.value;
  const all = m.total.all;
  const label: Record<Source, string> = {
    primary: wshortName(b.weapon),
    secondary: b.secondary ? wshortName(b.secondary) : 'Second weapon',
    keystone: 'Keystones',
  };
  if (all <= 0) {
    return (
      <section class="rp-meter">
        <h2 class="rp-h2">Damage dealt <span>counted in the fight</span></h2>
        <p class="rp-fine">Nothing yet. After a wave this shows what the weapon, a second weapon and the keystones each dealt.</p>
      </section>
    );
  }
  const names = new Map(s.mechanics.map((x) => [x.def.id, x.def.name]));
  const nameOf = (id: string): string => (id === 'direct' ? 'Plain attack' : id === 'other' ? 'Everything else' : names.get(id) ?? pretty(id));
  const shown = SOURCES.filter((k) => k === 'primary' || m.total[k] > 0);
  const rows = m.names.filter((n) => n.total > 0).slice(0, ROWS);
  return (
    <section class="rp-meter">
      <h2 class="rp-h2">Damage dealt <span>counted in the fight</span></h2>
      <div class="rp-meter-top">
        <span><b class="rp-num">{compact(all)}</b> in all</span>
        <span><b class="rp-num">{compact(m.dps)}</b> a second, last {Math.max(1, Math.round(m.window))} s</span>
      </div>
      <div class="rp-meter-bar" role="img" aria-label={shown.map((k) => `${label[k]} ${pct(m.total[k], all)}`).join(', ')}>
        {shown.map((k) => <i key={k} class={`is-${k}`} style={{ flexGrow: Math.max(m.total[k], all * 0.004) }} />)}
      </div>
      <ul class="rp-meter-legend">
        {shown.map((k) => <li key={k} class={`is-${k}`}><i />{label[k]} <b class="rp-num">{pct(m.total[k], all)}</b></li>)}
      </ul>
      {rows.length > 1 && (
        <ol class="rp-meter-rows">
          {rows.map((n) => (
            <li key={n.name} class={`is-${n.source}`}>
              <i /><span>{nameOf(n.name)}</span><b class="rp-num">{pct(n.total, all)}</b><em class="rp-num">{compact(n.total)}</em>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** A share as a whole percent; a share that is there but rounds to nothing shows as "<1%". */
function pct(part: number, all: number): string {
  if (part <= 0 || all <= 0) return '0%';
  const p = (part / all) * 100;
  return p < 1 ? '<1%' : Math.round(p) + '%';
}
/** 950, 12.3k, 1.24M, 3.10B. */
function compact(n: number): string {
  const a = Math.abs(n);
  if (a < 10000) return Math.round(n).toLocaleString('en-US');
  const [div, unit] = a < 1e6 ? [1e3, 'k'] : a < 1e9 ? [1e6, 'M'] : a < 1e12 ? [1e9, 'B'] : [1e12, 'T'];
  const v = n / div;
  return (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)) + unit;
}
/** A name the sheet no longer lists (a mechanic of an earlier build, an effect's own name), made readable. */
function pretty(id: string): string {
  const last = id.split(/[.:]/).pop() ?? id;
  const words = last.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_+]/g, ' ').toLowerCase().trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : id;
}
