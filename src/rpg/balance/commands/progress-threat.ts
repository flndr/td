// `balance progress-threat`: threat calibration against a portfolio of defences, the game's threat costs beside the
// brief's table and the measured figure (owner: PROGRESS; concept/docs/balance/PROGRESS.md).
import { join } from 'node:path';
import type { BalanceCommand } from '../run/types';
import { ArgError } from '../io/args';
import { DIRS, userPath } from '../io/paths';
import { PORTFOLIO, progressThreat, THREAT_FULL, THREAT_QUICK, threatKinds, type KindGroup } from '../progress/threat';
import { batchRunner, COMMON_FLAGS, COMMON_USAGE, commonOf, emit, parseArgs } from './_progress';

const SPEC = { ...COMMON_FLAGS, enemies: 'list', defences: 'list', wave: 'integer', level: 'integer', window: 'number', tolerance: 'number', 'no-offspring': 'boolean' } as const;
const GROUPS: Record<string, KindGroup> = { archetypes: 'archetype', modifiers: 'modifier', tiers: 'tier', formations: 'formation' };

export const command: BalanceCommand = {
  name: 'progress-threat',
  summary: "Threat calibration: what each enemy, modifier, tier and formation costs a portfolio of defences, in Grunts.",
  usage: `bun scripts/balance.ts progress-threat [options]

For each enemy kind (and each formation with named parts), on each defence of a portfolio of eight (12.2: general,
high frequency, area, heavy single target, anti-armour, anti-shield, crowd control, mixed elements), finds the
largest number of bodies the defence stops with nothing reaching the gate (spawned evenly over a fixed window), and
divides the Grunt's number by it: what one costs that defence in Grunts. Prints the game's own threat cost
(target), the brief's table (hypothesis) and the measured figure side by side with its spread over the portfolio;
formations against the sum of their parts (12.3); offspring inside their parent's threat (12.4). Nothing is
changed in the game.

  --enemies=a,b     kinds: archetypes, modifiers, tiers, formations, or ids (carrier, grunt+hardened,
                    grunt.champion, formation.convoy) (default all; quick: archetypes, modifiers, tiers, convoy, phalanx)
  --defences=a,b    ${PORTFOLIO.map((d) => d.id).join(', ')} (default all; quick: general, single)
  --wave=N --level=N --window=S --tolerance=x   the measuring setting (default wave ${THREAT_FULL.wave}, level ${THREAT_FULL.level},
                    ${THREAT_FULL.window} s, tolerance ${THREAT_FULL.tolerance} (quick ${THREAT_QUICK.tolerance}))
  --no-offspring    leave out the spawners' first campaign waves
${COMMON_USAGE.split('\n').filter((l) => !l.includes('--policies')).join('\n')}

Examples:
  bun scripts/balance.ts progress-threat --quick
  bun scripts/balance.ts progress-threat --enemies=guardian,medic,formation.convoy --defences=general,shield --seeds=3
  nice -n 15 bun scripts/balance.ts progress-threat --jobs=2          # the full setting: everything, seeds 1 to 3
`,
  async run(args) {
    const { flags } = parseArgs(args, SPEC);
    const t0 = performance.now();
    const c = commonOf(flags, 'progress-threat', args, [1], [1, 2, 3]);
    const all = threatKinds();
    const pick = flags.enemies ?? (c.quick ? ['archetypes', 'modifiers', 'tiers', 'formation.convoy', 'formation.phalanx'] : ['archetypes', 'modifiers', 'tiers', 'formations']);
    const kinds = all.filter((k) => pick.some((p) => GROUPS[p] === k.group || p === k.id));
    for (const p of pick) if (!GROUPS[p] && !all.some((k) => k.id === p)) throw new ArgError(`--enemies: no kind '${p}' (${Object.keys(GROUPS).join(', ')}, or ${all.map((k) => k.id).join(', ')})`);
    const dpick = flags.defences ?? (c.quick ? ['general', 'single'] : PORTFOLIO.map((d) => d.id));
    const defences = PORTFOLIO.filter((d) => dpick.includes(d.id));
    for (const d of dpick) if (!PORTFOLIO.some((x) => x.id === d)) throw new ArgError(`--defences: no defence '${d}' (${PORTFOLIO.map((x) => x.id).join(', ')})`);
    const base = c.quick ? THREAT_QUICK : THREAT_FULL;
    const setting = { ...base, ...(flags.wave ? { wave: flags.wave } : {}), ...(flags.level ? { level: flags.level } : {}), ...(flags.window ? { window: flags.window } : {}), ...(flags.tolerance ? { tolerance: flags.tolerance } : {}) };
    if (setting.level < 14) throw new ArgError('--level: at least 14 (the portfolio carries elements)');
    const r = await progressThreat({ ...c, kinds, defences, setting, offspring: !flags['no-offspring'] }, batchRunner(c));
    r.meta = { ms: performance.now() - t0, jobs: c.jobs };
    const file = c.out ? userPath(c.out) : join(DIRS.out, 'bench', r.kind, `${r.id}.json`);
    return emit(r, c, [{ file: file.replace(/\.json$/, '.scenarios.json'), value: Object.values(r.scenarios ?? {}) }]);
  },
};
