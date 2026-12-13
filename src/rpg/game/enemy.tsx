// A tapped enemy: its card in the dock (like a tower's panel: the board keeps its size and nothing covers it) and,
// on a tap of the card, its details in a sheet under the HUD (concept/docs/next/SCREENS.md ui-2a to 2d).
// The card: its mark, name, tier and family, its modifiers' marks; shield and health with their numbers (a boss's
// bar with ticks at its phase marks); its defences as short chips (armour in words and number, repair, the cloak's
// seconds, protection given or received, offspring left); the element statuses (the three fullest, then "+n").
// The details: every one of those in words, with the modifiers' lines and its rule. Names and lines come from the
// enemy data (game/foes.tsx; plain fallbacks until it lands); every field of the fight is read guarded.
import type { JSX } from 'preact';
import { ELEMENT_IDS, type ElementId } from '../contract';
import { ELEMENTS } from '../data';
import { ST_DISRUPTED, ST_FROZEN, ST_HIDDEN, ST_PROTECTED, ST_PULLED, ST_SLOWED, ST_STUNNED, ST_WARN, type EnemyView } from '../sim';
import { EMark, elStyle } from '../ui/emark';
import { IcCross, big } from './common';
import { EnemyMark, FMark, TIER_WORD, archOf, armourWord, cap, enemyDef, enemyName, familyOf, modLine, modName, modsOf, tierOf } from './foes';
import { bump, enemyDetails, rev, run, say, selectedEnemy } from './store';

export { enemyName };

