// Screen: the tower's character page. Picture, level and experience, points, the four summary numbers, the two
// masteries and the synergy (kept high so they are in view on a short screen), the rest of the sheet on demand,
// the way into the trees; and, where the host offers them, the level control and Reset.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { RANGE_UNITS_PER_TILE, type Sheet, type StatLine, type TreeId } from '../contract';
import { RULES } from '../data';
import { treeNodes } from '../model';
import { Glyph } from './bridge';
import { HoldButton, Points, TowerFrame, pairName, wname, wshortName } from './common';
import { useUi } from './ctx';
import { IcBolt, IcCoin, IcLock, IcMinus, IcNext, IcPlus, IcReset, IcStar, IcTree } from './icons';
import { Portrait } from './portrait';
import { CopyBuild } from './copyui';
import { Meter } from './meter';

const SUMMARY = ['dps', 'damage', 'rate', 'range'] as const;

export function Tower(): JSX.Element {
  const ui = useUi();
  const { host } = ui;
  const s = ui.sheet.value;
  const b = ui.build.value;
  const xp = host.xp();
  const train = b.level < RULES.levelCap ? host.train?.() ?? null : null;
  const ppl = RULES.pointsPerLevel;
  const [all, setAll] = useState(false);
  const byId = new Map(s.lines.map((l) => [l.id, l]));
  const sub = [s.spec?.keystoneName, s.synergy?.name ?? s.pair?.name].filter(Boolean).join(' + ') || (s.weapon.stub ? 'placeholder data' : 'Not specialized');
  return (
    <TowerFrame sub={sub}
      foot={s.pointsFree > 0 && (
        <button type="button" class="rp-btn rp-btn-gold rp-wide" onClick={() => ui.go('primary')}>
          <IcTree /> Spend {s.pointsFree} point{s.pointsFree === 1 ? '' : 's'} in the trees<IcNext />
        </button>
      )}>
      <section class={`rp-hero${train ? ' has-train' : ''}`}>
        <Portrait weapon={b.weapon} spec={s.spec?.id ?? null} secondary={b.secondary} class="rp-hero-pic"
          label={`${s.weapon.name}${s.spec ? ', ' + s.spec.keystoneName : ''}${b.secondary ? ', with ' + wname(b.secondary) : ''}`} />
        <div class="rp-hero-r">
          <div class="rp-lv"><span>Lv.</span><b class="rp-num">{b.level}</b></div>
          {xp && (
            <div class="rp-xp" role="img" aria-label={xp.next ? `Experience ${xp.now} of ${xp.next}` : 'Highest level'}>
              <div class="rp-xp-bar"><i style={{ width: xp.next ? Math.min(100, (xp.now / xp.next) * 100) + '%' : '100%' }} /></div>
              <span class="rp-num">{xp.next ? `${fmt(xp.now)} / ${fmt(xp.next)} XP` : 'Highest level'}</span>
            </div>
          )}
          {train
            ? <span class="rp-gold" aria-label={`${fmt(train.gold)} gold`}><IcCoin size={14} /><b class="rp-num">{fmt(train.gold)}</b></span>
            : <div class="rp-hero-pts"><span class="rp-lbl">Skill points</span><Points free={s.pointsFree} big /></div>}
        </div>
      </section>
      {train && (
        // with training the points live in the header chip and the foot button; this row trains (one row of two
        // buttons under the picture, so the masteries stay in view on a 360 x 520 screen)
        <div class={`rp-train${train.levels >= 2 ? ' is-two' : ''}`}>
          <button type="button" class={`rp-btn rp-trainbtn${train.levels < 1 ? ' is-short' : ''}`} aria-disabled={train.levels < 1} onClick={() => ui.train(false)}
            aria-label={`Train to level ${b.level + 1} for ${train.cost} gold, plus ${ppl} skill point${ppl === 1 ? '' : 's'}${train.levels < 1 ? ', not enough gold' : ''}`}>
            <b>{train.levels < 1 && <IcLock size={13} />}Train → Lv {b.level + 1}</b>
            <span><IcCoin size={13} />{fmt(train.cost)} · +{ppl}<IcStar size={12} /></span>
          </button>
          {train.levels >= 2 && (
            <button type="button" class="rp-btn rp-trainbtn is-max" onClick={() => ui.train(true)}
              aria-label={`Train ${train.levels} levels for ${train.costAll} gold, plus ${train.levels * ppl} skill points`}>
              <b>Max → Lv {b.level + train.levels}</b>
              <span><IcCoin size={13} />{fmt(train.costAll)} · +{train.levels * ppl}<IcStar size={12} /></span>
            </button>
          )}
        </div>
      )}
      {s.pointsFree < 0 && <p class="rp-warn">{-s.pointsFree} more spent than this level gives: raise the level or reset.</p>}

      <div class="rp-stats4">
        {SUMMARY.map((id) => {
          const l = byId.get(id);
          return (
            <div key={id} class="rp-stat">
              <span class="rp-lbl">{id === 'dps' ? 'DPS' : l?.label ?? id}</span><b class="rp-num">{l?.text ?? '—'}</b>
              {id === 'range' && l && <span class="rp-stat-u">{tiles(l.value)} tiles</span>}
            </div>
          );
        })}
      </div>

      <h2 class="rp-h2">Masteries</h2>
      <div class="rp-mast">
        <button type="button" class="rp-mcard is-primary" onClick={() => ui.go('primary')}>
          <span class="rp-mcard-g"><Glyph id={b.weapon} size={26} /></span>
          <span class="rp-mcard-t"><span class="rp-lbl">Primary</span><b>{wshortName(b.weapon)}</b><span>{s.spec ? s.spec.keystoneName : 'Not specialized'}</span></span>
        </button>
        {b.secondary
          ? (
            <button type="button" class="rp-mcard is-secondary" onClick={() => ui.go('secondary')}>
              <span class="rp-mcard-g"><Glyph id={b.secondary} size={26} /></span>
              <span class="rp-mcard-t"><span class="rp-lbl">Secondary</span><b>{wname(b.secondary)}</b><span>{pairName(b.weapon, b.secondary) ?? 'Pairing not designed yet'}</span></span>
            </button>
          ) : (
            <button type="button" class="rp-mcard is-empty" onClick={() => ui.go('secondary')}>
              <span class="rp-mcard-g"><IcPlus /></span>
              <span class="rp-mcard-t"><span class="rp-lbl">Secondary</span><b>Add</b><span>{b.level < RULES.gateway.level ? `From level ${RULES.gateway.level}` : 'Empty slot'}</span></span>
            </button>
          )}
      </div>
      <SynergyCard s={s} />
      <Meter />
      <CopyBuild />

      <div class="rp-desc">
        <span class="rp-namerow-g"><Glyph id={b.weapon} size={22} /></span>
        <p><b>{s.weapon.name}.</b> {s.weapon.line}</p>
      </div>
      <button type="button" class="rp-btn rp-wide rp-ghost" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Hide full sheet' : 'Full sheet: every stat and mechanic'}
      </button>
      {all && <FullSheet s={s} />}

      {(host.setLevel || host.reset) && (
        <section class="rp-proto">
          <h2 class="rp-h2">Prototype <span>try the tower at any level</span></h2>
          {host.setLevel && (
            <div class="rp-lvctl">
              <HoldButton label="Level down" disabled={b.level <= 1} onStep={() => ui.level(ui.build.value.level - 1)}><IcMinus /></HoldButton>
              <input type="range" class="rp-range" min={1} max={RULES.levelCap} step={1} value={b.level} aria-label="Level"
                onInput={(e) => { const el = e.currentTarget as HTMLInputElement; ui.level(Number(el.value)); el.value = String(ui.build.value.level); }} />
              <HoldButton label="Level up" disabled={b.level >= RULES.levelCap} onStep={() => ui.level(ui.build.value.level + 1)}><IcPlus /></HoldButton>
            </div>
          )}
          <div class="rp-row2">
            {host.setLevel && <button type="button" class="rp-btn" onClick={() => ui.level(RULES.levelCap)}>Level {RULES.levelCap}</button>}
            {host.reset && <button type="button" class="rp-btn" onClick={() => ui.reset()} disabled={s.pointsSpent === 0 && !b.secondary}><IcReset /> Reset points</button>}
          </div>
        </section>
      )}
    </TowerFrame>
  );
}
const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');
const tiles = (range: number): string => { const t = range / RANGE_UNITS_PER_TILE; return Number.isInteger(t) ? String(t) : t.toFixed(1); };

