// `balance replay`: plays a recorded session (the game's ?qa recorder, or recordFight) back with step() and checks
// that it ends in the same state.
import { ArgError, parseArgs } from '../io/args';
import { readJson, writeJson } from '../io/json';
import { userPath } from '../io/paths';
import { replaySession, type SessionLog } from '../run/record';
import type { BalanceCommand } from '../run/types';

export const command: BalanceCommand = {
  name: 'replay',
  summary: 'Replay a recorded session (a JSON log) with step() and check that it ends in the recorded state.',
  usage: `bun scripts/balance.ts replay <session.json> [--json] [--out=file.json]

Plays a session log back on a fresh fight, one tick at a time: every command at the tick it was given, then on to
the tick the log ends. Prints whether the end state's hash equals the recorded one; exit code 1 if it does not.
A log comes from the game's test build (open the game with ?qa, then in the browser console:
\`rec = await __game.record()\` ... play ... \`copy(rec.json())\`), or from recordFight in code.

  --json            print the outcome as JSON (same, hashes, ticks, commands, gold, wave, gate)
  --out=file.json   write that JSON there too

Example:
  bun scripts/balance.ts replay balance/out/session.json
`,
  run(args) {
    const { flags, positional } = parseArgs(args, { json: 'boolean', out: 'string' } as const);
    if (positional.length !== 1) throw new ArgError('name one session log (a .json file)');
    const log = readJson<SessionLog>(userPath(positional[0]));
    const r = replaySession(log);
    const f = r.fight;
    const res = { same: r.same, recorded: log.endHash, replayed: r.hash, ticks: f.tick, commands: log.commands.length, wave: f.wave, gold: f.gold, gate: f.gate, over: f.over };
    if (flags.out) writeJson(userPath(flags.out), res);
    if (flags.json) console.log(JSON.stringify(res, null, 2));
    else console.log(`${r.same ? 'same' : 'DIFFERENT'}: ${log.commands.length} commands over ${f.tick} ticks; end state ${r.hash} (recorded ${log.endHash}); wave ${f.wave}, gate ${f.gate}, gold ${Math.floor(f.gold)}`);
    return r.same ? 0 : 1;
  },
};
