// Screen: the tower's character page. Picture, level and experience, points, the four summary numbers and the
// rest of the sheet on demand, the two masteries, the synergy, the way into the trees; and the prototype's level
// control and Reset.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { Sheet, StatLine, TreeId } from '../contract';
import { RULES } from '../data';
import { treeNodes } from '../model';
import { Glyph } from './bridge';
import { Frame, HoldButton, Points, pairName, wname } from './common';
import { IcBolt, IcLock, IcMinus, IcNext, IcPlus, IcReset, IcTree } from './icons';
import { Portrait } from './portrait';
import { build, changeLevel, exampleName, go, resetBuild, theSheet } from './store';

const SUMMARY = ['dps', 'damage', 'rate', 'range'] as const;

export function Tower(): JSX.Element | null {
  const s = theSheet.value;
  const b = build.value;
  const [all, setAll] = useState(false);
  if (!s || !b) return null;
  const xpNeed = b.level >= RULES.levelCap ? 0 : RULES.xpToNext(b.level);
  const byId = new Map(s.lines.map((l) => [l.id, l]));
  return (
    <Frame title={s.weapon.name} sub={exampleName.value ?? (s.weapon.stub ? 'placeholder data' : 'Tower')} onBack={() => go('roster')}
      right={<Points free={s.pointsFree} />}
      foot={
        <button type="button" class="rp-btn rp-btn-gold rp-wide" onClick={() => go('trees', 'primary')}>
          <IcTree /> Skill trees {s.pointsFree > 0 && <span class="rp-cost"><Points free={s.pointsFree} /></span>}<IcNext />
        </button>
      }>
      <section class="rp-hero">
        <Portrait weapon={b.weapon} spec={s.spec?.id ?? null} secondary={b.secondary} class="rp-hero-pic"
          label={`${s.weapon.name}${s.spec ? ', ' + s.spec.keystoneName : ''}${b.secondary ? ', with ' + wname(b.secondary) : ''}`} />
        <div class="rp-hero-r">
          <div class="rp-lv"><span>Lv.</span><b class="rp-num">{b.level}</b></div>
          <div class="rp-xp" role="img" aria-label={xpNeed ? `Experience ${b.xp} of ${xpNeed}` : 'Highest level'}>
            <div class="rp-xp-bar"><i style={{ width: xpNeed ? Math.min(100, (b.xp / xpNeed) * 100) + '%' : '100%' }} /></div>
            <span class="rp-num">{xpNeed ? `${b.xp.toLocaleString('en-US')} / ${xpNeed.toLocaleString('en-US')} XP` : 'Highest level'}</span>
          </div>
          <div class="rp-hero-pts"><span class="rp-lbl">Skill points</span><Points free={s.pointsFree} big /></div>
        </div>
      </section>
      {s.pointsFree < 0 && <p class="rp-warn">{-s.pointsFree} more spent than this level gives: raise the level or reset.</p>}

      <div class="rp-namerow">
        <span class="rp-namerow-g"><Glyph id={b.weapon} size={26} /></span>
        <div><b>{s.weapon.name}</b><p>{s.weapon.line}</p></div>
      </div>

      <div class="rp-stats4">
        {SUMMARY.map((id) => {
          const l = byId.get(id);
          return <div key={id} class="rp-stat"><span class="rp-lbl">{id === 'dps' ? 'DPS' : l?.label ?? id}</span><b class="rp-num">{l?.text ?? '—'}</b></div>;
        })}
      </div>
      <button type="button" class="rp-btn rp-wide rp-ghost" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Hide full sheet' : 'Full sheet: every stat and mechanic'}
      </button>
      {all && <FullSheet s={s} />}

      <h2 class="rp-h2">Masteries</h2>
      <div class="rp-mast">
        <button type="button" class="rp-mcard is-primary" onClick={() => go('trees', 'primary')}>
          <span class="rp-mcard-g"><Glyph id={b.weapon} size={26} /></span>
          <span class="rp-mcard-t"><span class="rp-lbl">Primary</span><b>{s.weapon.name}</b><span>{s.spec ? s.spec.keystoneName : 'Not specialized'}</span></span>
        </button>
        {b.secondary
          ? (
            <button type="button" class="rp-mcard is-secondary" onClick={() => go('trees', 'secondary')}>
              <span class="rp-mcard-g"><Glyph id={b.secondary} size={26} /></span>
              <span class="rp-mcard-t"><span class="rp-lbl">Secondary</span><b>{wname(b.secondary)}</b><span>{pairName(b.weapon, b.secondary) ?? 'Pairing not designed yet'}</span></span>
            </button>
          ) : (
            <button type="button" class="rp-mcard is-empty" onClick={() => go('mastery')}>
              <span class="rp-mcard-g"><IcPlus /></span>
              <span class="rp-mcard-t"><span class="rp-lbl">Secondary</span><b>Add</b><span>{b.level < RULES.gateway.level ? `From level ${RULES.gateway.level}` : 'Empty slot'}</span></span>
            </button>
          )}
      </div>
      <SynergyCard s={s} />

      <section class="rp-proto">
        <h2 class="rp-h2">Prototype <span>try the tower at any level</span></h2>
        <div class="rp-lvctl">
          <HoldButton label="Level down" disabled={b.level <= 1} onStep={() => changeLevel((build.value?.level ?? 1) - 1)}><IcMinus /></HoldButton>
          <input type="range" class="rp-range" min={1} max={RULES.levelCap} step={1} value={b.level} aria-label="Level"
            onInput={(e) => changeLevel(Number((e.currentTarget as HTMLInputElement).value))} />
          <HoldButton label="Level up" disabled={b.level >= RULES.levelCap} onStep={() => changeLevel((build.value?.level ?? 1) + 1)}><IcPlus /></HoldButton>
        </div>
        <div class="rp-row2">
          <button type="button" class="rp-btn" onClick={() => changeLevel(RULES.levelCap)}>Level {RULES.levelCap}</button>
          <button type="button" class="rp-btn" onClick={resetBuild} disabled={s.pointsSpent === 0 && !b.secondary}><IcReset /> Reset points</button>
        </div>
      </section>
    </Frame>
  );
}

