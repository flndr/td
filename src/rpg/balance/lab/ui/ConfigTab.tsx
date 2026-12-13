// CONFIGURATION: the candidate configuration (owner: LAB). The list is CONFIG's registry of tunables (tunables()),
// the differences are CONFIG's diffConfigs, the reasons are CONFIG's validateConfig, the file is CONFIG's format.
// The candidate lives only in this page; it is applied, for a run, inside the worker by runScenario.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseConfig } from '../../config/apply';
import type { TunableDesc, TunableSection } from '../../config/types';
import { CopyBox, Issues, Pv, fmt, readFile } from './bits';
import { Field, NumField, Select, TextField } from './fields';
import { TUNABLES, candidate, candidateCheck, candidateConfig, candidateDiff, candidateIdOk, setCandidate } from './store';

const SECTIONS: TunableSection[] = ['4.1 towers', '4.2 forms and upgrades', '4.3 elements', '4.4 enemies', '4.5 waves and economy', 'limits', 'progression'];
const ROW = 84;

export function ConfigTab() {
  const c = candidate.value;
  const check = candidateCheck.value;
  const diff = candidateDiff.value;
  return (
    <div class="tabpage">
      <div class="notice"><b>Nothing here changes the game.</b> The candidate lives only in this page. Copy the configuration to keep it: save it as <code>balance/configs/{c.id || '<id>'}.json</code> and the command line reads it with <code>--config={c.id || '<id>'}</code>.</div>
      <section class="card">
        <h2>The candidate</h2>
        <div class="grid">
          <TextField label="Id" id="cf-id" value={c.id} mono onChange={(v) => setCandidate({ ...c, id: v })} issues={candidateIdOk.value ? [] : [{ reason: 'lower-case letters, digits and -, at most 64, not "production"' }]} />
          <NumField label="Version" id="cf-ver" value={c.version} onChange={(v) => setCandidate({ ...c, version: v ?? 1 })} />
        </div>
        <TextField label="Description" id="cf-desc" value={c.description} onChange={(v) => setCandidate({ ...c, description: v })} />
        <p class="notes">{diff.changed.length} number{diff.changed.length === 1 ? '' : 's'} differ from production (CONFIG's difference). {check.ok ? <span class="ok"><span aria-hidden="true">✓ </span>CONFIG's validator accepts the candidate.</span> : <b>CONFIG's validator refuses it:</b>}</p>
        <Issues list={check.errors.map((e) => ({ path: e.path, reason: e.reason }))} />
        {diff.changed.length ? (
          <div class="scroll">
            <table class="t">
              <thead><tr><th>path</th><th>production <Pv p="game" short /></th><th>candidate</th><th /></tr></thead>
              <tbody>
                {diff.changed.map((d) => (
                  <tr key={d.path}>
                    <td><code>{d.path}</code></td><td class="n">{fmt(d.a)}</td><td class="n">{fmt(d.b)}</td>
                    <td><button type="button" class="btn ghost small" onClick={() => { const v = { ...c.values }; delete v[d.path]; setCandidate({ ...c, values: v }); }}>Undo</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p class="notes">Change a number in the list below to start.</p>}
        <CopyBox id="cf-json" label={`balance/configs/${c.id}.json`} text={JSON.stringify(candidateConfig.value, null, 2)} rows={8} />
        <LoadConfig />
      </section>
      <Browser />
    </div>
  );
}

function LoadConfig() {
  const [text, setText] = useState('');
  const [why, setWhy] = useState<string | null>(null);
  const use = (t: string) => {
    try {
      const cfg = parseConfig(JSON.parse(t));
      const values: Record<string, number> = {};
      for (const e of cfg.set) values[e.path] = e.value;
      setCandidate({ id: cfg.id === 'production' ? 'lab-candidate' : cfg.id, version: cfg.version, description: cfg.description, values });
      setWhy(null); setText('');
    } catch (e) { setWhy(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <details class="fold">
      <summary>Load a configuration file</summary>
      <p class="notes">A file of <code>balance/configs/</code>, read and checked by CONFIG's <code>parseConfig</code>. It replaces the candidate.</p>
      <Field label="Choose a file" id="cf-file">
        <input id="cf-file" type="file" accept=".json,application/json" onChange={async (e) => { const f = (e.currentTarget as HTMLInputElement).files?.[0]; if (f) use(await readFile(f)); }} />
      </Field>
      <Field label="Or paste its JSON" id="cf-paste">
        <textarea id="cf-paste" rows={5} value={text} spellcheck={false} onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      </Field>
      {why ? <pre class="err">{why}</pre> : null}
      <button type="button" class="btn" disabled={!text.trim()} onClick={() => use(text)}>Use it</button>
    </details>
  );
}

function Browser() {
  const all = TUNABLES();
  const [section, setSection] = useState<string>('all');
  const [q, setQ] = useState('');
  const c = candidate.value;
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((t) => (section === 'all' || (section === 'changed' ? t.path in c.values : t.section === section))
      && words.every((w) => t.path.toLowerCase().includes(w) || t.label.toLowerCase().includes(w)));
  }, [section, q, section === 'changed' ? c.values : null]);
  const counts = useMemo(() => Object.fromEntries(SECTIONS.map((s) => [s, all.filter((t) => t.section === s).length])), []);
  return (
    <section class="card">
      <h2>Every number of the game</h2>
      <p class="notes">{all.length.toLocaleString('en-GB')} tunable numbers from CONFIG's registry, grouped by the owner's brief section 4. Production values <Pv p="game" /> are the game's own; a changed value is the candidate's.</p>
      <div class="grid">
        <Select label="Group" id="cf-group" value={section} options={[{ id: 'all', label: `all (${all.length})` }, { id: 'changed', label: `changed in the candidate (${Object.keys(c.values).length})` }, ...SECTIONS.map((s) => ({ id: s, label: `${s} (${counts[s]})` }))]} onChange={setSection} />
        <TextField label="Search path or words" id="cf-q" value={q} onChange={setQ} hint="for example: gunner damage, enemy.bulwark, startGold" />
      </div>
      <p class="meta" role="status">{list.length.toLocaleString('en-GB')} shown</p>
      <VirtualList items={list} />
    </section>
  );
}

function VirtualList({ items }: { items: TunableDesc[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [h, setH] = useState(500);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (box.current) { box.current.scrollTop = 0; setTop(0); } }, [items]);
  const from = Math.max(0, Math.floor(top / ROW) - 4);
  const to = Math.min(items.length, Math.ceil((top + h) / ROW) + 4);
  return (
    <div class="vlist" ref={box} onScroll={(e) => setTop((e.currentTarget as HTMLDivElement).scrollTop)} role="list" aria-label="Tunable numbers">
      <div style={{ height: `${items.length * ROW}px`, position: 'relative' }}>
        {items.slice(from, to).map((t, k) => <TunableRow key={t.path} t={t} y={(from + k) * ROW} />)}
      </div>
    </div>
  );
}

function TunableRow({ t, y }: { t: TunableDesc; y: number }) {
  const c = candidate.value;
  const has = t.path in c.values;
  const [text, setText] = useState(has ? String(c.values[t.path]) : '');
  useEffect(() => { setText(t.path in c.values ? String(c.values[t.path]) : ''); }, [t.path, c.values[t.path]]);
  const err = candidateCheck.value.errors.filter((e) => e.path === t.path);
  const bounds = t.min !== undefined || t.max !== undefined ? `${t.min ?? '…'} to ${t.max ?? '…'}` : '';
  const id = `tn-${t.path.replace(/[^a-zA-Z0-9]/g, '_')}`;
  const put = (s: string) => {
    setText(s);
    const v = { ...c.values };
    const n = Number(s);
    if (s.trim() === '' || (Number.isFinite(n) && n === t.production)) delete v[t.path];
    else if (Number.isFinite(n)) v[t.path] = n;
    else return;
    setCandidate({ ...c, values: v });
  };
  return (
    <div class={`trow${has ? ' changed' : ''}${err.length ? ' bad' : ''}`} style={{ top: `${y}px`, height: `${ROW}px` }} role="listitem">
      <div class="tinfo">
        <label for={id} class="tlabel" title={t.label}>{t.label}{t.type === 'integer' ? ' (whole number)' : ''}</label>
        <code class="tpath" title={`${t.path}${t.note ? `\n${t.note}` : ''}\n${t.source}`}>{t.path}</code>
        <span class="tmeta">{t.section}{bounds ? ` · ${bounds}` : ''}{t.note ? ' · has a note (hover the path)' : ''}{err.length ? ` · ✕ ${err[0].reason}` : ''}</span>
      </div>
      <div class="tval">
        <span class="prod" title="the game's own value"><Pv p="game" short /> {fmt(t.production)}</span>
        <input id={id} type="text" inputMode="decimal" value={text} placeholder="same" aria-label={`candidate value of ${t.path}`} onInput={(e) => put((e.currentTarget as HTMLInputElement).value)} />
      </div>
    </div>
  );
}
