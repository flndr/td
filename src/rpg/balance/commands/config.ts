// `balance config ...`: the balancing configuration from the command line (CONFIG; concept/docs/balance/CONFIG.md).
// Subcommands: show, snapshot, validate, diff, targets, reference. Reads files only here (commands may touch files).
import {
  ConfigError, LEFT_OUT, configSnapshot, diffSnapshots, productionSnapshot, referenceEntities, snapshot, tunables, withConfig,
} from '../config';
import { loadConfig } from '../io/configs';
import { writeJson } from '../io/json';
import { userPath } from '../io/paths';
import { BRIEF_BANDS, gunTable, limitComparison, sourceDifferences, threatComparison, TARGETS } from '../targets';
import type { BalanceCommand } from '../run/types';

const USAGE = `balance config <subcommand> ...

  show [path-prefix] [--section=<words>] [--json] [--limit=N]
      The tunable numbers (path, value, type, bounds, where they live). Without a prefix: how many there are by group.
      Examples: config show weapon.gunner.base   config show enemy.bulwark   config show sim.economy
  snapshot [--config=<id or file>] [--out=<file>]
      Every tunable's value with the snapshot hash, as JSON (production unless --config is given).
  validate <id or file>
      Checks a configuration (unknown paths, types, bounds, basedOn); prints its hash and changes. Exit 1 if refused.
  diff <a> [b]
      What two configurations change against each other (b defaults to production). a, b: 'production', an id in
      balance/configs, or a file.
  targets [--json]
      The design targets (never applied): the owner's gun table, the brief's tables, threat and limits beside the
      game's, and every place where two sources differ.
  reference [--wave=N] [--level=N] [--json]
      The reference entities: the standard Grunt of a wave and the unspecialised Gunner of a level.`;

const flag = (args: string[], name: string): string | undefined => {
  const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  return a === undefined ? undefined : a.includes('=') ? a.slice(a.indexOf('=') + 1) : 'true';
};
const plain = (args: string[]) => args.filter((a) => !a.startsWith('--'));

const num = (v: number | undefined) => (v === undefined ? '' : v === 1e-9 ? '>0' : String(v));

function show(args: string[]): number {
  const prefix = plain(args)[0] ?? '';
  const section = flag(args, 'section');
  const list = tunables(prefix).filter((t) => !section || t.section.includes(section));
  if (flag(args, 'json')) { console.log(JSON.stringify(list, null, 1)); return 0; }
  if (!prefix && !section) {
    const groups = new Map<string, number>();
    for (const t of list) { const g = t.path.split('.')[0]; groups.set(g, (groups.get(g) ?? 0) + 1); }
    const secs = new Map<string, number>();
    for (const t of list) secs.set(t.section, (secs.get(t.section) ?? 0) + 1);
    console.log(`${list.length} tunable numbers, production snapshot ${productionSnapshot().hash}`);
    console.log(`by group:   ${[...groups].map(([g, n]) => `${g} ${n}`).join(', ')}`);
    console.log(`by section: ${[...secs].map(([s, n]) => `${s} ${n}`).join(', ')}`);
    console.log(`left out on purpose: ${LEFT_OUT.map((l) => l.path).join(', ')}`);
    console.log('Give a prefix to list them: config show weapon.gunner.base');
    return 0;
  }
  if (!list.length) { console.error(`no tunable starts with '${prefix}'`); return 1; }
  const limit = Number(flag(args, 'limit') ?? 400);
  for (const t of list.slice(0, limit)) {
    const bounds = t.min !== undefined || t.max !== undefined ? ` [${num(t.min)}..${num(t.max)}]` : '';
    const changed = t.value !== t.production ? ` (production ${t.production})` : '';
    console.log(`${t.path} = ${t.value}${changed}  ${t.type}${bounds}  ${t.label}${t.note ? `  NOTE: ${t.note}` : ''}`);
  }
  if (list.length > limit) console.log(`... ${list.length - limit} more (--limit=N)`);
  return 0;
}

function snapshotCmd(args: string[]): number {
  const ref = flag(args, 'config');
  const snap = ref ? configSnapshot(loadConfig(ref)) : snapshot();
  const out = flag(args, 'out');
  if (out) {
    writeJson(userPath(out), snap);
    console.log(`snapshot ${snap.hash}: ${snap.count} values written to ${userPath(out)}`);
  } else console.log(JSON.stringify(snap, null, 1));
  return 0;
}

