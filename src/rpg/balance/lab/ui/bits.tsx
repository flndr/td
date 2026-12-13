// Small parts every tab uses (owner: LAB): provenance marks, copy boxes, tiles, number formatting, the tooltip.
import { useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { Provenance } from '../../bench/types';
import { GLYPH } from '../../report/html';
import { PROVENANCE_TEXT, fmtNumber } from '../../report/cells';

/** A provenance mark: its shape and its word (never colour alone). */
export function Pv({ p, short }: { p: Provenance; short?: boolean }) {
  return (
    <span class={`pv pv-${p}`} title={PROVENANCE_TEXT[p]}>
      <span aria-hidden="true">{GLYPH[p]}</span>
      {short ? <span class="sr">{p}</span> : p}
    </span>
  );
}

/** The key to the marks, shown once per tab. */
export function PvKey() {
  return (
    <p class="pvkey">
      <Pv p="measured" /> came out of runs of the game's fight · <Pv p="derived" /> computed from measured numbers by the framework ·{' '}
      <Pv p="game" /> the game's own number (data or a tower's sheet) · <Pv p="target" /> what the design hopes for · <Pv p="hypothesis" /> a starting guess of the owner's brief
    </p>
  );
}

/** A number as REPORTS writes it; float dust below 1e-9 is shown as 0 (display only). */
export const fmt = (v: number | null | undefined, unit = ''): string => (v === null || v === undefined || Number.isNaN(v) ? '–' : fmtNumber(Math.abs(v) < 1e-9 ? 0 : v, unit));

/** One figure in a tile, with its provenance. */
export function Tile({ label, value, p, sub }: { label: string; value: ComponentChildren; p: Provenance; sub?: ComponentChildren }) {
  return (
    <div class="tile">
      <div class="tl">{label} <Pv p={p} short /></div>
      <div class="tv">{value}</div>
      {sub ? <div class="ts">{sub}</div> : null}
    </div>
  );
}

/** Copies text with the clipboard where the browser allows it; otherwise selects the text box for the person. */
export function CopyBox({ text, label, rows = 6, id }: { text: string; label: string; rows?: number; id: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [said, setSaid] = useState('');
  const copy = () => {
    const select = () => { ref.current?.focus(); ref.current?.select(); };
    const done = (ok: boolean) => { setSaid(ok ? 'Copied' : 'Copying was refused: the text is selected, copy it by hand'); if (!ok) select(); setTimeout(() => setSaid(''), 2500); };
    try {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
      else done(false);
    } catch { done(false); }
  };
  return (
    <div class="copybox">
      <div class="row">
        <label for={id}>{label}</label>
        <button type="button" class="btn small" onClick={copy}>Copy</button>
        <span class="said" role="status">{said}</span>
      </div>
      <textarea id={id} ref={ref} readOnly rows={rows} value={text} spellcheck={false} />
    </div>
  );
}

/** A command line, selectable, with a Copy button. */
export function Cmd({ text }: { text: string }) {
  const ref = useRef<HTMLElement>(null);
  const [said, setSaid] = useState('');
  const copy = () => {
    const select = () => { const r = document.createRange(); if (ref.current) { r.selectNodeContents(ref.current); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); } };
    const done = (ok: boolean) => { setSaid(ok ? 'Copied' : 'Selected'); if (!ok) select(); setTimeout(() => setSaid(''), 2000); };
    try { if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); else done(false); } catch { done(false); }
  };
  return (
    <div class="cmd">
      <code ref={ref}>{text}</code>
      <button type="button" class="btn small" onClick={copy} aria-label="Copy the command">{said || 'Copy'}</button>
    </div>
  );
}

/** Reasons of a validator, beside a field. */
export function Issues({ list }: { list: { path?: string; reason: string }[] }) {
  if (!list.length) return null;
  return (
    <ul class="issues" role="alert">
      {list.map((i, k) => <li key={k}><span aria-hidden="true">✕ </span>{i.path ? <code>{i.path}</code> : null} {i.reason}</li>)}
    </ul>
  );
}

/** A progress line with a Cancel button. */
export function Progress({ done, total, label, onCancel, started }: { done: number; total: number; label: string; onCancel: () => void; started?: number }) {
  const pct = total ? Math.round((100 * done) / total) : 0;
  const secs = started ? Math.round((performance.now() - started) / 1000) : null;
  return (
    <div class="progress" role="status">
      <div class="bar"><span style={{ width: `${pct}%` }} /></div>
      <div class="row">
        <span>{label}{total ? ` · ${pct}%` : ''}{secs !== null ? ` · ${secs} s` : ''}</span>
        <button type="button" class="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Reads a file the person chose (a file input or a dropped file) as text. */
export function readFile(f: File): Promise<string> {
  return f.text();
}