function SynergyCard({ s }: { s: Sheet }): JSX.Element {
  const b = s.build;
  if (s.synergy) {
    return (
      <button type="button" class="rp-syn is-owned" onClick={() => go('trees', 'synergy')}>
        <span class="rp-mcard-g"><Glyph id={s.synergy.glyph} size={26} /></span>
        <span class="rp-mcard-t"><span class="rp-lbl">Synergy</span><b>{s.synergy.name}</b><span>{s.synergy.ranks[0]?.text}</span></span>
        <IcNext />
      </button>
    );
  }
  let why: string;
  if (!b.secondary) why = 'Unlock a secondary mastery to choose a synergy.';
  else {
    const keys = s.pair ? safeCount(`x:${b.weapon}+${b.secondary}`) : 0;
    if (!s.pair) why = 'This pairing is not designed yet.';
    else if (b.level < RULES.hybridKeystoneLevel) why = `Synergy keystones from level ${RULES.hybridKeystoneLevel}. ${keys} to choose from.`;
    else why = `None chosen yet: ${keys} keystones to compare.`;
  }
  return (
    <button type="button" class="rp-syn" onClick={() => (b.secondary ? go('trees', 'synergy') : go('mastery'))}>
      <span class="rp-mcard-g"><IcLock size={22} /></span>
      <span class="rp-mcard-t"><span class="rp-lbl">Synergy</span><b>{s.pair ? s.pair.name : 'None'}</b><span>{why}</span></span>
      <IcNext />
    </button>
  );
}
function safeCount(tree: TreeId): number {
  try { return treeNodes(tree).filter((n) => n.kind === 'hybridKeystone').length; } catch { return 0; }
}

function FullSheet({ s }: { s: Sheet }): JSX.Element {
  const rest = s.lines.filter((l) => !(SUMMARY as readonly string[]).includes(l.id));
  const cond: StatLine[] = s.mechanics.flatMap((m) => m.lines.filter((l) => l.conditional));
  return (
    <section class="rp-full">
      {s.weapon.directDps && <p class="rp-fine">{s.weapon.directDps.note}</p>}
      <dl class="rp-dl">{rest.map((l) => <div key={l.id}><dt>{l.label}</dt><dd class="rp-num">{l.text}</dd></div>)}</dl>
      {s.mechanics.length > 0 && <h3 class="rp-h3">Mechanics</h3>}
      {s.mechanics.map((m) => (
        <div key={m.def.id} class="rp-mech">
          <b><IcBolt size={13} /> {m.def.name}</b>
          <p>{m.text}</p>
          {m.lines.length > 0 && <dl class="rp-dl">{m.lines.map((l) => <div key={l.id}><dt>{l.label}{l.conditional ? ' *' : ''}</dt><dd class="rp-num">{l.text}</dd></div>)}</dl>}
        </div>
      ))}
      {cond.length > 0 && <p class="rp-fine">* Conditional: not on every attack, never counted in DPS.</p>}
      {s.mechanics.length === 0 && rest.length === 0 && <p class="rp-fine">Nothing beyond the four numbers yet.</p>}
    </section>
  );
}
