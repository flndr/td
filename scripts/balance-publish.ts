// Publishes the latest balance summary: copies the newest summary.html the report wrote under balance/out/
// (`bun scripts/balance.ts report --summary`, default balance/out/report/summary.html) into balance/published/,
// the snapshot the website serves at lab/report/ (scripts/site-assemble.ts). balance/out/ is not in git and
// takes hours of machine time to fill, so the site cannot make the summary itself: this copy is what it shows.
//
//   bun scripts/balance-publish.ts                 the newest balance/out/**/summary.html
//   bun scripts/balance-publish.ts <file.html>     that file
//   bun scripts/balance-publish.ts --check         only say what would be replaced
//
// Writes balance/published/summary.html, summary.json (date, configuration, engine, runs, read from the page) and
// README.md, and prints what it replaced. Then commit balance/published/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, 'balance/out');
const DEST = join(ROOT, 'balance/published');

export interface SummaryFacts {
  date: string | null;
  config: string | null;
  engine: string | null;
  benchmarks: number | null;
  runs: number | null;
  bytes: number;
  from: string;
  published: string;
}

/** The facts the summary page states about itself (its byline and its search description). */
export function readFacts(html: string): Omit<SummaryFacts, 'bytes' | 'from' | 'published'> {
  const by = /(\d{4}-\d{2}-\d{2}) · configuration ([\w.-]+) · engine ([0-9a-f]{8,})/.exec(html);
  const count = /(\d[\d,]*) benchmarks? and (\d[\d,]*) runs/.exec(html);
  const n = (s: string | undefined): number | null => (s ? Number(s.replace(/,/g, '')) : null);
  return { date: by?.[1] ?? null, config: by?.[2] ?? null, engine: by?.[3] ?? null, benchmarks: n(count?.[1]), runs: n(count?.[2]) };
}

function newest(dir: string): string | null {
  let best: string | null = null, at = 0;
  const walk = (d: string): void => {
    for (const f of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name === 'summary.html') { const t = statSync(p).mtimeMs; if (t > at) { at = t; best = p; } }
    }
  };
  if (existsSync(dir)) walk(dir);
  return best;
}

function readme(f: SummaryFacts): string {
  return `# The published balance summary

\`summary.html\` is the latest balance summary that was published: the owner's short page of the balancing
framework's results (\`concept/docs/balance/REPORTS.md\`, "The summary"), one self-contained HTML document. The
website serves it at \`lab/report/\` (https://flndr.github.io/td/lab/report/), copied by
\`scripts/site-assemble.ts\`. The results behind it take hours of machine time and live in \`balance/out/\`, which
is not in git, so the site cannot make the page itself: this copy is what it shows until it is refreshed.

| | |
| --- | --- |
| Made by | \`bun scripts/balance.ts report --summary\` |
| Date of the report | ${f.date ?? 'not stated'} |
| Configuration | ${f.config ?? 'not stated'} |
| Engine hash | ${f.engine ?? 'not stated'} |
| Benchmarks, runs | ${f.benchmarks ?? '?'} benchmarks, ${f.runs?.toLocaleString('en-GB') ?? '?'} runs |
| Copied from | \`${f.from}\` on ${f.published} |
| Size | ${(f.bytes / 1024).toFixed(0)} KB |

\`summary.json\` holds the same facts for the landing page.

## To refresh it

\`\`\`
bun scripts/balance.ts report --summary     # after the benchmarks you want in it have run (hours for the full set)
bun scripts/balance-publish.ts              # copies the newest balance/out/**/summary.html here, says what it replaced
\`\`\`

Then commit \`balance/published/\`. The next site build (\`bun scripts/site-assemble.ts --build\`) publishes it.
`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const named = args.find((a) => !a.startsWith('--'));
  const src = named ? join(process.cwd(), named) : newest(OUT);
  if (!src || !existsSync(src)) {
    console.error(named ? `no such file: ${named}` : 'no summary.html under balance/out/: run `bun scripts/balance.ts report --summary` first');
    process.exit(1);
  }
  const html = readFileSync(src, 'utf8');
  if (!/^<!DOCTYPE html>/i.test(html.trimStart()) || !/<\/html>\s*$/i.test(html)) { console.error(`${src} is not one whole HTML document`); process.exit(1); }
  if (/<(?:script|link|img)[^>]+(?:src|href)="https?:/i.test(html)) { console.error(`${src} loads something from another host: the site cannot publish it`); process.exit(1); }
  const facts: SummaryFacts = {
    ...readFacts(html), bytes: Buffer.byteLength(html), from: relative(ROOT, src), published: new Date().toISOString().slice(0, 10),
  };
  const oldFile = join(DEST, 'summary.json');
  const old: SummaryFacts | null = existsSync(oldFile) ? JSON.parse(readFileSync(oldFile, 'utf8')) : null;
  const same = existsSync(join(DEST, 'summary.html')) && readFileSync(join(DEST, 'summary.html'), 'utf8') === html;
  const line = (f: SummaryFacts | null): string => f ? `${f.date} · ${f.config} · engine ${f.engine} · ${f.benchmarks} benchmarks, ${f.runs} runs · ${(f.bytes / 1024).toFixed(0)} KB` : 'nothing';
  console.log(`from     ${facts.from}`);
  console.log(`replaces ${same ? 'the same page (unchanged)' : line(old)}`);
  console.log(`with     ${line(facts)}`);
  if (check) process.exit(0);
  mkdirSync(DEST, { recursive: true });
  copyFileSync(src, join(DEST, 'summary.html'));
  writeFileSync(oldFile, JSON.stringify(facts, null, 1) + '\n');
  writeFileSync(join(DEST, 'README.md'), readme(facts));
  console.log(`written: balance/published/summary.html, summary.json, README.md. Commit balance/published/.`);
}
