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
const rows = (x: unknown): string[][] | null => (Array.isArray(x) && x.every((r) => Array.isArray(r)) ? (x as unknown[][]).map((r) => r.map(String)) : null);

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
  const d = L.data, page = obj(d.page);
  const table = obj(page?.table), outlook = obj(page?.outlook);
  const columns = (Array.isArray(table?.columns) ? (table!.columns as unknown[]).map(String) : null);
  const body = rows(table?.rows), files = rows(table?.files), oRows = rows(outlook?.rows);
  const codeRows = obj(page?.codeRows);
  const codeCols = Array.isArray(codeRows?.columns) ? (codeRows!.columns as unknown[]).map(String) : null;
  const codeBody = rows(codeRows?.rows);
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
      <h3>The code{str(page?.basis) ? `, as built: ${str(page?.basis)}` : ''}</h3>
      {codeCols && codeBody ? <Table columns={codeCols} body={codeBody} unit={str(codeRows?.unit) ?? undefined} /> : <p class="lp-note">Not counted yet: the code rows are missing from sizes.json.</p>}
      {str(d.wire) && <p class="lp-tiny">{str(d.wire)}</p>}
      {oRows && columns && (
        <>
          <h3>All seven guns: an outlook, not built</h3>
          <Table columns={['Different towers met', ...columns.slice(1)]} body={oRows} unit="kB" />
          <p class="lp-tiny">{str(outlook?.note) ?? 'An outlook: the other guns are not part of the trial.'}</p>
        </>
      )}
      <p class="lp-tiny">Counted when the page was built ({str(d.made) ?? 'time not given'}, three.js {str(d.three) ?? '?'}): code measured by building it, pictures counted from the game's manifest. {str(d.units) ?? ''}</p>
      <p class="lp-tiny">Measured here: loading and starting the renderer's code took {chunkMs.value !== null ? ms(chunkMs.value) : 'not measured yet (it starts with the first picture made)'} on this device in this visit. On this page the code for the page's own thread is inside the page (so that it works in the artifact's frame) and the worker's code is a file beside it, so this is mostly the time to start it, not the download the game would have; that is SIZES' count above.</p>
    </Section>
  );
}