function validate(args: string[]): number {
  const ref = plain(args)[0];
  if (!ref) { console.error('usage: config validate <id or file>'); return 1; }
  const c = loadConfig(ref);
  const snap = configSnapshot(c);
  const d = diffSnapshots(productionSnapshot(), snap);
  // applying for real proves the data takes it and comes back exactly
  withConfig(c, () => undefined);
  if (snapshot().hash !== productionSnapshot().hash) { console.error('restore did not give production back'); return 1; }
  console.log(`ok: '${c.id}' version ${c.version}${c.example ? ' (an example)' : ''}, ${c.set.length} change(s), hash ${snap.hash} (production ${productionSnapshot().hash})`);
  for (const x of d.changed) console.log(`  ${x.path}: ${x.a} -> ${x.b}`);
  return 0;
}

function diff(args: string[]): number {
  const [ra, rb = 'production'] = plain(args);
  if (!ra) { console.error('usage: config diff <a> [b]'); return 1; }
  const a = loadConfig(ra), b = loadConfig(rb);
  const sa = configSnapshot(a), sb = configSnapshot(b);
  const d = diffSnapshots(sa, sb);
  console.log(`${a.id} (${sa.hash}) against ${b.id} (${sb.hash}): ${d.same ? 'the same numbers' : `${d.changed.length} number(s) differ`}`);
  for (const x of d.changed) console.log(`  ${x.path}: ${x.a} | ${x.b}`);
  return 0;
}

function targets(args: string[]): number {
  const data = { targets: TARGETS, gunTable: gunTable(), threat: threatComparison(), limits: limitComparison(), differences: sourceDifferences() };
  if (flag(args, 'json')) { console.log(JSON.stringify(data, null, 1)); return 0; }
  console.log('Targets and hypotheses (never applied to the game):');
  for (const t of TARGETS) console.log(`  [${t.kind}] ${t.title}: ${t.source}`);
  const g = data.gunTable;
  console.log("\nThe owner's table of guns against enemies (TARGET; Arc and Beam cover 'arc/beam' together):");
  console.log(`  ${'enemy'.padEnd(12)} ${['gunner', 'cannon', 'missile', 'arc/beam', 'railgun'].map((c) => c.padEnd(9)).join('')}`);
  for (const r of g.rows) console.log(`  ${r.enemy.padEnd(12)} ${Object.values(r.grades).map((x) => x.padEnd(9)).join('')}${r.arcBeamNote ? `arc/beam: ${r.arcBeamNote}` : ''}`);
  console.log(`\nBands (HYPOTHESIS): ${BRIEF_BANDS.map((b) => `${b.grade} ${b.name} ${b.min}-${b.max}%`).join(', ')}`);
  console.log('\nThreat: brief section 12.1 (HYPOTHESIS) | the game (waves data)');
  for (const r of data.threat) console.log(`  ${r.enemy.padEnd(12)} threat ${String(r.brief.threat).padEnd(5)}| ${String(r.game).padEnd(5)} health ${String(r.brief.hp).padEnd(4)}| ${String(r.gameHp).padEnd(4)} speed ${String(r.brief.speed).padEnd(4)}| ${r.gameSpeed}`);
  console.log('\nLimits: brief section 14 (HYPOTHESIS) | the game');
  for (const l of data.limits) console.log(`  ${l.topic}: ${l.brief.words} | ${l.game ? `${l.game.words} (${l.game.path})` : 'no such limit'}${l.within === false ? '  DIFFERS' : ''}`);
  console.log(`\n${data.differences.length} places where two sources differ:`);
  for (const d of data.differences) console.log(`  ${d.topic}: ${d.a.says} (${d.a.source}) | ${d.b.says} (${d.b.source})`);
  return 0;
}

function reference(args: string[]): number {
  const wave = Number(flag(args, 'wave') ?? 1), level = Number(flag(args, 'level') ?? 1);
  const list = referenceEntities(wave, level);
  if (flag(args, 'json')) { console.log(JSON.stringify(list, null, 1)); return 0; }
  for (const r of list) {
    console.log(`${r.label} (measured from the data: ${r.source})`);
    for (const [k, v] of Object.entries(r.values)) console.log(`  ${k} = ${Math.round(v * 1000) / 1000}  ${r.units[k] ?? ''}`);
  }
  return 0;
}

export const command: BalanceCommand = {
  name: 'config',
  summary: 'The tunable numbers: show, snapshot, validate, diff configurations; targets; reference entities.',
  usage: USAGE,
  run(args: string[]): number {
    const [sub, ...rest] = args;
    try {
      switch (sub) {
        case 'show': return show(rest);
        case 'snapshot': return snapshotCmd(rest);
        case 'validate': return validate(rest);
        case 'diff': return diff(rest);
        case 'targets': return targets(rest);
        case 'reference': return reference(rest);
        default:
          console.error(sub && sub !== '--help' ? `unknown subcommand '${sub}'\n\n${USAGE}` : USAGE);
          return sub === '--help' ? 0 : 1;
      }
    } catch (e) {
      if (e instanceof ConfigError) { console.error(e.message); return 1; }
      console.error((e as Error).message);
      return 1;
    }
  },
};
