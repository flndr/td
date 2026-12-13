// The page's frame: a short introduction, the seven sections in the brief's order, and links to them. Owner: PAGE.
import type { JSX } from 'preact';
import { SideBySide } from './side';
import { Measured } from './measured';
import { Facings } from './facings';
import { Download } from './download';
import { Fallback } from './fallback';
import { Look } from './look';
import { CopyResults } from './copy';
import { Section } from './ui';
import { support } from './device';

declare const __LIVE_SHIPPED__: string;

const NAV: [string, string][] = [['side', 'Side by side'], ['measured', 'Measured'], ['facings', 'Facings'], ['download', 'Download'], ['fallback', 'Cannot render'], ['look', 'Look'], ['copy', 'Copy']];

export function App(): JSX.Element {
  const s = support();
  return (
    <div class="lp">
      <div class="lp-col">
        <h1>Towers made on this device</h1>
        <p class="lp-fine">A trial for the Gunner only: its pictures made here with three.js from the same models the bake uses, beside the pictures baked ahead of time that the game ships today. In the game the baked pictures stay the default.</p>
        <p class="lp-fine">Every number on this page is either <b>measured here</b>, on this device, when you press its button, or <b>counted at build</b> when the page was made; each says which. Section 7 copies them all.</p>
        {!s.ok && <p class="lp-warn">This device cannot make the pictures: {s.why ?? 'no reason given'}. The baked side and the counts still show.</p>}
        <nav class="lp-nav" aria-label="Sections">{NAV.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}</nav>
        <SideBySide />
        <Measured />
        <Section id="facings" n={3} title="16 facings or more"><Facings /></Section>
        <Download />
        <Fallback />
        <Look />
        <CopyResults />
        <p class="lp-tiny">The baked Gunner pictures shipped with this page for the comparison: {typeof __LIVE_SHIPPED__ === 'string' ? __LIVE_SHIPPED__ : 'served from the game\'s folder (development)'}.</p>
      </div>
    </div>
  );
}
