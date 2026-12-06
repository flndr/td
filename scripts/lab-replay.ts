// Replays a Tower Lab setup headless and prints its readouts (owner: the Tower Lab; see src/lab/replay.ts).
//
//   bun scripts/lab-replay.ts 'AODLAB1.xxxx'          a code, a link with the code, or the whole copied text
//   pbpaste | bun scripts/lab-replay.ts              the same on standard input
//   options: --kinds (kills/leaks per enemy kind)  --time (damage over time)  --towers (each tower's damage and
//            stats as built)  --all (all three)  --json (everything as JSON)
import { resolve } from 'node:path';
import { labCommit, labSimHash } from '../src/lab/buildinfo';
import { replay, report } from '../src/lab/replay';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
let text = args.filter((a) => !a.startsWith('--')).join(' ');
if (!text.trim()) text = await new Response(Bun.stdin.stream()).text();
if (!text.trim()) {
  console.error('Usage: bun scripts/lab-replay.ts <copied text | code | link> [--kinds] [--time] [--towers] [--all] [--json]\n(or pipe the text on standard input)');
  process.exit(2);
}
const root = resolve(import.meta.dir, '..');
const now = { commit: labCommit(root), sim: labSimHash(root) };
const r = replay(text);
if (typeof r === 'string') { console.error('Cannot load: ' + r); process.exit(1); }
if (flags.has('--json')) {
  console.log(JSON.stringify({ now, made: r.setup.build, setup: r.setup, notes: r.notes, lanes: r.lanes }, null, 1));
} else {
  const all = flags.has('--all');
  console.log(report(r, now, { kinds: all || flags.has('--kinds'), timeline: all || flags.has('--time'), towers: all || flags.has('--towers') }));
}
