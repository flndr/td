// Section 7, copy my results: one text with every number measured in this visit, the settings used, and the
// device's own description of itself. Written to the clipboard only from the tap; if the browser refuses, the
// text is shown in a box to select and copy by hand. Nothing leaves the page by itself. Owner: PAGE.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { LIVE_RENDER_VERSION } from '../render';
import { chunkMs, deviceDescription, settingsText, diag } from './device';
import { results } from './results';
import { sizesLines } from './download';
import { lookLines } from './look';
import { ms } from './measure';
import { Section } from './ui';

declare const __LIVE_BUILT__: string;
declare const __LIVE_SHIPPED__: string;

export function resultText(): string {
  const r = results.value;
  const out = [
    'BFG towers made on the device: results from the comparison page',
    `Page built ${typeof __LIVE_BUILT__ === 'string' ? __LIVE_BUILT__ : 'in development'}, renderer version ${LIVE_RENDER_VERSION}; copied ${new Date().toISOString()}`,
    '',
    'This device (as it describes itself):',
    ...deviceDescription().map((l) => `  ${l}`),
    '',
    `Settings now: ${settingsText()}`,
    `Renderer code loaded and started in: ${chunkMs.value !== null ? ms(chunkMs.value) : 'not loaded in this visit'}`,
    '',
    'Measured on this device in this visit:',
  ];
  const keys = Object.keys(r);
  if (!keys.length) out.push('  nothing yet: press the buttons in sections 2 and 3');
  for (const k of keys) {
    const x = r[k];
    out.push(`- ${x.title} (at ${x.at}${x.settings ? `; ${x.settings}` : ''})`);
    for (const l of x.lines) out.push(`    ${l}`);
  }
  out.push('', 'What happened in this visit (seconds since the page opened):');
  for (const l of diag.value) out.push(`  ${l}`);
  if (!diag.value.length) out.push('  nothing yet');
  out.push('', 'Counted at build (not measured here):');
  for (const l of sizesLines()) out.push(`  ${l}`);
  for (const l of lookLines()) out.push(`  ${l}`);
  if (typeof __LIVE_SHIPPED__ === 'string') out.push(`  Baked pictures shipped with the page: ${__LIVE_SHIPPED__}`);
  return out.join('\n');
}

export function CopyResults(): JSX.Element {
  const [shown, setShown] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  void results.value;
  const copy = () => {
    const text = resultText();
    setShown(null); setSaid('');
    try {
      const p = navigator.clipboard?.writeText(text);
      if (!p) { setShown(text); setSaid('This browser gives the page no clipboard here. Select the text below and copy it.'); return; }
      p.then(() => setSaid('Copied. Paste it back to the lead.'), () => { setShown(text); setSaid('The browser did not allow copying. Select the text below and copy it.'); });
    } catch {
      setShown(text); setSaid('The browser did not allow copying. Select the text below and copy it.');
    }
  };
  return (
    <Section id="copy" n={7} title="Copy my results">
      <p class="lp-fine">One text with every number measured on this device in this visit, the settings used and how the device describes itself. Nothing is sent anywhere: you paste it back yourself.</p>
      <button type="button" class="lp-btn lp-gold" style={{ width: '100%' }} onClick={copy}>Copy my results</button>
      <div class="lp-row">
        <button type="button" class="lp-btn" onClick={() => { setShown(resultText()); setSaid('Select the text below and copy it.'); }}>Show the text</button>
      </div>
      {said && <p class="lp-fine" role="status">{said}</p>}
      {shown && <textarea class="lp-copy" readOnly value={shown} rows={14} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />}
    </Section>
  );
}
