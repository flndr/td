// FINDINGS: FINDINGS' rules over every benchmark result in the page, with CONFIG's facts, exactly as the command
// `bun scripts/balance.ts findings` runs them (runFindings). Listed by severity with their reproduction commands
// (owner: LAB). A finding is a candidate for review, never a decision and never a number to change.
import { useState } from 'preact/hooks';
import { SEVERITIES, type Finding, type Severity } from '../../findings/types';
import { Cmd, Pv, fmt } from './bits';
import { Check, TextField } from './fields';
import { benchResults, findings, go } from './store';

const SEV: Record<Severity, string> = { serious: '▲', look: '◆', note: '○' };

export function FindingsTab() {
  const rep = findings.value;
  const [on, setOn] = useState<Record<Severity, boolean>>({ serious: true, look: true, note: false });
  const [q, setQ] = useState('');
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = rep.findings.filter((f) => on[f.severity] && words.every((w) => `${f.title} ${f.seen} ${f.subject} ${f.rule}`.toLowerCase().includes(w)));
  const n = benchResults.value.length;
  return (
    <div class="tabpage">
      <section class="card">
        <h2>Findings</h2>
        <p class="notes">FINDINGS' {rep.rulesRan.length + rep.rulesSkipped.length} rules run over the {n} benchmark result{n === 1 ? '' : 's'} in this page and CONFIG's facts (two sources that disagree, the section 14 limits). A finding says what was measured against what; it never proposes a number. Report hash <code>{rep.hash}</code>.</p>
        {!n ? <div class="notice">No benchmark result yet, so only the facts are read. <button type="button" class="btn small" onClick={() => go('bench')}>Run or load a benchmark</button></div> : null}
        <div class="tiles">
          {SEVERITIES.map((s) => (
            <div class={`tile sev-${s}`} key={s}><div class="tl"><span aria-hidden="true">{SEV[s]} </span>{s}</div><div class="tv">{rep.counts[s]}</div></div>
          ))}
        </div>
        <div class="inline">
          {SEVERITIES.map((s) => <Check key={s} id={`fd-${s}`} label={`${SEV[s]} ${s}`} checked={on[s]} onChange={(v) => setOn({ ...on, [s]: v })} />)}
        </div>
        <TextField label="Filter by words" id="fd-q" value={q} onChange={setQ} />
        <p class="meta" role="status">{list.length} shown</p>
      </section>
      {list.map((f) => <FindingCard key={f.id} f={f} />)}
      <section class="card">
        <h2>Rules</h2>
        <div class="scroll">
          <table class="t">
            <thead><tr><th>rule</th><th>section</th><th>comparisons</th><th>fired</th><th>flags luck alone would give</th></tr></thead>
            <tbody>
              {rep.rulesRan.map((r) => <tr key={r.rule}><td>{r.title}<div class="meta">{r.rule}{r.note ? `: ${r.note}` : ''}</div></td><td>{r.section}</td><td class="n">{r.checked}</td><td class="n">{r.fired}</td><td class="n">{r.luck ? fmt(r.luck.expected) : '–'}</td></tr>)}
            </tbody>
          </table>
        </div>
        {rep.rulesSkipped.length ? (
          <details class="fold"><summary>Rules that could not run ({rep.rulesSkipped.length})</summary>
            <ul class="tight">{rep.rulesSkipped.map((r) => <li key={r.rule}><b>{r.title}</b> ({r.rule}): {r.reason}</li>)}</ul>
          </details>
        ) : null}
      </section>
    </div>
  );
}

function FindingCard({ f }: { f: Finding }) {
  return (
    <article class={`card finding sev-${f.severity}`}>
      <div class="fhead">
        <span class="sev"><span aria-hidden="true">{SEV[f.severity]} </span>{f.severity}</span>
        <h3>{f.title}</h3>
      </div>
      <p>{f.seen}</p>
      {f.figures.length ? (
        <ul class="figs">
          {f.figures.map((x, i) => (
            <li key={i}><Pv p={x.provenance} short /> {x.label}: <b>{typeof x.value === 'number' ? fmt(x.value, x.unit ?? '') : x.value ?? '–'}</b>{x.unit && typeof x.value === 'number' && x.unit !== '%' && x.unit !== 'x' ? ` ${x.unit}` : ''}
              {x.low !== undefined && x.low !== null && x.high !== undefined && x.high !== null ? <span class="meta"> ({fmt(x.low)} to {fmt(x.high)}{x.n ? `, ${x.n} runs` : ''})</span> : null}
              {x.target !== undefined && x.target !== null ? <span class="meta"> · target {String(x.target)}</span> : null}</li>
          ))}
        </ul>
      ) : null}
      <dl class="facts">
        <dt>Subject</dt><dd>{f.subject}</dd>
        <dt>Scenario</dt><dd>{f.scenario}</dd>
        <dt>Against</dt><dd>{f.baseline}</dd>
        <dt>Configuration</dt><dd>{f.config.id} <code>{f.config.hash}</code>{f.config.version !== null ? `, version ${f.config.version}` : ''}</dd>
        <dt>Seeds</dt><dd>{f.seeds.join(', ') || '–'}</dd>
        <dt>Why this severity</dt><dd>{f.severityReason}</dd>
        <dt>How sure</dt><dd>{f.confidence.text}</dd>
        <dt>Rule</dt><dd>{f.rule} (section {f.section}) · <code>{f.id}</code></dd>
      </dl>
      {f.repro.length ? (
        <details class="fold" open>
          <summary>Reproduce it ({f.repro.length} command{f.repro.length === 1 ? '' : 's'})</summary>
          {f.repro.slice(0, 6).map((c, i) => <Cmd key={i} text={c} />)}
          {f.repro.length > 6 ? <p class="meta">{f.repro.length - 6} more in the findings report.</p> : null}
        </details>
      ) : null}
    </article>
  );
}