function SynergyCard({ s }: { s: Sheet }): JSX.Element {
  const ui = useUi();
  const b = s.build;
  if (s.synergy) {
    return (
      <button type="button" class="rp-syn is-owned" onClick={() => ui.go('synergy')}>
        <span class="rp-mcard-g"><Glyph id={s.synergy.glyph} size={26} /></span>
        <span class="rp-mcard-t"><span class="rp-lbl">Synergy</span><b>{s.synergy.name}</b><span>{s.synergy.ranks[0]?.text}</span></span>
        <IcNext />
      </button>
    );
  }
  let why: string;
  if (!b.secondary) why = 'Unlock a secondary mastery to choose a synergy.';
  else {
    const keys = s.pair ? keyCount(`x:${b.weapon}+${b.secondary}`) : 0;
    if (!s.pair) why = 'This pairing is not designed yet.';
    else if (b.level < RULES.hybridKeystoneLevel) why = `Synergy keystones from level ${RULES.hybridKeystoneLevel}. ${keys} to choose from.`;
    else why = `None chosen yet: ${keys} keystones to compare.`;
  }
  return (
    <button type="button" class="rp-syn" onClick={() => ui.go(b.secondary ? 'synergy' : 'secondary')}>
      <span class="rp-mcard-g"><IcLock size={22} /></span>
      <span class="rp-mcard-t"><span class="rp-lbl">Synergy</span><b>{s.pair ? s.pair.name : 'None'}</b><span>{why}</span></span>
      <IcNext />
    </button>
  );
}
function keyCount(tree: TreeId): number {
  try { return treeNodes(tree).filter((n) => n.kind === 'hybridKeystone').length; } catch { return 0; }
}

