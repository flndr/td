// BENCHMARKS: the framework's own benchmarks in their quick setting, run in the worker, and results made at the
// command line loaded from a file or pasted (owner: LAB). Shown with REPORTS' own page (renderReport of a bundle
// made by makeBundle) and REPORTS' comparison of two configurations (compareBundles, renderComparison).
import { useMemo, useState } from 'preact/hooks';
import type { BenchmarkResult } from '../../bench/types';
import { configHash, productionConfig } from '../../config/apply';
import { checkBenchmark, compareBundles, makeBundle, matchKey, readBundle, renderComparison, renderReport } from '../../report';
import { scenarioHash } from '../../scenario/validate';
import { LAB_BENCHES } from '../core/benches';
import { cancel, finished, start } from './client';
import { Cmd, CopyBox, Progress, fmt, readFile } from './bits';
import { Check, Field, Select } from './fields';
import { addResult, benchResults, benchState, candidate, candidateConfig, candidateDiff, candidateUsable, findings, go, loadedFindings, type HeldResult } from './store';

export function BenchTab() {
  const [side, setSide] = useState<'production' | 'candidate'>('production');
  const [pick, setPick] = useState(LAB_BENCHES[0].id);
  const bench = LAB_BENCHES.find((b) => b.id === pick);
  const st = benchState.value;
  const cand = candidateUsable.value;
  const runOne = (id: string) => {
    const config = side === 'candidate' ? candidateConfig.value : null;
    const t0 = performance.now();
    benchState.value = { status: 'running', bench: id, config: config?.id ?? 'production', done: 0, total: 0, label: 'starting the worker', error: '', started: t0 };
    const job = start({ type: 'bench', bench: id, config, engine: __BALANCE_ENGINE__ }, (m) => {
      const cur = benchState.value;
      if (m.type === 'progress') benchState.value = { ...cur, done: m.done, total: m.total, label: m.label };
      else if (m.type === 'bench') addResult({ source: 'lab', value: m.result, ms: performance.now() - t0 });
      else if (m.type === 'done') { finished(job); benchState.value = { ...cur, status: 'idle' }; }
      else if (m.type === 'error') { finished(job); benchState.value = { ...cur, status: 'error', error: m.message }; }
    });
  };
  const stop = () => { cancel(); benchState.value = { ...benchState.value, status: 'idle', label: '' }; };
  const running = st.status === 'running';
  return (
    <div class="tabpage">
      <section class="card">
        <h2>Run a benchmark here</h2>
        <p class="notes">The framework's own benchmark functions in their quick setting (the same options as <code>--quick</code> at the command line), every run on the game's fight in this page's worker, one after the other. A browser runs one run at a time, so expect about twice the command line's time with two jobs.</p>
        <Select label="Configuration" id="bn-side" value={side} onChange={setSide} options={[{ id: 'production', label: 'production (the game\'s own numbers)' }, { id: 'candidate', label: `the candidate (${candidate.value.id})` }]}
          hint={side === 'candidate' && !cand ? 'the candidate has no valid change yet' : undefined} />
        {side === 'candidate' && !cand ? <p><button type="button" class="btn" onClick={() => go('config')}>Edit the candidate</button></p> : null}
        {running ? <Progress done={st.done} total={st.total} label={`${st.bench} (${st.config}): ${st.label}`} onCancel={stop} started={st.started} /> : null}
        {st.status === 'error' ? <pre class="err">{st.bench}: {st.error}</pre> : null}
        <Select label="Benchmark" id="bn-pick" value={pick} onChange={setPick} options={LAB_BENCHES.map((b) => ({ id: b.id, label: `${b.title} (${b.size})`, group: b.kind.split('.')[0] }))} />
        {bench ? (
          <div class="bench">
            <div class="bhead"><h3>{bench.title}</h3><code class="meta">{bench.kind}</code></div>
            <p class="notes">{bench.about} <span class="meta">Quick setting: {bench.size}.</span></p>
            <Cmd text={bench.command(side === 'candidate' ? candidate.value.id : 'production')} />
            <button type="button" class="btn primary" disabled={running || (side === 'candidate' && !cand)} onClick={() => runOne(bench.id)}>Run {bench.title.toLowerCase().split(':')[0]}</button>
          </div>
        ) : null}
        <p class="notes">Not offered here: <code>invest search</code> (a seeded search of the build space; long), <code>support-limits</code> (observes runs tick by tick; long), the stress and regression suites (their timings need a quiet machine and their baselines are files), and every full setting. Run those at the command line and load their results below.</p>
      </section>
      <LoadResults />
      <Held />
      <ReportView />
    </div>
  );
}

