// RUN: the scenario once or over seeds, with production, the candidate or both side by side (owner: LAB). Runs go
// to the worker (labRun: RUNNER's runScenario); the side-by-side verdicts are STATS' paired comparison over SUPPORT's
// figures (../core/compare.ts). The result panels read the RunResult as it is.
import { useState } from 'preact/hooks';
import { productionConfig } from '../../config/apply';
import { configHash } from '../../config/apply';
import { scenarioHash } from '../../scenario/validate';
import { pairedFigures } from '../core/compare';
import { STORED } from '../examples';
import { cancel, finished, start } from './client';
import { Cmd, Issues, Progress, Pv, fmt } from './bits';
import { Check, Select, TextField } from './fields';
import { Results } from './Results';
import { candidate, candidateConfig, candidateUsable, go, runState, scenario, scenarioIssues, shown, type Which } from './store';
import type { TelemetryDetail } from '../../run/types';
import type { LabRun } from '../core/run';

/** Hashes seen in this visit, by scenario hash, configuration hash, seed and detail: same inputs, same hash. */
const SEEN = new Map<string, string>();
/** Per run: '' (first of its inputs), 'same' or 'different' from the hash seen before. */
const MARK = new WeakMap<object, 'same' | 'different'>();
function remember(r: LabRun): void {
  const key = `${r.result.scenario.hash}|${r.result.config.hash}|${r.result.seed}|${r.result.detail}`;
  const before = SEEN.get(key);
  if (before) MARK.set(r, before === r.result.hash ? 'same' : 'different');
  else SEEN.set(key, r.result.hash);
}

function seedsFrom(text: string): number[] | null {
  const t = text.trim();
  if (/^\d+$/.test(t)) { const n = Number(t); return n >= 1 && n <= 200 ? Array.from({ length: n }, (_, i) => i + 1) : null; }
  const m = /^(\d+)\s*\.\.\s*(\d+)$/.exec(t);
  if (m) { const a = Number(m[1]), b = Number(m[2]); return b >= a && b - a < 200 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : null; }
  const list = t.split(/[\s,]+/).filter(Boolean).map(Number);
  return list.length && list.length <= 200 && list.every((x) => Number.isInteger(x) && x >= 0) ? [...new Set(list)] : null;
}