/** The element statuses on an enemy, fullest first: element, fill 0..1, stacks, seconds left. */
export function statusesOf(e: EnemyView, now = 0): { el: ElementId; fill: number; stacks: number; left: number }[] {
  const bits = e.elements ?? 0;
  const fill = e.elementFill;
  if (!bits || !fill) return [];
  const stacks = e.elementStacks, until = e.elementUntil;
  const out: { el: ElementId; fill: number; stacks: number; left: number }[] = [];
  for (let i = 0; i < ELEMENT_IDS.length; i++) {
    if (!(bits & (1 << i))) continue;
    out.push({ el: ELEMENT_IDS[i], fill: Math.max(0, Math.min(1, fill[i] ?? 0)), stacks: Math.round(stacks?.[i] ?? 0), left: Math.max(0, (until?.[i] ?? 0) - now) });
  }
  return out.sort((a, b) => b.fill - a.fill);
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const secs = (s: number): string => (s < 10 ? s.toFixed(1) : String(Math.round(s)));
let lastName = '';

/** Forgets the tapped enemy (and its details). */
export function dropEnemy(): void { selectedEnemy.value = null; enemyDetails.value = false; bump(); }

/** The defences of an enemy as short chips and as sentences (the same facts, two lengths). */
interface Fact { key: string; mark: [Parameters<typeof FMark>[0]['set'], string]; chip: string; words: string; cls: string }
function factsOf(e: EnemyView): Fact[] {
  const out: Fact[] = [];
  // Disrupted (Plasma) first: it lasts seconds and says why the shield is not coming back
  const dis = disruptedOf(e);
  if (dis > 0) out.push({ key: 'disrupted', mark: ['status', 'disrupted'], cls: 'is-disrupted', chip: `Disrupted ${secs(dis)} s`, words: `Disrupted: its shield cannot regrow for ${secs(dis)} s` });
  const hits = e.armourHits ?? (e.armor > 0 ? undefined : 0);
  if (e.armor > 0 || (hits ?? 0) > 0) {
    const w = hits !== undefined ? armourWord(hits) : 'Armour';
    out.push({ key: 'armour', mark: ['def', 'armour'], cls: 'is-armour', chip: `${hits !== undefined ? w : ''} ${big(e.armor)}`.trim(),
      words: `Armour ${hits !== undefined ? `${w}, ` : ''}${big(e.armor)} off every hit${hits !== undefined ? ` (${+hits.toFixed(1)} standard bullets)` : ''}, and a hit always keeps a quarter` });
  }
  const rep = e.repair ?? 0;
  if (rep > 0) out.push({ key: 'repair', mark: ['def', 'repair'], cls: 'is-regen', chip: `${pct(rep)}/s`, words: `Repairs ${pct(rep)} of its health a second` });
  const hidden = (e.hidden ?? 0) > 0.5 || (e.status & ST_HIDDEN) !== 0;
  const cloakIn = e.cloakIn;
  if (hidden || (cloakIn !== undefined && Number.isFinite(cloakIn))) {
    const t = cloakIn !== undefined && Number.isFinite(cloakIn) ? ` ${secs(Math.max(0, cloakIn))} s` : '';
    out.push({ key: 'cloak', mark: ['def', 'cloak'], cls: `is-cloak${(e.status & ST_WARN) && !hidden ? ' is-warn' : ''}`,
      chip: hidden ? `Hidden${t}` : `Hides${t}`,
      words: hidden ? `Hidden${t ? `: shows again in${t}` : ''}. Nothing can aim at it now; blasts, zones and burns still hit` : `Seen${t ? `: hides in${t}` : ''}` });
  }
  const gives = e.protectGives ?? 0;
  if (gives > 0) out.push({ key: 'gives', mark: ['def', 'protection'], cls: 'is-prot', chip: `Guards ${pct(gives)}`, words: `Protects the enemies within ${+(e.protectRadius ?? 0).toFixed(1)} tiles: they take ${pct(gives)} less damage (never itself)` });
  const gets = e.protectGets ?? 0;
  if (gets > 0 || (e.status & ST_PROTECTED)) out.push({ key: 'gets', mark: ['def', 'protection'], cls: 'is-prot', chip: `−${pct(gets)}`, words: `Protected: takes ${pct(gets)} less damage while it stays near its guard` });
  const left = e.offspringLeft ?? -1;
  if (left > 0) out.push({ key: 'young', mark: ['young', youngOf(archOf(e))], cls: 'is-spawn', chip: `${left} left`, words: `Can still release ${left} ${left === 1 ? 'offspring' : 'offspring'}` });
  return out;
}
/** Seconds the enemy stays Disrupted (its shield cannot regrow), 0 when not. */
function disruptedOf(e: EnemyView): number {
  const d = e.disrupted ?? 0;
  return d > 0 ? d : (e.status & ST_DISRUPTED) ? 0.1 : 0;
}
const youngOf = (id: string): string => (id === 'splitter' ? 'splitling' : id === 'carrier' ? 'drone' : id === 'broodmother' || id === 'hive' ? 'hatchling' : 'spark');

/** The boss bar's phase marks for this enemy, if it is the boss on the bar. */
function bossOf(e: EnemyView) {
  const b = run?.fight.bossBar ?? null;
  return b && b.enemy === e.id ? b : null;
}

export function EnemyCard({ id }: { id: number }): JSX.Element | null {
  void rev.value;
  const f = run?.fight;
  const e = f?.enemy(id) ?? null;
  if (!e) {
    // dead or through the gate: said once on the message line, then the tray comes back
    queueMicrotask(() => { if (selectedEnemy.value === id) { say(`${lastName || 'The enemy'} is gone.`, 'info'); dropEnemy(); } });
    return null;
  }
  const name = enemyName(e);
  lastName = name;
  const arch = archOf(e);
  const tier = tierOf(e);
  const mods = modsOf(e.mods);
  const st = statusesOf(e);
  const frozen = (e.status & ST_FROZEN) !== 0;
  const facts = factsOf(e);
  const boss = bossOf(e);
  const ticks = boss ? boss.thresholds.filter((x) => x > 0 && x < 1) : [];
  const hpPct = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 0;
  return (
    <section class="rg-en" aria-label={`${name}${TIER_WORD[tier] ? ', ' + TIER_WORD[tier] : ''}`}>
      <button type="button" class="rg-en-b" aria-label={`${name}: details`} onClick={() => { enemyDetails.value = true; bump(); }}>
        <span class="rg-en-name">
          <span class="rg-en-mk"><EnemyMark id={arch} size={16} /></span>
          <b>{name}</b>
          {TIER_WORD[tier] && <span class="rg-en-tier"><FMark set="tier" id={tier} size={11} />{TIER_WORD[tier]}</span>}
          {e.rank === 'boss' && <span class="rg-en-tier is-boss">{boss?.phaseName ?? 'Boss'}</span>}
          {mods.length > 0 && <span class="rg-en-mods">{mods.map((m) => <FMark key={m} set="mod" id={m} size={13} label={modName(m)} />)}</span>}
          {frozen && <em class="rg-en-frozen">Frozen</em>}
          {(e.status & ST_PULLED) !== 0 && <em class="rg-en-frozen is-pulled">Pulled</em>}
          {!TIER_WORD[tier] && e.rank !== 'boss' && !mods.length && <em class="rg-en-fam">{cap(familyOf(e))}</em>}
        </span>
        {e.maxShield > 0 && (
          <span class="rg-en-bar is-sh"><i><i style={{ width: `${Math.max(0, e.shield / e.maxShield) * 100}%` }} /></i><span>{big(e.shield)}<small>/{big(e.maxShield)}</small></span></span>
        )}
        <span class="rg-en-bar is-hp"><i><i style={{ width: `${hpPct * 100}%` }} />{ticks.map((x) => <b key={x} style={{ left: `${x * 100}%` }} />)}</i><span>{big(e.hp)}<small>/{big(e.maxHp)}</small></span></span>
        <span class="rg-en-chips">
          {facts.slice(0, 3).map((x) => <span key={x.key} class={`rg-en-c ${x.cls}`}><FMark set={x.mark[0]} id={x.mark[1]} size={13} />{x.chip}</span>)}
          {facts.length < 3 && e.speed !== undefined && <span class="rg-en-c is-speed">Speed {e.speed.toFixed(1)}/s{(e.status & (ST_SLOWED | ST_STUNNED)) ? ' · slowed' : ''}</span>}
          {facts.length > 3 && <span class="rg-en-c">+{facts.length - 3}</span>}
        </span>
        {st.length > 0 && (
          <span class="rg-en-chips">
            {st.slice(0, 3).map((s) => (
              <span key={s.el} class={`rg-en-c is-el${s.el === 'frost' && frozen ? ' is-top' : ''}`} style={{ ...elStyle(s.el), '--f': pct(s.fill) }}
                aria-label={`${ELEMENTS[s.el].meter} ${pct(s.fill)}`}>
                <EMark el={s.el} size={13} />{st.length === 1 ? `${ELEMENTS[s.el].meter} ` : ''}{pct(s.fill)}
              </span>
            ))}
            {st.length > 3 && <span class="rg-en-c" aria-label={`${st.length - 3} more`}>+{st.length - 3}</span>}
          </span>
        )}
      </button>
      <button type="button" class="rg-icon" aria-label="Close" onClick={dropEnemy}><IcCross /></button>
    </section>
  );
}

/** Every number of the tapped enemy in words, in a sheet under the HUD (the top of the board stays in view). */
export function EnemyDetails(): JSX.Element | null {
  void rev.value;
  const id = selectedEnemy.value;
  if (id === null || !enemyDetails.value) return null;
  const e = run?.fight.enemy(id) ?? null;
  if (!e) return null;
  const name = enemyName(e);
  const arch = archOf(e);
  const def = enemyDef(arch);
  const tier = tierOf(e);
  const mods = modsOf(e.mods);
  const st = statusesOf(e, run?.fight.time ?? 0);
  const frozen = (e.status & ST_FROZEN) !== 0;
  const pulled = (e.status & ST_PULLED) !== 0;
  const facts = factsOf(e);
  const boss = bossOf(e);
  const close = () => { enemyDetails.value = false; bump(); };
  return (
    <div class="rg-scrim is-under-hud is-light" onClick={(ev) => { if (ev.target === ev.currentTarget) close(); }}>
      <div class="rg-sheet rg-ed-sheet" role="dialog" aria-label={`${name}: details`}>
        <div class="rg-sheet-body rg-ed">
          <div class="rg-ed-h"><b><EnemyMark id={arch} size={20} /> {TIER_WORD[tier] ? `${TIER_WORD[tier]} ` : ''}{name}</b><span>{cap(familyOf(e))} · wave {e.wave}</span></div>
          {def?.line && <p class="rg-ed-line">{def.line}</p>}
          <ul class="rg-ed-list">
            <li><b>Health {big(e.hp)}</b> of {big(e.maxHp)}</li>
            {e.maxShield > 0 && <li><b>Shield {big(e.shield)}</b> of {big(e.maxShield)}: it comes back 1 s after the last hit</li>}
            {facts.map((x) => <li key={x.key} class={`is-fact ${x.cls === 'is-disrupted' ? 'is-disrupted' : ''}`}><FMark set={x.mark[0]} id={x.mark[1]} size={15} /><span>{x.words}</span></li>)}
            {e.speed !== undefined && <li><b>Speed {e.speed.toFixed(1)}</b> tiles a second{frozen ? ' · frozen now' : (e.status & ST_SLOWED) ? ' · slowed now' : ''}{pulled ? ' · pulled back now' : ''}</li>}
            {boss && (
              <li class="is-fact"><FMark set="tier" id="boss" size={15} />
                <span><b>Phase {boss.phase + 1} of {boss.thresholds.length}: {boss.phaseName}</b> · {boss.phaseLine}{boss.guards > 0 ? ` · ${boss.guards} guards left` : ''}{boss.staggered ? ' · staggered' : ''}</span></li>
            )}
            {def?.rule && <li class="is-fact"><EnemyMark id={arch} size={15} /><span>{def.rule}</span></li>}
            {mods.length > 0 && <li class="is-sec">Modifiers</li>}
            {mods.map((m) => <li key={m} class="is-fact is-mod"><FMark set="mod" id={m} size={15} /><span><b>{modName(m)}</b>: {modLine(m)}</span></li>)}
            <li class="is-sec">{st.length ? 'Elements on it' : 'No element on it'}</li>
            {st.map((s) => (
              <li key={s.el} class="is-el" style={elStyle(s.el)}>
                <EMark el={s.el} kind="meter" size={16} />
                <span><b>{ELEMENTS[s.el].meter} {pct(s.fill)}</b>{s.stacks > 0 ? ` · ${s.stacks} ${s.stacks === 1 ? 'stack' : 'stacks'}` : ''}{s.left > 0 ? ` · ${secs(s.left)} s left` : ''} · {ELEMENTS[s.el].name}{s.el === 'frost' && frozen ? ' · frozen' : ''}{s.el === 'gravity' && pulled ? ' · pulled' : ''}
                  <i class="rg-ed-fill"><i style={{ width: pct(s.fill) }} /></i></span>
              </li>
            ))}
          </ul>
        </div>
        <div class="rg-sheet-foot"><button type="button" class="rg-btn rg-cyan rg-wide" onClick={close}>Back to the fight</button></div>
      </div>
    </div>
  );
}