function LoadResults() {
  const [text, setText] = useState('');
  const [said, setSaid] = useState<string[]>([]);
  const take = (source: string, t: string): string => {
    let v: unknown;
    try { v = JSON.parse(t); } catch (e) { return `${source}: not JSON (${e instanceof Error ? e.message : String(e)})`; }
    if (v && typeof v === 'object' && (v as { format?: unknown }).format === 'bfg-balance-report') {
      try {
        const b = readBundle(v);
        for (const r of b.results) addResult({ source, value: r });
        if (b.findings) loadedFindings.value = { source, value: b.findings.raw };
        return `${source}: a report bundle with ${b.results.length} benchmark result(s)${b.findings ? ' and a findings report' : ''}`;
      } catch (e) { return `${source}: refused by REPORTS' readBundle: ${e instanceof Error ? e.message : String(e)}`; }
    }
    const list = Array.isArray(v) ? v : [v];
    const out: string[] = [];
    let n = 0;
    list.forEach((x, i) => {
      const why = checkBenchmark(x);
      if (why) out.push(`${source}${list.length > 1 ? ` [${i}]` : ''}: not a benchmark result (${why})`);
      else { addResult({ source, value: x as BenchmarkResult }); n++; }
    });
    return [`${source}: ${n} benchmark result(s) taken`, ...out].join('; ');
  };
  const files = async (fl: FileList | null) => {
    if (!fl) return;
    const msgs: string[] = [];
    for (const f of [...fl]) msgs.push(take(f.name, await readFile(f)));
    setSaid(msgs);
  };
  return (
    <section class="card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void files(e.dataTransfer?.files ?? null); }}>
      <h2>Load results from the command line</h2>
      <p class="notes">A benchmark result (<code>balance/out/bench/&lt;kind&gt;/&lt;id&gt;.json</code>) or a report bundle (<code>balance/out/report/report.json</code>). Choose files, drop them here, or paste the JSON.</p>
      <Field label="Choose files" id="ld-file">
        <input id="ld-file" type="file" multiple accept=".json,application/json" onChange={(e) => void files((e.currentTarget as HTMLInputElement).files)} />
      </Field>
      <details class="fold">
        <summary>Paste JSON</summary>
        <Field label="A result, a list of results, or a bundle" id="ld-paste">
          <textarea id="ld-paste" rows={5} value={text} spellcheck={false} onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
        </Field>
        <button type="button" class="btn" disabled={!text.trim()} onClick={() => { setSaid([take('pasted', text)]); setText(''); }}>Take it</button>
      </details>
      {said.length ? <ul class="tight" role="status">{said.map((s, i) => <li key={i}>{s}</li>)}</ul> : null}
    </section>
  );
}

