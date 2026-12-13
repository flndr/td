// The website's workshop pages, checked from the sources without a browser: the assembly knows the Balance Lab,
// the balance report and the previews; the report's committed snapshot is one self-contained HTML document; each
// preview's data has what its page needs, and its page builds with the status line from the data.
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREVIEWS } from '../src/site/preview/index';
import { page, type Page } from '../src/site/preview/layout';

const ROOT = join(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('the site assembly', () => {
  const src = read('scripts/site-assemble.ts');
  test('builds the Balance Lab and puts it under lab/', () => {
    expect(src).toContain("'vite.balancelab.config.ts'");
    expect(src).toMatch(/from: 'dist-balancelab', to: 'lab'/);
  });
  test('copies the published summary to lab/report/', () => {
    expect(src).toContain("from: 'balance/published/summary.html', to: 'lab/report'");
  });
  test('builds the previews', () => {
    expect(src).toContain('buildPreviews(OUT');
    expect(read('src/site/preview/build.ts')).toContain("join(out, 'preview', p.id)");
  });
  test('the menu and the landing page link all three', () => {
    const nav = read('src/site/shared/nav.tsx'), home = read('src/site/home/main.tsx');
    for (const s of ["'lab/'", "'lab/report/'", 'preview/${p.id}/']) expect(nav).toContain(s);
    for (const s of ["'lab/'", "'lab/report/'", 'preview/${p.id}/', 'id="workshop"']) expect(home).toContain(s);
  });
});

describe('the published balance summary', () => {
  const html = read('balance/published/summary.html');
  test('is one whole, self-contained HTML document', () => {
    expect(html.trimStart().slice(0, 15).toLowerCase()).toBe('<!doctype html>');
    expect(html.match(/<html[\s>]/gi)?.length).toBe(1);
    expect(html.trimEnd().toLowerCase().endsWith('</html>')).toBe(true);
    expect(html).not.toMatch(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)=["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/@import|url\(\s*['"]?(?:https?:)?\/\//i);
    expect(html.length).toBeLessThan(3 * 1024 * 1024);
  });
  test('its facts are written beside it', () => {
    const f = JSON.parse(read('balance/published/summary.json'));
    expect(f.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(f.engine).toMatch(/^[0-9a-f]{8,}$/);
    expect(f.runs).toBeGreaterThan(0);
    expect(f.bytes).toBe(Buffer.byteLength(html));
  });
});

describe('the previews', () => {
  test('every preview has its folder, its page module and its picture', () => {
    expect(PREVIEWS.length).toBeGreaterThan(0);
    for (const p of PREVIEWS) {
      const dir = join(ROOT, 'src/site/preview', p.id);
      expect(existsSync(join(dir, 'preview.ts'))).toBe(true);
      expect(existsSync(join(dir, p.picture))).toBe(true);
      expect(p.status.length).toBeGreaterThan(0);
    }
  });

  test('the Plasma data has what its page needs', () => {
    const D = JSON.parse(read('concept/docs/next/data/plasma.json'));
    for (const k of ['status', 'name', 'tagline', 'identity', 'decisionNote', 'plainLook', 'elementsRule', 'pairingWords']) expect(typeof D[k]).toBe('string');
    expect(D.status.length).toBeGreaterThan(0);
    for (const k of ['line', 'deliveryNote', 'derivation', 'shape', 'directDps', 'defaultTargeting']) expect(D.base[k]).toBeDefined();
    expect(D.bands.plain.min).toBeLessThan(D.bands.plain.max);
    expect(D.forms.map((f: { id: string }) => f.id)).toEqual(['lance', 'field', 'storm']);
    for (const f of D.forms) for (const k of ['name', 'tagline', 'best', 'whatChanges', 'numbers', 'upgrades', 'goodAgainst', 'weakAgainst', 'look']) expect(f[k]).toBeDefined();
    expect(D.lanes.length).toBe(4);
    expect(D.table.length).toBe(13);
    for (const r of D.table) expect(['++', '+', '~', '-']).toContain(r.grade);
    for (const k of ['compare', 'pairings', 'elements', 'cost', 'notNeeded', 'choices', 'words']) expect(D[k].length).toBeGreaterThan(0);
    const art = JSON.parse(read('src/site/preview/plasma/art.json'));
    for (const h of ['plain', 'lance', 'field', 'storm']) {
      expect(art.board.heads[h].frames.length).toBe(art.facings.length);
      expect(existsSync(join(ROOT, 'src/site/preview/plasma', art.board.heads[h].src))).toBe(true);
      expect(existsSync(join(ROOT, `src/site/preview/plasma/img/look-${h}.webp`))).toBe(true);
    }
  });

  test('the Plasma page builds, says its status and speaks to you', async () => {
    const D = JSON.parse(read('concept/docs/next/data/plasma.json'));
    const mod = (await import('../src/site/preview/plasma/preview')) as { default: (dir: string) => Page };
    const html = page(mod.default(join(ROOT, 'src/site/preview/plasma')));
    expect(html).toContain(`<p class="notin">${D.status}</p>`);
    expect(html).not.toMatch(/\bthe owner\b/i);
    expect(html.match(/class="tile"/g)?.length).toBe(4);
    expect(html.match(/<canvas /g)?.length).toBe(4);
    expect(html).not.toMatch(/\b(?:src|href)="(?:https?:)?\/\//);
    expect(html).not.toMatch(/url\((?:https?:)?\/\//);
  });
});
