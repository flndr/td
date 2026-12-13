// SCENARIO: build a scenario without writing JSON (owner: LAB). Every field writes RUNNER's scenario format; every
// tower's pickers write a build key that RUNNER's parser reads; RUNNER's validator's reasons sit beside the fields.
import { useState } from 'preact/hooks';
import { ARCHETYPE_IDS, BOSS_IDS, MODIFIER_IDS, OFFSPRING_IDS, TIER_IDS, type ElementId, type LaneId, type ModifierId, type TierId, type WeaponId } from '../../../contract';
import { POLICY_IDS } from '../../policy/types';
import { parseScenario, serialiseScenario } from '../../scenario/validate';
import { LANE_SHAPES, SCENARIO_MODES, type BalanceScenario, type EnemyGroupSpec, type LaneShape, type ScenarioMode, type TowerSpec } from '../../scenario/types';
import { DEFAULT_TIME } from '../../run/run';
import {
  DEFAULT_PARTS, ELEMENTS_LIST, LANES_LIST, TARGETING_LIST, WEAPONS_LIST, branchesOf, checkKey, elementName, formsOf, mechanicsOf, readKey, secondsOf, synergiesOf, weaponName, writeKey,
  type KeyParts,
} from '../core/key';
import { STORED } from '../examples';
import { CopyBox, Issues } from './bits';
import { Check, Field, NumField, Select, TextField } from './fields';
import { edit, go, issuesAt, scenario, scenarioIssues, setScenario } from './store';

const MODE_TEXT: Record<ScenarioMode, string> = {
  micro: 'micro: single towers against a few enemies',
  formation: 'formation: towers against groups',
  invest: 'invest: defences under the same budget',
  wave: 'wave: campaign waves against a set defence',
  game: 'game: a full game played by a policy',
  stress: 'stress: extreme populations',
};
const LANE_TEXT: Record<LaneShape, string> = { game: 'the game\'s board and lane', straight: 'straight (about 16 tiles)', short: 'short (about 8 tiles)', bends: 'bends (a zigzag, about 29)', long: 'long (a serpentine, about 55)' };

