// Section 6, where the look differs and what would be given up: LOOK's findings (look.json and its pictures, made
// at build time by scripts/live-look.ts). Shown in the owner's order: the short answer, what would be given up,
// each difference with its pictures, what to look at on the phone. The long tables of look.json (every
// combination, every portrait) stay in the file. A look.json in another shape is shown as plain text.
import type { JSX } from 'preact';
import { loadLook, lookPicture } from './data';
import { Section, Tag } from './ui';

interface Difference { title: string; where: string; why: string; bringBack: string; cost: string; pictures: string[]; numbers: string }
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
function differences(v: unknown): Difference[] {
  if (!Array.isArray(v)) return [];
  return v.map(obj).map((d) => ({ title: str(d.title), where: str(d.where), why: str(d.why), bringBack: str(d.bringBack), cost: str(d.cost), pictures: strs(d.pictures), numbers: str(d.numbers) })).filter((d) => d.title);
}

/** One of LOOK's pictures. Most are three wide panels (baked, made on a device, the difference): they keep their
 *  height and are pushed sideways with a finger instead of being squeezed into the column. */
function Pic({ path, alt }: { path: string; alt: string }): JSX.Element {
  const url = lookPicture(path);
  if (!url) return <p class="lp-tiny">Picture not shipped: {path}</p>;
  const small = /-1x\./.test(path);
  return (
    <div style={{ overflowX: 'auto', margin: '6px 0', borderRadius: '8px', border: '1px solid var(--edge)', background: '#0a1324' }}>
      <img src={url} alt={alt} loading="lazy" style={small ? { display: 'block', maxWidth: '100%', height: 'auto' } : { display: 'block', height: '230px', width: 'auto', maxWidth: 'none' }} />
    </div>
  );
}

function Part({ label, text }: { label: string; text: string }): JSX.Element | null {
  return text ? <p class="lp-fine" style={{ margin: '5px 0' }}><b>{label}</b> {text}</p> : null;
}

export function lookLines(): string[] {
  const L = loadLook();
  if (!L.ok) return [L.why];
  const d = differences(L.data.differences);
  return ['Where the look differs (compared at build, not on this device):', ...d.map((x) => `  ${x.title}`), ...strs(L.data.givenUp).map((x) => `  given up: ${x}`)];
}

export function Look(): JSX.Element {
  const L = loadLook();
  if (!L.ok) return <Section id="look" n={6} title="Where the look differs"><p class="lp-note">{L.why} Until then, section 1 shows the two side by side, enlarged and laid over each other.</p></Section>;
  const D = L.data, diffs = differences(D.differences), given = strs(D.givenUp), phone = strs(D.onThePhone), how = obj(D.howCompared), muzzle = obj(D.muzzleCheck);
  const plain = !diffs.length && !str(D.summary);
  return (
    <Section id="look" n={6} title="Where the look differs">
      <p class="lp-tiny">Compared when the page was built, on the computer that built it, not on this device <Tag kind="counted" /></p>
      {plain && <pre class="lp-tiny" style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(D, null, 1).slice(0, 4000)}</pre>}
      {str(D.summary) && <p>{str(D.summary)}</p>}
      {given.length > 0 && (<><h3>What would be given up</h3><ul class="lp-fine">{given.map((g, i) => <li key={i}>{g}</li>)}</ul></>)}
      {diffs.length > 0 && <p class="lp-tiny">Each picture: the baked tower, the one made on a device, and their difference made four times stronger. Push a wide picture sideways.</p>}
      {diffs.map((d) => (
        <div key={d.title} class="lp-note" style={{ color: 'inherit' }}>
          <h3 style={{ marginTop: '2px' }}>{d.title}</h3>
          <Part label="Where:" text={d.where} />
          {d.pictures.map((p) => <Pic key={p} path={p} alt={d.title} />)}
          <Part label="Why:" text={d.why} />
          <Part label="To bring it back:" text={d.bringBack} />
          <Part label="Cost:" text={d.cost} />
          {d.numbers && <p class="lp-tiny">{d.numbers}</p>}
        </div>
      ))}
      {phone.length > 0 && (<><h3>What to look at on this phone</h3><ul class="lp-fine">{phone.map((g, i) => <li key={i}>{g}</li>)}</ul></>)}
      {str(muzzle.verdict) && (<><h3>Where shots start</h3><p class="lp-fine">{str(muzzle.verdict)}</p></>)}
      {Object.keys(how).length > 0 && (
        <details>
          <summary>How it was compared</summary>
          {(['drawing', 'portraits', 'numbers', 'machine', 'renderer'] as const).map((k) => <Part key={k} label={`${k.charAt(0).toUpperCase()}${k.slice(1)}:`} text={str(how[k])} />)}
          <p class="lp-tiny">The numbers of every combination and portrait are in look.json in the source (src/rpg/live/page/).</p>
        </details>
      )}
    </Section>
  );
}