function Held() {
  const list = benchResults.value;
  if (!list.length) return null;
  return (
    <section class="card">
      <h2>Results in this page ({list.length})</h2>
      <div class="scroll">
        <table class="t">
          <thead><tr><th>benchmark</th><th>id</th><th>configuration</th><th>runs</th><th>seeds</th><th>from</th><th>time here</th><th>hash</th><th /></tr></thead>
          <tbody>
            {list.map((h, i) => (
              <tr key={`${h.value.kind}/${h.value.id}/${h.value.config.hash}`}>
                <td>{h.value.title}<div class="meta">{h.value.kind}</div></td><td><code>{h.value.id}</code></td><td>{h.value.config.id}</td>
                <td class="n">{h.value.runs.toLocaleString('en-GB')}</td><td>{h.value.seeds.join(', ')}</td><td>{h.source}</td>
                <td class="n">{h.ms ? `${fmt(h.ms / 1000)} s` : '–'}</td><td><code>{h.value.hash}</code></td>
                <td><button type="button" class="btn ghost small" onClick={() => { benchResults.value = list.filter((_, k) => k !== i); }}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details class="fold">
        <summary>Copy a result as JSON</summary>
        <ExportOne list={list} />
      </details>
    </section>
  );
}

function ExportOne({ list }: { list: HeldResult[] }) {
  const [k, setK] = useState('0');
  const h = list[Number(k)] ?? list[0];
  return (
    <>
      <Select label="Result" id="ex-pick" value={k} onChange={setK} options={list.map((x, i) => ({ id: String(i), label: `${x.value.kind} ${x.value.id} (${x.value.config.id})` }))} />
      {h ? <CopyBox id="ex-json" label={`balance/out/bench/${h.value.kind}/${h.value.id}.json`} text={JSON.stringify(h.value)} rows={4} /> : null}
    </>
  );
}

function ReportView() {
  const list = benchResults.value;
  const [view, setView] = useState<'report' | 'compare'>('report');
  const [withFindings, setWithFindings] = useState(true);
  const diff = candidateDiff.value;
  const today = __BALANCE_BUILT__;
  const prodHash = configHash(productionConfig());
  const prod = list.filter((h) => h.value.config.hash === prodHash || h.value.config.id === 'production');
  const other = list.filter((h) => !prod.includes(h));
  const comparable = prod.some((a) => other.some((b) => matchKey(a.value) === matchKey(b.value)));
  const html = useMemo(() => {
    if (!list.length) return '';
    const fr = loadedFindings.value && !list.some((h) => h.source === 'lab') ? loadedFindings.value : { source: 'Balance Lab (FINDINGS run in the page)', value: findings.value };
    const bundle = (rs: HeldResult[], title: string, withF: boolean) => makeBundle({
      title, results: rs.map((h) => ({ source: h.source, value: h.value })), findings: withF ? fr : null, date: today,
      command: 'Balance Lab (in the browser)', hashScenario: scenarioHash,
    });
    if (view === 'compare' && comparable) {
      const a = bundle(prod, 'Production', false), b = bundle(other, other[0]?.value.config.id ?? 'candidate', false);
      const ids = [...new Set(other.map((h) => h.value.config.id))];
      const sameCandidate = ids.length === 1 && ids[0] === candidate.value.id;
      return renderComparison(compareBundles(a, b, { kind: 'configs', title: 'Two configurations compared (Balance Lab)', labelA: 'production', labelB: ids.join(', '), configDiff: sameCandidate ? diff.changed : null }));
    }
    return renderReport(bundle(list, 'Balance Lab report', withFindings));
  }, [list, view, withFindings, comparable, findings.value, loadedFindings.value, diff]);
  const bundleJson = useMemo(() => (list.length ? JSON.stringify(makeBundle({ title: 'Balance Lab report', results: list.map((h) => ({ source: h.source, value: h.value })), findings: { source: 'Balance Lab', value: findings.value }, date: today, command: 'Balance Lab (in the browser)', hashScenario: scenarioHash })) : ''), [list, findings.value]);
  const dark = html.replace('<html', '<html data-theme="dark"');
  if (!list.length) return <section class="card"><h2>Report</h2><p class="notes">Run a benchmark or load a result: REPORTS' page of it appears here (heat maps with the target beside the measurement, bars, curves, findings).</p></section>;
  return (
    <section class="card wide">
      <h2>Report</h2>
      <div class="inline">
        <Select label="Show" id="rp-view" value={comparable ? view : 'report'} onChange={setView} options={[{ id: 'report', label: 'REPORTS\' page of every result here' }, ...(comparable ? [{ id: 'compare' as const, label: 'the candidate against production (REPORTS\' comparison)' }] : [])]} />
        <Check id="rp-f" label="with the findings" checked={withFindings} onChange={setWithFindings} />
      </div>
      <p class="notes">This is the command line's own report page (<code>bun scripts/balance.ts report</code>), made in the browser from the results above.{comparable ? '' : ' A comparison appears when a benchmark has results under production and under another configuration.'}</p>
      <iframe class="report" title="Balance report" srcdoc={dark} />
      <details class="fold">
        <summary>Copy the report bundle (report.json)</summary>
        <CopyBox id="rp-json" label="report.json" rows={4} text={bundleJson} />
      </details>
    </section>
  );
}