export function RunTab() {
  const [which, setWhich] = useState<Which>('production');
  const [seedText, setSeedText] = useState('1');
  const [detail, setDetail] = useState<TelemetryDetail>('totals');
  const [, force] = useState(0);
  const st = runState.value;
  const s = scenario.value;
  const seeds = seedsFrom(seedText);
  const issues = scenarioIssues.value;
  const cand = candidateUsable.value;
  const needCand = which !== 'production';
  const can = !issues.length && seeds && (!needCand || cand) && st.status !== 'running';

  const go1 = () => {
    if (!seeds) return;
    const cfg = candidateConfig.value;
    const configs = which === 'production' ? [null] : which === 'candidate' ? [cfg] : [null, cfg];
    const snap = structuredClone(s);
    if (snap.config && snap.config !== 'production') delete snap.config;
    runState.value = { status: 'running', done: 0, total: seeds.length * configs.length, label: 'starting the worker', runs: [], which, seeds, detail, scenarioId: s.id, candidateId: which === 'production' ? null : cfg.id, ms: 0, error: '' };
    shown.value = 0;
    const t0 = performance.now();
    const id = start({ type: 'runs', scenario: snap, seeds, configs, detail, engine: __BALANCE_ENGINE__ }, (m) => {
      const cur = runState.value;
      if (m.type === 'progress') runState.value = { ...cur, done: m.done, total: m.total, label: `running ${m.label}` };
      else if (m.type === 'run') { remember(m.run); runState.value = { ...cur, runs: [...cur.runs, m.run], done: cur.done + 1 }; }
      else if (m.type === 'done') { finished(id); runState.value = { ...cur, status: 'done', ms: performance.now() - t0, label: '' }; }
      else if (m.type === 'error') { finished(id); runState.value = { ...cur, status: 'error', error: m.message }; }
    });
  };
  const stop = () => { cancel(); runState.value = { ...runState.value, status: 'cancelled', label: '' }; force((x) => x + 1); };

  const cmdSeeds = seeds ? (seeds.length === 1 ? `--seed=${seeds[0]}` : `--seeds=${seedText.trim().replace(/\s+/g, '')}`) : '';
  const cmdCfg = which === 'production' ? '' : which === 'candidate' ? ` --config=${candidate.value.id}` : ` --config=production,${candidate.value.id}`;
  return (
    <div class="tabpage">
      <section class="card">
        <h2>Run <span class="meta">{s.id} ({s.mode})</span></h2>
        {issues.length ? <div class="warnbox">The scenario is refused by RUNNER's validator. <button type="button" class="btn small" onClick={() => go('scenario')}>Fix it</button><Issues list={issues} /></div> : null}
        <div class="grid">
          <Select label="Configuration" id="rn-which" value={which} onChange={setWhich} options={[
            { id: 'production', label: 'production (the game\'s own numbers)' },
            { id: 'candidate', label: `the candidate (${candidate.value.id})` },
            { id: 'both', label: 'both, side by side' },
          ]} hint={needCand && !cand ? 'the candidate has no valid change yet: see Configuration' : undefined} />
          <TextField label="Seeds" id="rn-seeds" value={seedText} onChange={setSeedText} hint="5 means seeds 1 to 5; or 3..12; or 1,4,9" issues={seeds ? [] : [{ reason: 'a count up to 200, a range a..b, or a list' }]} />
          <Select label="Telemetry" id="rn-detail" value={detail} onChange={setDetail} options={[
            { id: 'totals', label: 'totals (the default)' }, { id: 'full', label: 'full (per enemy kind and mechanic; slower)' }, { id: 'off', label: 'off (outcome and towers only)' },
          ]} />
        </div>
        <div class="actions">
          <button type="button" class="btn primary" disabled={!can} onClick={go1}>{seeds && seeds.length > 1 ? `Run ${seeds.length} seeds` : 'Run once'}{which === 'both' ? ' on both' : ''}</button>
          {needCand && !cand ? <button type="button" class="btn" onClick={() => go('config')}>Edit the candidate</button> : null}
        </div>
        <p class="notes">Runs happen in a worker, one after the other, on the game's own fight. The same scenario, configuration and seed give the same result hash, here and at the command line (a scenario you changed: save its JSON from the Scenario tab first; a candidate: save it as <code>balance/configs/&lt;id&gt;.json</code>):</p>
        <Cmd text={`bun scripts/balance.ts simulate ${STORED.some((x) => x.scenario.id === s.id && scenarioHash(x.scenario) === scenarioHash(s)) ? s.id : `${s.id}.json`} ${cmdSeeds}${cmdCfg}${detail !== 'totals' ? ` --detail=${detail}` : ''}`} />
        {st.status === 'running' ? <Progress done={st.done} total={st.total} label={st.label} onCancel={stop} /> : null}
        {st.status === 'error' ? <pre class="err">{st.error}</pre> : null}
        {st.status === 'cancelled' ? <p class="notes">Cancelled. {st.runs.length} run{st.runs.length === 1 ? '' : 's'} finished before.</p> : null}
      </section>
      {st.runs.length ? <RunList /> : null}
      {st.which === 'both' && st.status === 'done' ? <SideBySide /> : null}
      {st.runs.length ? <Results run={st.runs[Math.min(shown.value, st.runs.length - 1)]} /> : null}
    </div>
  );
}

function RunList() {
  const st = runState.value;
  const ms = st.status === 'done' && st.runs.length ? st.ms / st.runs.length : null;
  return (
    <section class="card">
      <h2>Runs <span class="meta">{st.runs.length} of {st.total}{ms !== null ? `, ${fmt(ms / 1000)} s a run in this browser` : ''}</span></h2>
      <p class="notes">Pick a run to see it below. <b>Result hash</b>: a hash of the whole result (not its wall clock); the same inputs give the same hash on every machine. ✓ marks a hash this page has already seen for the same scenario, configuration, seed and telemetry.</p>
      <div class="scroll">
        <table class="t pick">
          <thead><tr><th>seed</th><th>configuration</th><th>result hash</th><th>stopped by</th><th>threat eliminated <Pv p="measured" short /></th><th>escaped <Pv p="measured" short /></th><th>gate lost <Pv p="measured" short /></th><th>end state</th></tr></thead>
          <tbody>
            {st.runs.map((r, i) => {
              const o = r.result.outcome;
              const m = MARK.get(r);
              const mark = m === 'same' ? '✓ same as before' : m === 'different' ? '✕ DIFFERENT from before' : '';
              return (
                <tr key={i} class={shown.value === i ? 'on' : ''} onClick={() => { shown.value = i; }}>
                  <td><label class="radio"><input type="radio" name="shown" checked={shown.value === i} onChange={() => { shown.value = i; }} /> {r.result.seed}</label></td>
                  <td>{r.side}</td>
                  <td><code>{r.result.hash}</code> {mark ? <span class={m === 'same' ? 'ok' : 'badtext'}>{mark}</span> : null}</td>
                  <td>{o.stoppedBy}{o.defeated ? ' (gate fell)' : ''}</td>
                  <td class="n">{fmt(o.threat.introduced ? (100 * o.threat.eliminated) / o.threat.introduced : null, '%')}</td>
                  <td class="n">{o.enemies.escaped}</td>
                  <td class="n">{fmt(o.gate.lost)}</td>
                  <td><code>{r.result.stateHash}</code></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="meta">Configuration hashes: production {configHash(productionConfig())}{st.candidateId ? `, ${st.candidateId} ${configHash(candidateConfig.value)}` : ''}; scenario {scenarioHash(scenario.value)}; engine {__BALANCE_ENGINE__ || 'not known'}.</p>
    </section>
  );
}

const VERDICT: Record<string, string> = { 'clearly-higher': '▲ clearly higher', 'clearly-lower': '▼ clearly lower', 'no-clear-difference': '= no clear difference', 'too-few-samples': '? too few seeds' };

function SideBySide() {
  const st = runState.value;
  const prod = st.runs.filter((r) => r.side === 'production').map((r) => r.result);
  const cand = st.runs.filter((r) => r.side !== 'production').map((r) => r.result);
  const figs = pairedFigures(prod, cand);
  const [why, setWhy] = useState(false);
  return (
    <section class="card">
      <h2>Candidate against production, seed by seed</h2>
      <p class="notes">The same scenario and seeds under both configurations. Figures are SUPPORT's run figures <Pv p="measured" />; the difference and the verdict are STATS' paired comparison <Pv p="derived" /> (95%, at least 3 seeds for a verdict). The verdict says whether a change is more than the noise between seeds, not which side is better for the game.</p>
      <div class="scroll">
        <table class="t">
          <thead><tr><th>figure</th><th>production <Pv p="measured" short /></th><th>{st.candidateId} <Pv p="measured" short /></th><th>difference <Pv p="derived" short /></th><th>95% interval <Pv p="derived" short /></th><th>verdict <Pv p="derived" short /></th></tr></thead>
          <tbody>
            {figs.map((f) => {
              const c = f.comparison;
              const iv = c.interval.low !== null && c.interval.high !== null ? `${fmt(c.interval.low)} to ${fmt(c.interval.high)}` : '–';
              return (
                <tr key={f.metric.id}>
                  <td>{f.metric.label} <span class="meta">({f.metric.unit}{f.metric.higherIsBetter ? ', higher is better' : ', lower is better'})</span></td>
                  <td class="n">{fmt(c.b.mean)}</td><td class="n">{fmt(c.a.mean)}</td>
                  <td class="n">{c.difference === null ? '–' : `${c.difference > 0 ? '+' : ''}${fmt(c.difference)}`}</td>
                  <td class="n">{iv}</td>
                  <td>{VERDICT[c.verdict] ?? c.verdict}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Check id="sbs-why" label="show STATS' reasons" checked={why} onChange={setWhy} />
      {why ? <ul class="tight">{figs.map((f) => <li key={f.metric.id}><b>{f.metric.label}:</b> {f.comparison.reason}</li>)}</ul> : null}
    </section>
  );
}