function Row({ l }: { l: StatLine }): JSX.Element {
  return (
    <div class={l.conditional ? 'is-cond' : ''}>
      <dt>{l.label}{l.conditional && <em class="rp-notg">not guaranteed</em>}</dt>
      <dd class="rp-num">{l.text}</dd>
    </div>
  );
}

function FullSheet({ s }: { s: Sheet }): JSX.Element {
  const rest = s.lines.filter((l) => !(SUMMARY as readonly string[]).includes(l.id));
  const anyCond = s.mechanics.some((m) => m.lines.some((l) => l.conditional));
  return (
    <section class="rp-full">
      <h3 class="rp-h3">Direct numbers <span>on every attack, counted in DPS</span></h3>
      {s.weapon.directDps && <p class="rp-fine">{s.weapon.directDps.note}</p>}
      <dl class="rp-dl">{rest.map((l) => <Row key={l.id} l={l} />)}</dl>
      {s.mechanics.length > 0 && <h3 class="rp-h3">Mechanics</h3>}
      {anyCond && <p class="rp-fine">Numbers marked "not guaranteed" happen only sometimes (chains, areas, stacks, procs) and are never counted in DPS.</p>}
      {s.mechanics.map((m) => (
        <div key={m.def.id} class="rp-mech">
          <b><IcBolt size={13} /> {m.def.name}</b>
          <p>{m.text}</p>
          {m.lines.length > 0 && <dl class="rp-dl">{m.lines.map((l) => <Row key={l.id} l={l} />)}</dl>}
        </div>
      ))}
      {s.mechanics.length === 0 && rest.length === 0 && <p class="rp-fine">Nothing beyond the four numbers yet.</p>}
    </section>
  );
}
