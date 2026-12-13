// RESULTS: one run's RunResult and its telemetry, drawn as they are (owner: LAB). Every figure comes from the
// result: the outcome (RUNNER), the telemetry (ENGINE's collector), the towers' sheet figures (the game's model),
// the uptime figures from SUPPORT's figure readers. Nothing is recomputed here.
import type { ElementId } from '../../../contract';
import { FIGURES } from '../../bench/support/metrics';
import type { RunResult } from '../../run/types';
import type { DamageSummary, TowerTelemetry } from '../../telemetry/types';
import type { LabRun } from '../core/run';
import { CopyBox, PvKey, Pv, Tile, fmt } from './bits';
import { Lines, StackBars } from './charts';
import { runState, shown } from './store';

const pct = (a: number, b: number) => (b > 0 ? (100 * a) / b : null);

export function Results({ run }: { run: LabRun }) {
  const r = run.result;
  const st = runState.value;
  return (
    <>
      <section class="card">
        <h2>Result <span class="meta">seed {r.seed}, {run.side}{st.runs.length > 1 ? ` (run ${shown.value + 1} of ${st.runs.length})` : ''}</span></h2>
        <PvKey />
        <Outcome r={r} />
      </section>
      <Towers r={r} />
      <Enemies r={r} />
      {r.telemetry ? <Damage r={r} /> : null}
      {r.telemetry && Object.keys(r.telemetry.elements).length ? <Elements r={r} /> : null}
      {run.waves?.length || (r.telemetry?.waves.length ?? 0) > 0 ? <Economy run={run} /> : null}
      <Performance r={r} />
      <section class="card">
        <h2>Export</h2>
        <p class="notes">The whole result (RUNNER's <code>RunResult</code>, schema {r.schema}) and, for a game, the wave readings. Copy it; the page starts no download.</p>
        <CopyBox id="res-json" label={`${r.scenario.id}-seed${r.seed}-${run.side}.json`} text={JSON.stringify(run.waves ? { result: r, waves: run.waves } : r, null, 1)} rows={8} />
      </section>
    </>
  );
}

function Outcome({ r }: { r: RunResult }) {
  const o = r.outcome;
  return (
    <>
      <div class="tiles">
        <Tile label="Stopped by" value={o.stoppedBy} p="measured" sub={`${o.cleared ? 'cleared' : 'not cleared'}${o.defeated ? ', the gate fell' : ''}; ${fmt(o.time)} s, ${o.ticks.toLocaleString('en-GB')} ticks`} />
        <Tile label="Threat eliminated" value={fmt(pct(o.threat.eliminated, o.threat.introduced), '%')} p="derived" sub={`${fmt(o.threat.eliminated)} of ${fmt(o.threat.introduced)} in; ${fmt(o.threat.escaped)} escaped, ${fmt(o.threat.remaining)} left`} />
        <Tile label="Enemies" value={`${o.enemies.eliminated} of ${o.enemies.introduced}`} p="measured" sub={`${o.enemies.escaped} escaped, ${o.enemies.remaining} left, ${o.enemies.offspring} offspring`} />
        <Tile label="Gate" value={`${fmt(o.gate.end)} of ${fmt(o.gate.start)}`} p="measured" sub={`lost ${fmt(o.gate.lost)}`} />
        <Tile label="Gold" value={fmt(o.gold.end)} p="measured" sub={`${fmt(o.gold.start)} at the start, ${fmt(o.gold.earned)} earned`} />
        <Tile label="Damage" value={fmt(o.dealt)} p="measured" sub={`${o.kills} kills; ${o.dropped} effects dropped by the loop guards`} />
        {o.wavesSent ? <Tile label="Waves" value={`${o.wavesCleared} cleared`} p="measured" sub={`${o.wavesSent} sent`} /> : null}
      </div>
      <p class="meta">Result <code>{r.hash}</code> · end state <code>{r.stateHash}</code> · scenario <code>{r.scenario.hash}</code> · configuration {r.config.id} <code>{r.config.hash}</code> · engine <code>{r.engine || 'not given'}</code> · telemetry {r.detail}</p>
    </>
  );
}

const SOURCES = [{ name: 'primary', slot: 1 }, { name: 'second weapon', slot: 2 }, { name: 'keystone', slot: 3 }, { name: 'element', slot: 4 }];
const towerName = (key: string, i: number) => `${i + 1}. ${key}`;

function Towers({ r }: { r: RunResult }) {
  const tel = r.telemetry;
  const byId = new Map<number, TowerTelemetry>((tel?.towers ?? []).map((t) => [t.id, t]));
  const rows = r.towers.map((t, i) => ({ t, tt: byId.get(t.id), name: towerName(t.key, i) }));
  if (!rows.length) return <section class="card"><h2>Towers</h2><p class="notes">No tower stood in this run.</p></section>;
  return (
    <section class="card">
      <h2>Towers</h2>
      <div class="charts">
        <StackBars caption="Damage by build source (effective: shield and health removed, no overkill) ● measured" unit="" series={SOURCES}
          rows={rows.map(({ t, tt, name }) => ({ label: name, parts: tt ? [tt.bySource.primary.effective, tt.bySource.secondary.effective, tt.bySource.keystone.effective, tt.bySource.element.effective] : [t.bySource.primary, t.bySource.secondary, t.bySource.keystone, t.bySource.element] }))} />
        {tel ? <StackBars caption="Effective damage against overkill (damage past a kill) ● measured" series={[{ name: 'effective', slot: 1 }, { name: 'overkill', slot: 2 }]}
          rows={rows.map(({ tt, name }) => ({ label: name, parts: tt ? [tt.damage.effective, tt.damage.overkill] : [0, 0], tip: tt?.damage.efficiency !== null && tt ? `effective / raw △ ${fmt(tt.damage.efficiency)}` : undefined }))} /> : null}
        {tel ? <StackBars caption="Seconds firing, charging, without a target and paused ● measured" unit="s" series={[{ name: 'firing', slot: 1 }, { name: 'charging', slot: 3 }, { name: 'no target', slot: 2 }, { name: 'paused', slot: 4 }]}
          rows={rows.map(({ tt, name }) => ({ label: name, parts: tt ? [tt.time.firing, tt.time.charging, tt.time.noTarget, tt.time.paused] : [0, 0, 0, 0], tip: tt ? `stood ${fmt(tt.seconds)} s` : undefined }))} /> : null}
      </div>
      <div class="scroll">
        <table class="t">
          <thead>
            <tr><th>tower</th><th>level</th><th>tile</th><th>targeting</th><th>damage <Pv p="measured" short /></th><th>kills <Pv p="measured" short /></th><th>DPS <Pv p="measured" short /></th><th>sheet DPS <Pv p="game" short /></th><th>threat eliminated <Pv p="measured" short /></th><th>attacks, hit <Pv p="measured" short /></th><th>targets acquired, switched <Pv p="measured" short /></th><th>damage per gold <Pv p="derived" short /></th></tr>
          </thead>
          <tbody>
            {rows.map(({ t, tt, name }) => (
              <tr key={t.id}>
                <td><code>{name}</code></td><td class="n">{t.level}</td><td class="n">{t.c},{t.r}</td><td>{t.targeting}</td>
                <td class="n">{fmt(t.dealt)}</td><td class="n">{t.kills}</td><td class="n">{fmt(t.dps)}</td><td class="n">{fmt(t.sheetDps)}</td>
                <td class="n">{tt ? fmt(tt.threatEliminated) : '–'}</td>
                <td class="n">{tt ? `${tt.attacks.performed}, ${tt.attacks.successful}` : '–'}</td>
                <td class="n">{tt ? `${tt.targets.acquired}, ${tt.targets.switched}` : '–'}</td>
                <td class="n">{tt ? fmt(tt.efficiency.damagePerGold) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Investment, amount by amount <Pv p="measured" /></h3>
      <p class="notes">Kept apart, never merged into one number. Training gold is the game's price for the levels; "quote" means the level was set free by the test control and the price is what the game would have charged.</p>
      <div class="scroll">
        <table class="t">
          <thead><tr><th>tower</th><th>gold</th><th>price</th><th>training</th><th>weapon points</th><th>element points</th><th>level</th><th>pads</th></tr></thead>
          <tbody>
            {rows.map(({ t, name }) => {
              const v = t.investment;
              return <tr key={t.id}><td><code>{name}</code></td><td class="n">{fmt(v.gold)}</td><td class="n">{fmt(v.price)}</td><td class="n">{fmt(v.training)}{v.trainingPaid ? ' paid' : ' quote'}</td><td class="n">{v.weaponPoints}</td><td class="n">{v.elementPoints}</td><td class="n">{v.level}</td><td class="n">{v.pads}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Enemies({ r }: { r: RunResult }) {
  const tel = r.telemetry;
  const kinds = Object.keys(r.byEnemy).sort();
  if (!kinds.length) return null;
  return (
    <section class="card">
      <h2>Enemy kinds</h2>
      <StackBars caption="What became of each kind (bodies, offspring counted) ● measured" series={[{ name: 'killed', slot: 1 }, { name: 'escaped', slot: 2 }, { name: 'left', slot: 4 }]}
        rows={kinds.map((k) => { const e = r.byEnemy[k]; return { label: k, parts: [e.killed, e.escaped, Math.max(0, e.spawned - e.killed - e.escaped)] }; })} />
      <div class="scroll">
        <table class="t">
          <thead><tr><th>kind</th><th>spawned</th><th>killed</th><th>escaped</th><th>threat in <Pv p="measured" short /></th>{tel ? <><th>threat killed</th><th>seconds alive</th><th>tiles walked</th><th>damage received</th><th>repair received</th><th>gate lost</th></> : null}</tr></thead>
          <tbody>
            {kinds.map((k) => {
              const e = r.byEnemy[k], t = tel?.enemies[k];
              return (
                <tr key={k}>
                  <td>{k}</td><td class="n">{e.spawned}</td><td class="n">{e.killed}</td><td class="n">{e.escaped}</td><td class="n">{fmt(e.threat)}</td>
                  {tel ? <><td class="n">{t ? fmt(t.threat.killed) : '–'}</td><td class="n">{t ? fmt(t.secondsAlive) : '–'}</td><td class="n">{t ? fmt(t.distance) : '–'}</td><td class="n">{t ? fmt(t.received.effective) : '–'}</td><td class="n">{t ? fmt(t.repair.healed + t.repair.regen + t.repair.shield) : '–'}</td><td class="n">{t ? fmt(t.atGate.gateLost) : '–'}</td></> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {tel ? <p class="notes">Seconds alive and tiles walked are averages over the kind's enemies <Pv p="measured" />.</p> : null}
    </section>
  );
}

const CATS: { key: keyof NonNullable<RunResult['telemetry']>['damage']['categories']; label: string }[] = [
  { key: 'direct', label: 'direct' }, { key: 'overTime', label: 'over time' }, { key: 'area', label: 'area' }, { key: 'chain', label: 'chain' },
  { key: 'triggeredElemental', label: 'triggered by an element' }, { key: 'percentHealth', label: 'share of health' }, { key: 'secondary', label: 'second weapon' }, { key: 'other', label: 'other' },
];

function Damage({ r }: { r: RunResult }) {
  const d = r.telemetry!.damage;
  const row = (s: DamageSummary) => [s.effective, s.overkill];
  return (
    <section class="card">
      <h2>Damage of the whole defence</h2>
      <StackBars caption="By the brief's categories: effective and overkill ● measured" series={[{ name: 'effective', slot: 1 }, { name: 'overkill', slot: 2 }]}
        rows={CATS.filter((c) => d.categories[c.key].raw > 0).map((c) => ({ label: c.label, parts: row(d.categories[c.key]), tip: `hits ${d.categories[c.key].hits}` }))} />
      <div class="tiles">
        <Tile label="Carried in (raw)" value={fmt(d.total.raw)} p="measured" />
        <Tile label="Stopped by armour" value={fmt(d.prevented.armour)} p="measured" />
        <Tile label="Stopped by protection" value={fmt(d.prevented.protection)} p="measured" />
        <Tile label="Lost to misses" value={fmt(d.lost.missedDamage)} p="measured" sub={`${d.lost.missedShots} shots`} />
        <Tile label="Critical hits" value={d.critical.hits.toLocaleString('en-GB')} p="measured" sub={`${fmt(d.critical.extra)} extra damage`} />
      </div>
    </section>
  );
}

function Elements({ r }: { r: RunResult }) {
  const els = Object.keys(r.telemetry!.elements).sort() as ElementId[];
  return (
    <section class="card">
      <h2>Elements</h2>
      <div class="scroll">
        <table class="t">
          <thead><tr><th>element</th><th>applications</th><th>status uptime <Pv p="derived" short /></th><th>triggers</th><th>explosions</th><th>spreads</th><th>chains</th><th>zones, zone seconds</th><th>frozen seconds</th><th>pulled tiles</th><th>armour removed</th><th>healing prevented</th><th>its damage</th></tr></thead>
          <tbody>
            {els.map((k) => {
              const e = r.telemetry!.elements[k];
              const up = FIGURES.statusUptime.read(r, -1, k);
              return (
                <tr key={k}>
                  <td>{k}</td><td class="n">{e.applications}</td><td class="n">{fmt(up, '%')}</td><td class="n">{e.thresholds}</td><td class="n">{e.explosions.count}</td><td class="n">{e.spreads.count}</td><td class="n">{e.chains.count}</td>
                  <td class="n">{e.zones.made}, {fmt(e.zones.seconds)}</td><td class="n">{fmt(e.freeze.seconds)}</td><td class="n">{fmt(e.pull.tiles)}</td><td class="n">{fmt(e.armourRemoved)}</td><td class="n">{fmt(e.healingPrevented)}</td><td class="n">{fmt(e.damage.effective)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="notes">Every column is <Pv p="measured" /> except the status uptime: enemy-seconds under the element's status over enemy-seconds alive, read with SUPPORT's figure <Pv p="derived" />.</p>
    </section>
  );
}

function Economy({ run }: { run: LabRun }) {
  const r = run.result;
  const tel = r.telemetry;
  const w = run.waves ?? [];
  const waves = tel?.waves ?? [];
  return (
    <section class="card">
      <h2>Waves and the economy</h2>
      {w.length ? (
        <div class="charts">
          <Lines caption="Gold when each wave was sent ● measured" xLabel="wave" x={w.map((m) => m.wave)} unit="" series={[{ name: 'gold in hand', slot: 1 }, { name: 'gold earned so far', slot: 2 }, { name: 'gold put into towers', slot: 3 }]}
            values={[w.map((m) => m.gold), w.map((m) => m.earned), w.map((m) => m.invested)]} />
          <Lines caption="Towers' levels when each wave was sent ● measured" xLabel="wave" x={w.map((m) => m.wave)} series={[{ name: 'highest level', slot: 1 }, { name: 'towers standing', slot: 2 }]}
            values={[w.map((m) => m.maxLevel), w.map((m) => m.towers)]} />
        </div>
      ) : null}
      {tel ? (
        <div class="tiles">
          <Tile label="Gold earned" value={fmt(tel.economy.earned.total)} p="measured" sub={`kills ${fmt(tel.economy.earned.kill)}, calling early ${fmt(tel.economy.earned.call)}, sales ${fmt(tel.economy.earned.sell)}`} />
          <Tile label="Gold spent" value={fmt(tel.economy.spent.total)} p="measured" sub={`towers ${fmt(tel.economy.spent.towers)}, training ${fmt(tel.economy.spent.training)}, moves ${fmt(tel.economy.spent.moves)}`} />
          <Tile label="Points spent" value={`${tel.economy.points.weapon} weapon, ${tel.economy.points.element} element`} p="measured" />
          <Tile label="Experience" value={fmt(tel.economy.experience.total)} p="measured" />
        </div>
      ) : null}
      {tel?.economy.unlocks.length ? (
        <details class="fold"><summary>When each unlock was first reached ({tel.economy.unlocks.length})</summary>
          <ul class="tight">{tel.economy.unlocks.map((u, i) => <li key={i}>{u.what}: wave {u.wave}, {fmt(u.time)} s, tower {u.tower}</li>)}</ul>
        </details>
      ) : null}
      {waves.length ? (
        <details class="fold" open={waves.length <= 12}><summary>Wave by wave ({waves.length})</summary>
          <div class="scroll">
            <table class="t">
              <thead><tr><th>wave</th><th>sent at s</th><th>cleared at s</th><th>spawned</th><th>killed</th><th>escaped</th><th>threat in</th><th>threat eliminated</th><th>gate lost</th><th>kill gold</th></tr></thead>
              <tbody>{waves.map((x) => <tr key={x.wave}><td class="n">{x.wave}</td><td class="n">{fmt(x.sentAt)}</td><td class="n">{fmt(x.clearedAt)}</td><td class="n">{x.spawned}</td><td class="n">{x.killed}</td><td class="n">{x.escaped}</td><td class="n">{fmt(x.threatIn)}</td><td class="n">{fmt(x.threatEliminated)}</td><td class="n">{fmt(x.gateLost)}</td><td class="n">{fmt(x.killGold)}</td></tr>)}</tbody>
            </table>
          </div>
          <p class="notes">Every number <Pv p="measured" />.</p>
        </details>
      ) : null}
    </section>
  );
}

function Performance({ r }: { r: RunResult }) {
  const p = r.telemetry?.performance;
  return (
    <section class="card">
      <h2>Performance</h2>
      <div class="tiles">
        <Tile label="Milliseconds a tick" value={fmt(r.perf.msPerTick)} p="measured" sub={`${fmt(r.perf.ms)} ms in all, in this browser (wall clock, never hashed)`} />
        {p ? <Tile label="Slowest tick" value={`${fmt(p.maxTickMs)} ms`} p="measured" /> : null}
        <Tile label="Peak enemies" value={r.perf.peakEnemies} p="measured" />
        {p ? <Tile label="Peak projectiles" value={p.peakProjectiles} p="measured" /> : null}
        {p ? <Tile label="Peak element zones" value={p.peakElementZones} p="measured" /> : null}
        {p ? <Tile label="Peak queue" value={p.peakQueue} p="measured" /> : null}
      </div>
    </section>
  );
}
