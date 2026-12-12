// The balancing framework's command line (concept/docs/balance/SCENARIOS.md and the other guides there).
//
//   bun scripts/balance.ts                    every command with its one-line summary
//   bun scripts/balance.ts <name> --help      a command's usage
//   bun scripts/balance.ts <name> [args]      runs it (exit code 0, or 1 with a clear message)
//
// Commands are found by listing src/rpg/balance/commands/*.ts: each file exports `command: BalanceCommand`
// (src/rpg/balance/run/types.ts). Nobody edits a shared list. Never interactive.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { BalanceCommand } from '../src/rpg/balance/run/types';

const DIR = join(import.meta.dir, '../src/rpg/balance/commands');

/** Every command file's name (without .ts), sorted. */
export function commandNames(): string[] {
  return readdirSync(DIR).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.startsWith('_')).map((f) => f.slice(0, -3)).sort();
}

export async function loadCommand(name: string): Promise<BalanceCommand> {
  const mod = (await import(join(DIR, `${name}.ts`))) as { command?: BalanceCommand };
  if (!mod.command || typeof mod.command.run !== 'function') throw new Error(`src/rpg/balance/commands/${name}.ts does not export \`command: BalanceCommand\``);
  return mod.command;
}

export async function main(argv: string[]): Promise<number> {
  const [name, ...args] = argv;
  if (!name || name === '--help' || name === 'help') {
    const lines: string[] = ['bun scripts/balance.ts <command> [options]   (`<command> --help` for its usage)', ''];
    const names = commandNames();
    const width = Math.max(0, ...names.map((n) => n.length));
    for (const n of names) {
      try { lines.push(`  ${n.padEnd(width)}  ${(await loadCommand(n)).summary}`); } catch (e) { lines.push(`  ${n.padEnd(width)}  (does not load: ${(e as Error).message.split('\n')[0]})`); }
    }
    console.log(lines.join('\n'));
    return 0;
  }
  if (!commandNames().includes(name)) {
    console.error(`balance: no command '${name}' (commands: ${commandNames().join(', ')})`);
    return 1;
  }
  let cmd: BalanceCommand;
  try { cmd = await loadCommand(name); } catch (e) { console.error(`balance ${name}: ${(e as Error).message}`); return 1; }
  if (args.includes('--help') || args.includes('-h')) { console.log(cmd.usage.trimEnd()); return 0; }
  try {
    return await cmd.run(args);
  } catch (e) {
    const err = e as Error;
    console.error(`balance ${name}: ${err.message}`);
    if (err.name === 'ArgError') console.error(`(bun scripts/balance.ts ${name} --help for the usage)`);
    if (process.env.BALANCE_DEBUG) console.error(err.stack);
    return 1;
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