export function ScenarioTab() {
  const s = scenario.value;
  const issues = scenarioIssues.value;
  return (
    <div class="tabpage">
      <section class="card">
        <h2>Start from a stored scenario</h2>
        <LoadStored />
      </section>

      <section class="card">
        <h2>The situation</h2>
        {issues.length ? <div class="warnbox"><b>RUNNER's validator refuses this scenario</b> ({issues.length} reason{issues.length === 1 ? '' : 's'}): see the marked fields.<Issues list={issues} /></div>
          : <p class="okline"><span aria-hidden="true">✓ </span>RUNNER's validator accepts this scenario.</p>}
        <div class="grid">
          <TextField label="Id" id="sc-id" value={s.id} onChange={(v) => edit((d) => { d.id = v; })} issues={issuesAt('id')} mono hint="lower-case letters, digits and -" />
          <Select label="Mode" id="sc-mode" value={s.mode} options={SCENARIO_MODES.map((m) => ({ id: m, label: MODE_TEXT[m] }))} onChange={(v) => edit((d) => { d.mode = v; })} issues={issuesAt('mode')} />
          <Select label="Board" id="sc-lane" value={(s.board?.lane ?? 'game') as LaneShape} options={LANE_SHAPES.map((l) => ({ id: l, label: LANE_TEXT[l] }))}
            onChange={(v) => edit((d) => { if (v === 'game') delete d.board; else d.board = { lane: v }; })} issues={issuesAt('board')}
            hint={s.board?.waypoints ? 'this scenario gives its own waypoints; choosing a lane replaces them' : undefined} />
          <NumField label="Seed" id="sc-seed" value={s.seed} onChange={(v) => edit((d) => { if (v === undefined) delete d.seed; else d.seed = v; })} issues={issuesAt('seed')} placeholder="1" hint="the Run tab's seeds override it" />
        </div>
        <TextField label="Description" id="sc-desc" value={s.description} onChange={(v) => edit((d) => { d.description = v; })} issues={issuesAt('description')} />
        <div class="grid">
          <NumField label="Wave scale of hand-made enemies" id="sc-wave" value={s.wave} onChange={(v) => edit((d) => { if (v === undefined) delete d.wave; else d.wave = v; })} issues={issuesAt('wave')} placeholder="1" />
          <NumField label="Starting gold" id="sc-gold" value={s.gold} onChange={(v) => edit((d) => { if (v === undefined) delete d.gold; else d.gold = v; })} issues={issuesAt('gold')} placeholder="the game's" />
          <NumField label="Enemy health times" id="sc-diff" value={s.difficulty} onChange={(v) => edit((d) => { if (v === undefined) delete d.difficulty; else d.difficulty = v; })} issues={issuesAt('difficulty')} placeholder="1" />
          {s.mode === 'game' ? (
            <Select label="Policy (who plays)" id="sc-policy" value={s.policy ?? ''} options={[{ id: '', label: 'choose a policy' }, ...POLICY_IDS.map((p) => ({ id: p, label: p }))]}
              onChange={(v) => edit((d) => { if (v) d.policy = v; else delete d.policy; })} issues={issuesAt('policy')} />
          ) : null}
        </div>
        {s.config && s.config !== 'production' ? (
          <div class="warnbox">This scenario names the configuration <code>{s.config}</code>. The lab runs it with production or with your candidate (Run tab).{' '}
            <button type="button" class="btn small" onClick={() => edit((d) => { delete d.config; })}>Remove the name</button></div>
        ) : null}
      </section>

      <Towers />
      <Enemies />
      <Waves />
      <Stop />

      <section class="card">
        <h2>The scenario as JSON</h2>
        <p class="notes">The same file the command line reads (<code>balance/scenarios/</code>). Keep it by copying it; nothing in the page writes a file.</p>
        <CopyBox id="sc-json" label="Scenario JSON" text={serialiseScenario(s)} rows={10} />
        <PasteScenario />
        <p><button type="button" class="btn primary" onClick={() => go('run')} disabled={issues.length > 0}>Go to Run</button></p>
      </section>
    </div>
  );
}

function LoadStored() {
  const [pick, setPick] = useState(STORED.find((x) => x.scenario.id === scenario.value.id)?.scenario.id ?? STORED[0]?.scenario.id ?? '');
  const opts = STORED.map((x) => ({ id: x.scenario.id, label: `${x.scenario.id} (${x.scenario.mode})`, group: `${x.group} (${x.file.split('/').pop()})`.replace(/ \(.*\)$/, '') }));
  const chosen = STORED.find((x) => x.scenario.id === pick);
  return (
    <div>
      <div class="inline">
        <Select label="Stored scenarios (bundled from balance/scenarios)" id="sc-stored" value={pick} options={opts} onChange={setPick} />
        <button type="button" class="btn primary" onClick={() => chosen && setScenario(structuredClone(chosen.scenario))}>Load</button>
      </div>
      {chosen ? <p class="notes">{chosen.scenario.description} <span class="meta">({chosen.file})</span></p> : null}
    </div>
  );
}

function PasteScenario() {
  const [text, setText] = useState('');
  const [why, setWhy] = useState<string | null>(null);
  const apply = () => {
    try {
      const v = JSON.parse(text);
      const one = Array.isArray(v) ? v[0] : v;
      parseScenario(one);
      setScenario(one);
      setWhy(null);
      setText('');
    } catch (e) { setWhy(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <details class="fold">
      <summary>Paste a scenario</summary>
      <Field label="Scenario JSON (one scenario, or a list: the first is taken)" id="sc-paste">
        <textarea id="sc-paste" rows={6} value={text} spellcheck={false} onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      </Field>
      {why ? <pre class="err">{why}</pre> : null}
      <button type="button" class="btn" onClick={apply} disabled={!text.trim()}>Use it</button>
    </details>
  );
}

/* ---------------- towers ---------------- */

function Towers() {
  const s = scenario.value;
  const towers = s.towers ?? [];
  return (
    <section class="card">
      <h2>Towers {s.mode === 'game' ? <span class="meta">(a game's policy builds its own; towers here stand from the start)</span> : null}</h2>
      <Issues list={scenarioIssues.value.filter((i) => i.path === 'towers')} />
      {towers.map((t, i) => <TowerCard key={i} t={t} i={i} />)}
      <button type="button" class="btn" onClick={() => edit((d) => { d.towers = [...(d.towers ?? []), { build: 'gunner/base', level: 1 }]; })}>Add a tower</button>
    </section>
  );
}

function partsOf(key: string): KeyParts | null {
  try { return readKey(key); } catch { return null; }
}

function TowerCard({ t, i }: { t: TowerSpec; i: number }) {
  const parts = partsOf(t.build);
  const why = checkKey(t.build);
  const set = (fn: (x: TowerSpec) => void) => edit((d) => { fn(d.towers![i]); });
  const put = (p: Partial<KeyParts>) => set((x) => { x.build = writeKey({ ...(parts ?? DEFAULT_PARTS), ...p }); });
  const p = parts ?? DEFAULT_PARTS;
  const id = (k: string) => `tw${i}-${k}`;
  const mechs = mechanicsOf(p);
  const mute = t.mute ?? [];
  const toggleMute = (m: string, on: boolean) => set((x) => { const l = new Set(x.mute ?? []); if (on) l.add(m); else l.delete(m); if (l.size) x.mute = [...l]; else delete x.mute; });
  return (
    <div class="sub">
      <div class="subhead">
        <h3>Tower {i + 1}</h3>
        <button type="button" class="btn ghost small" onClick={() => edit((d) => { d.towers!.splice(i, 1); if (!d.towers!.length) delete d.towers; })}>Remove</button>
      </div>
      {parts ? (
        <>
          <div class="grid">
            <Select label="Weapon" id={id('w')} value={p.weapon} options={WEAPONS_LIST.map((w) => ({ id: w, label: weaponName(w) }))} onChange={(v) => put({ weapon: v as WeaponId, form: '', second: '', synergy: '', ranks: '', lanes: [] })} />
            <Select label="Build" id={id('k')} value={p.kind} options={[{ id: 'base', label: 'plain (no point spent)' }, { id: 'spec', label: 'a form' }, { id: 'hyb', label: 'second weapon and synergy' }, { id: 'ranks', label: 'explicit ranks (typed)' }]}
              onChange={(v) => put({ kind: v })} />
            {p.kind === 'spec' || p.kind === 'hyb' ? (
              <Select label="Form" id={id('f')} value={p.form} options={[...(p.kind === 'hyb' ? [{ id: '', label: 'chosen by the synergy' }] : []), ...formsOf(p.weapon)]} onChange={(v) => put({ form: v })} />
            ) : null}
            {p.kind === 'hyb' ? (
              <>
                <Select label="Second weapon" id={id('s')} value={p.second || secondsOf(p.weapon)[0]} options={secondsOf(p.weapon).map((w) => ({ id: w, label: weaponName(w) }))} onChange={(v) => put({ second: v as WeaponId, synergy: '' })} />
                <Select label="Synergy" id={id('y')} value={p.synergy || synergiesOf(p.weapon, p.second || secondsOf(p.weapon)[0])[0]?.slug || ''} options={synergiesOf(p.weapon, p.second || secondsOf(p.weapon)[0]).map((x) => ({ id: x.slug, label: x.label }))} onChange={(v) => put({ synergy: v })} />
              </>
            ) : null}
            <Select label="Element" id={id('e')} value={p.element} options={[{ id: '', label: 'none' }, ...ELEMENTS_LIST.map((e) => ({ id: e, label: elementName(e) }))]} onChange={(v) => put({ element: v as ElementId | '', branches: [] })} />
            {p.element ? (
              <Select label="Element branch" id={id('b')} value={p.branches.join('+')} options={[{ id: '', label: 'by the form (default)' }, { id: 'root', label: 'root only' }, ...branchesOf(p.element).map((b) => ({ id: b.id, label: b.label }))]}
                onChange={(v) => put({ branches: v ? v.split('+') : [] })} hint={p.branches.length > 1 ? `in this order: ${p.branches.join(', ')}` : undefined} />
            ) : null}
            <Select label="Targeting" id={id('t')} value={p.targeting} options={[{ id: '', label: 'the weapon\'s default' }, ...TARGETING_LIST.map((m) => ({ id: m, label: m }))]} onChange={(v) => put({ targeting: v as KeyParts['targeting'] })} />
          </div>
          {p.kind === 'ranks' ? <TextField label="Ranks, bought in this order" id={id('r')} value={p.ranks} mono onChange={(v) => put({ ranks: v })} hint="for example power@9+hypervelocity+2nd:arc (names of the weapon's, pairing's or element's tree)" /> : null}
          {p.kind === 'spec' || p.kind === 'hyb' ? (
            <fieldset class="chips">
              <legend>Lanes to push first</legend>
              {LANES_LIST.map((l) => <Check key={l} id={id(`l-${l}`)} label={l} checked={p.lanes.includes(l)} onChange={(on) => put({ lanes: on ? [...p.lanes, l as LaneId] : p.lanes.filter((x) => x !== l) })} />)}
            </fieldset>
          ) : null}
        </>
      ) : <p class="notes">The pickers cannot show this key; edit it as text below.</p>}
      <KeyText value={t.build} onChange={(v) => set((x) => { x.build = v; })} id={id('key')} why={why} issues={issuesAt(`towers[${i}].build`)} />
      <div class="grid">
        <NumField label="Level (1 to 40)" id={id('lv')} value={t.level} onChange={(v) => set((x) => { if (v === undefined) delete x.level; else x.level = v; })} issues={issuesAt(`towers[${i}].level`)} placeholder="1" />
        <NumField label="Tile column" id={id('c')} value={t.at?.[0]} onChange={(v) => set((x) => { if (v === undefined) delete x.at; else x.at = [v, x.at?.[1] ?? 0]; })} issues={issuesAt(`towers[${i}].at`)} placeholder="best" />
        <NumField label="Tile row" id={id('rw')} value={t.at?.[1]} onChange={(v) => set((x) => { if (v === undefined) delete x.at; else x.at = [x.at?.[0] ?? 0, v]; })} placeholder="best" />
      </div>
      {t.targeting ? <p class="notes">This tower also sets <code>targeting: {t.targeting}</code>, which overrides the key's. <button type="button" class="btn small" onClick={() => set((x) => { delete x.targeting; })}>Use the key's</button></p> : null}
      <details class="fold" open={mute.length > 0}>
      <summary>Mute on this tower ({mute.length ? mute.join(', ') : 'nothing muted'})</summary>
      <fieldset class="chips">
        <legend>ENGINE's muting: build, sheet, cost and plain attack unchanged</legend>
        <Check id={id('m-el')} label="its element" checked={mute.includes('element')} onChange={(on) => toggleMute('element', on)} />
        {mechs.map((m) => <Check key={m.id} id={id(`m-${m.id}`)} label={m.label} checked={mute.includes(m.id)} onChange={(on) => toggleMute(m.id, on)} />)}
      </fieldset>
      </details>
      <Issues list={issuesAt(`towers[${i}].mute`)} />
      <div class="chips">
        <Check id={id('pay')} label="pay its price from the scenario's gold" checked={!!t.pay} onChange={(on) => set((x) => { if (on) x.pay = true; else delete x.pay; })} />
        <Check id={id('train')} label="reach the level by training bought with gold" checked={!!t.train} onChange={(on) => set((x) => { if (on) x.train = true; else delete x.train; })} />
      </div>
    </div>
  );
}

function KeyText({ value, onChange, id, why, issues }: { value: string; onChange: (v: string) => void; id: string; why: string | null; issues: { path?: string; reason: string }[] }) {
  return (
    <Field label="Build key (what the pickers write; RUNNER's parser reads it)" id={id} issues={[...(why ? [{ reason: why }] : []), ...issues.filter((x) => x.reason !== why)]}>
      <input id={id} class="mono key" type="text" value={value} spellcheck={false} autoCapitalize="off" autoComplete="off" onInput={(e) => onChange((e.currentTarget as HTMLInputElement).value)} />
      {!why ? <div class="hint ok"><span aria-hidden="true">✓ </span>the parser reads this key</div> : null}
    </Field>
  );
}

/* ---------------- enemies ---------------- */

const ENEMY_OPTS = [
  ...ARCHETYPE_IDS.map((e) => ({ id: e as string, label: e, group: 'archetypes' })),
  ...OFFSPRING_IDS.map((e) => ({ id: e as string, label: e, group: 'offspring' })),
  ...BOSS_IDS.map((e) => ({ id: e as string, label: e, group: 'bosses' })),
];

function Enemies() {
  const s = scenario.value;
  const groups = s.enemies ?? [];
  return (
    <section class="card">
      <h2>Hand-made enemies</h2>
      <Issues list={scenarioIssues.value.filter((i) => i.path === 'enemies')} />
      {groups.map((g, i) => <EnemyCard key={i} g={g} i={i} />)}
      <button type="button" class="btn" onClick={() => edit((d) => { d.enemies = [...(d.enemies ?? []), { enemy: 'grunt', count: 5, every: 1 }]; })}>Add a group</button>
    </section>
  );
}

function EnemyCard({ g, i }: { g: EnemyGroupSpec; i: number }) {
  const set = (fn: (x: EnemyGroupSpec) => void) => edit((d) => { fn(d.enemies![i]); });
  const num = (k: keyof EnemyGroupSpec) => (v: number | undefined) => set((x) => { if (v === undefined) delete x[k]; else (x as unknown as Record<string, number>)[k] = v; });
  const id = (k: string) => `en${i}-${k}`;
  const at = (k: string) => issuesAt(`enemies[${i}].${k}`);
  const mods = g.modifiers ?? [];
  return (
    <div class="sub">
      <div class="subhead">
        <h3>Group {i + 1}</h3>
        <button type="button" class="btn ghost small" onClick={() => edit((d) => { d.enemies!.splice(i, 1); if (!d.enemies!.length) delete d.enemies; })}>Remove</button>
      </div>
      <div class="grid">
        <Select label="Enemy" id={id('e')} value={g.enemy} options={ENEMY_OPTS} onChange={(v) => set((x) => { x.enemy = v; })} issues={at('enemy')} />
        <NumField label="How many" id={id('n')} value={g.count} onChange={num('count')} issues={at('count')} placeholder="1" />
        <Select label="Tier" id={id('t')} value={(g.tier ?? 'normal') as TierId} options={TIER_IDS.map((t) => ({ id: t, label: t }))} onChange={(v) => set((x) => { if (v === 'normal') delete x.tier; else x.tier = v; })} issues={at('tier')} />
        <NumField label="Wave (health, armour, speed)" id={id('w')} value={g.wave} onChange={num('wave')} issues={at('wave')} placeholder="the scenario's" />
        <NumField label="First at (s)" id={id('at')} value={g.at} onChange={num('at')} issues={at('at')} placeholder="0" />
        <NumField label="Seconds between two" id={id('ev')} value={g.every} onChange={num('every')} issues={at('every')} placeholder="1" />
        <NumField label="Repeat the group" id={id('rp')} value={g.repeat} onChange={num('repeat')} issues={at('repeat')} placeholder="1" />
        <NumField label="Seconds between repeats" id={id('pd')} value={g.period} onChange={num('period')} issues={at('period')} placeholder="count x every" />
        <NumField label="Sideways spread (tiles)" id={id('sp')} value={g.spread} onChange={num('spread')} issues={at('spread')} placeholder="none" />
      </div>
      <fieldset class="chips">
        <legend>Modifiers (the game allows some per enemy; the validator says which)</legend>
        {MODIFIER_IDS.map((m) => <Check key={m} id={id(`m-${m}`)} label={m} checked={mods.includes(m)} onChange={(on) => set((x) => { const l = new Set(x.modifiers ?? []); if (on) l.add(m as ModifierId); else l.delete(m as ModifierId); if (l.size) x.modifiers = [...l]; else delete x.modifiers; })} />)}
      </fieldset>
      <Issues list={at('modifiers')} />
      <Check id={id('na')} label="abilities off (a test of one mechanic)" checked={!!g.noAbilities} onChange={(on) => set((x) => { if (on) x.noAbilities = true; else delete x.noAbilities; })} />
    </div>
  );
}

/* ---------------- waves and stop ---------------- */

function Waves() {
  const s = scenario.value;
  const w = s.waves;
  return (
    <section class="card">
      <h2>Campaign waves</h2>
      <Check id="wv-on" label="send campaign waves (the game's own schedule, on the game's lane)" checked={!!w} onChange={(on) => edit((d) => { if (on) d.waves = { from: 1, to: 10 }; else delete d.waves; })} />
      {w ? (
        <div class="grid">
          <NumField label="From wave" id="wv-from" value={w.from} onChange={(v) => edit((d) => { d.waves!.from = v ?? 1; })} issues={issuesAt('waves.from')} />
          <NumField label="To wave" id="wv-to" value={w.to} onChange={(v) => edit((d) => { d.waves!.to = v ?? d.waves!.from; })} issues={issuesAt('waves.to')} />
          <Check id="wv-early" label="call each next wave as soon as the lane is empty" checked={!!w.callEarly} onChange={(on) => edit((d) => { if (on) d.waves!.callEarly = true; else delete d.waves!.callEarly; })} />
        </div>
      ) : null}
      <Issues list={scenarioIssues.value.filter((i) => i.path === 'waves')} />
    </section>
  );
}

function Stop() {
  const s = scenario.value;
  const st = s.stop ?? {};
  const set = (fn: (x: NonNullable<BalanceScenario['stop']>) => void) => edit((d) => { const x = { ...(d.stop ?? {}) }; fn(x); if (Object.keys(x).length) d.stop = x; else delete d.stop; });
  const dt = DEFAULT_TIME[s.mode];
  return (
    <section class="card">
      <h2>When to stop</h2>
      <div class="grid">
        <NumField label="Fight seconds" id="st-time" value={st.time} onChange={(v) => set((x) => { if (v === undefined) delete x.time; else x.time = v; })} issues={issuesAt('stop.time')} placeholder={dt === undefined ? 'when the waves are done' : `${dt}`} />
        <NumField label="Waves cleared" id="st-waves" value={st.waves} onChange={(v) => set((x) => { if (v === undefined) delete x.waves; else x.waves = v; })} issues={issuesAt('stop.waves')} placeholder="all of them" />
      </div>
      <div class="chips">
        <Check id="st-def" label="end when the gate falls" checked={st.defeat !== false} onChange={(on) => set((x) => { if (on) delete x.defeat; else x.defeat = false; })} />
        <Check id="st-clr" label="end when every hand-made enemy is gone" checked={st.cleared !== false} onChange={(on) => set((x) => { if (on) delete x.cleared; else x.cleared = false; })} />
      </div>
      <p class="notes">Every run also stops at two hours of fight time.</p>
    </section>
  );
}
