// Form fields of the editors (owner: LAB): labelled, 44 px targets, 16 px text, the validator's reasons beside them.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Issues } from './bits';

export function Field({ label, id, children, issues, hint }: { label: string; id: string; children: ComponentChildren; issues?: { path?: string; reason: string }[]; hint?: string }) {
  return (
    <div class={`field${issues?.length ? ' bad' : ''}`}>
      <label for={id}>{label}</label>
      {children}
      {hint ? <div class="hint">{hint}</div> : null}
      {issues ? <Issues list={issues} /> : null}
    </div>
  );
}

/** A number; empty means "not set" (the framework's default). */
export function NumField({ label, id, value, onChange, issues, hint, step = 'any', placeholder }: {
  label: string; id: string; value: number | undefined; onChange: (v: number | undefined) => void; issues?: { path?: string; reason: string }[]; hint?: string; step?: string; placeholder?: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => { if (Number(text) !== value && !(text === '' && value === undefined)) setText(value === undefined ? '' : String(value)); }, [value]);
  return (
    <Field label={label} id={id} issues={issues} hint={hint}>
      <input id={id} type="text" inputMode="decimal" value={text} placeholder={placeholder ?? 'default'} step={step}
        onInput={(e) => {
          const t = (e.currentTarget as HTMLInputElement).value;
          setText(t);
          if (t.trim() === '') onChange(undefined);
          else if (Number.isFinite(Number(t))) onChange(Number(t));
        }} />
    </Field>
  );
}

export function TextField({ label, id, value, onChange, issues, hint, mono }: { label: string; id: string; value: string; onChange: (v: string) => void; issues?: { path?: string; reason: string }[]; hint?: string; mono?: boolean }) {
  return (
    <Field label={label} id={id} issues={issues} hint={hint}>
      <input id={id} type="text" class={mono ? 'mono' : ''} value={value} spellcheck={false} autoCapitalize="off" autoComplete="off"
        onInput={(e) => onChange((e.currentTarget as HTMLInputElement).value)} />
    </Field>
  );
}

export function Select<T extends string>({ label, id, value, options, onChange, issues, hint }: {
  label: string; id: string; value: T; options: readonly { id: T; label: string; group?: string }[]; onChange: (v: T) => void; issues?: { path?: string; reason: string }[]; hint?: string;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  const opt = (o: { id: T; label: string }) => <option key={o.id} value={o.id}>{o.label}</option>;
  return (
    <Field label={label} id={id} issues={issues} hint={hint}>
      <select id={id} value={value} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value as T)}>
        {groups.length > 1 ? groups.map((g) => <optgroup key={g} label={g}>{options.filter((o) => (o.group ?? '') === g).map(opt)}</optgroup>) : options.map(opt)}
      </select>
    </Field>
  );
}

export function Check({ label, id, checked, onChange }: { label: ComponentChildren; id: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="check" for={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)} />
      <span>{label}</span>
    </label>
  );
}
