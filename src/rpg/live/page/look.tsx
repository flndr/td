// Section 6, where the look differs and what would be given up: LOOK's findings (look.json and its pictures, made
// at build time by scripts/live-look.ts). Read loosely until its shape stands: plain text fields as paragraphs,
// lists as lists, picture paths as pictures. Owner: PAGE.
import type { JSX } from 'preact';
import { loadLook, lookPicture } from './data';
import { Section, Tag } from './ui';

type O = Record<string, unknown>;
const isPic = (s: string) => /\.(webp|png|jpe?g)$/i.test(s);
const nice = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

function Pic({ path, alt }: { path: string; alt: string }): JSX.Element {
  const url = lookPicture(path);
  return url ? <img src={url} alt={alt} loading="lazy" /> : <span class="lp-tiny">Picture not shipped: {path}</span>;
}

function Value({ v, k, depth }: { v: unknown; k: string; depth: number }): JSX.Element | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return isPic(v) ? <Pic path={v} alt={k} /> : <span>{v}</span>;
  if (typeof v === 'number' || typeof v === 'boolean') return <span class="lp-num">{String(v)}</span>;
  if (Array.isArray(v)) {
    const pics = v.filter((x): x is string => typeof x === 'string' && isPic(x));
    if (pics.length === v.length && pics.length) return <div class="lp-look">{pics.map((p) => <Pic key={p} path={p} alt={k} />)}</div>;
    return <ul>{v.map((x, i) => <li key={i}><Value v={x} k={k} depth={depth + 1} /></li>)}</ul>;
  }
  if (depth > 4) return <span class="lp-tiny">{JSON.stringify(v).slice(0, 200)}</span>;
  const o = v as O;
  return (
    <div>
      {Object.entries(o).map(([kk, vv]) => (
        <div key={kk} style={{ margin: '3px 0' }}>
          {typeof vv === 'object' && vv !== null ? <><div class="lp-cap"><b>{nice(kk)}</b></div><Value v={vv} k={kk} depth={depth + 1} /></>
            : <span class="lp-fine">{nice(kk)}: <Value v={vv} k={kk} depth={depth + 1} /></span>}
        </div>
      ))}
    </div>
  );
}

export function lookLines(): string[] {
  const L = loadLook();
  return L.ok ? ['Where the look differs: from look.json (compared at build, not on this device)'] : [L.why];
}

export function Look(): JSX.Element {
  const L = loadLook();
  return (
    <Section id="look" n={6} title="Where the look differs">
      {!L.ok ? <p class="lp-note">{L.why} Until then, section 1 shows the two side by side, enlarged and laid over each other.</p> : (
        <>
          <p class="lp-tiny">Compared when the page was built, on the computer that built it <Tag kind="counted" /></p>
          <Value v={L.data} k="look" depth={0} />
        </>
      )}
    </Section>
  );
}
