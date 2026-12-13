// Section 4, download: SIZES' count (sizes.json, counted when it was built) as a small table and one sentence.
// Read loosely: whatever is missing shows as "not counted yet". Owner: PAGE.
import type { JSX } from 'preact';
import { loadSizes } from './data';
import { chunkMs } from './device';
import { ms } from './measure';
import { Section, Tag } from './ui';

type O = Record<string, unknown>;
const obj = (x: unknown): O | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as O) : null);
const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const rows = (x: unknown): string[][] | null => (Array.isArray(x) && x.every((r) => Array.isArray(r)) ? (x as unknown[][]).map((r) => r.map(String)) : null);
const kB = (n: number | null) => (n === null ? 'not counted' : `${(n / 1000).toFixed(1)} kB`);

function Table({ columns, body, unit }: { columns: string[]; body: string[][]; unit?: string }): JSX.Element {
  return (
    <table class="lp-table">
      <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      {unit && <caption class="lp-tiny" style={{ captionSide: 'bottom', textAlign: 'left', paddingTop: '4px' }}>In {unit} (1 kB = 1000 bytes).</caption>}
    </table>
  );
}

export function sizesLines(): string[] {
  const L = loadSizes();
  if (!L.ok) return [L.why];
  const page = obj(L.data.page);
  const out = [`Download count made ${str(L.data.made) ?? 'at an unknown time'} (counted at build, not on this device)`];
  if (page && str(page.sentence)) out.push(str(page.sentence)!);
  return out;
}

export function Download(): JSX.Element {
  const L = loadSizes();
  if (!L.ok) {
    return (
      <Section id="download" n={4} title="Download">
        <p class="lp-note">{L.why}</p>
      </Section>
    );
  }
  const d = L.data, page = obj(d.page), code = obj(d.code);
  const table = obj(page?.table), outlook = obj(page?.outlook);
  const columns = (Array.isArray(table?.columns) ? (table!.columns as unknown[]).map(String) : null);
  const body = rows(table?.rows), files = rows(table?.files), oRows = rows(outlook?.rows);
  const part = (k: string) => obj(obj(code?.[k])?.size ?? code?.[k]);
  const hw = obj(code?.hardware);
  return (
    <Section id="download" n={4} title="Download">
      <p>{str(page?.sentence) ?? 'Not counted yet: the sentence is missing from sizes.json.'} <Tag kind="counted" /></p>
      {columns && body ? <Table columns={columns} body={body} unit={str(table?.unit) ?? undefined} /> : <p class="lp-note">Not counted yet: the table is missing from sizes.json.</p>}
      {str(table?.note) && <p class="lp-tiny">{str(table?.note)}</p>}
      {files && columns && (
        <>
          <h3>Files fetched</h3>
          <Table columns={[columns[0], 'Baked: board', 'Baked: with portraits', 'Device: code files']} body={files} />
        </>
      )}
      <h3>The code, once</h3>
      <div class="lp-kv">
        <span>three.js as bundled</span><span>{kB(num(part('threeUsed')?.gzip))} gzip, {kB(num(part('threeUsed')?.brotli))} brotli</span>
        <span>Shared kit and parts</span><span>{kB(num(part('shared')?.gzip))} gzip, {kB(num(part('shared')?.brotli))} brotli</span>
        <span>The Gunner's model</span><span>{kB(num(part('gunner')?.gzip))} gzip, {kB(num(part('gunner')?.brotli))} brotli</span>
        {hw && Object.entries(hw).map(([k, v]) => <><span key={`${k}-n`}>Second weapon: {k}</span><span key={`${k}-v`}>{kB(num(obj(v)?.gzip))} gzip</span></>)}
        <span>Added once (three.js, shared, Gunner)</span><span>{kB(num(obj(part('addedOnce'))?.gzip))} gzip</span>
      </div>
      {str(d.wire) && <p class="lp-tiny">{str(d.wire)}</p>}
      {oRows && columns && (
        <details>
          <summary>All seven guns, an outlook</summary>
          <Table columns={columns} body={oRows} unit="kB" />
          {str(outlook?.note) && <p class="lp-tiny">{str(outlook?.note)}</p>}
        </details>
      )}
      <p class="lp-tiny">Counted when the page was built ({str(d.made) ?? 'time not given'}, three.js {str(d.three) ?? '?'}): code measured by building it, pictures counted from the game's manifest. {str(d.units) ?? ''}</p>
      <p class="lp-tiny">Measured here: loading and starting the renderer's code took {chunkMs.value !== null ? ms(chunkMs.value) : 'not measured yet (it loads with the first picture made)'} on this device in this visit (from the page's own files, perhaps from the browser's cache).</p>
    </Section>
  );
}
