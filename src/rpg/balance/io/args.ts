// Command-line arguments for the balance commands (owner: RUNNER; every command uses these). Flags are
// `--name=value` or `--name value`; a boolean flag is `--name` alone. An unknown flag or a bad value is an error with
// a clear message (the command prints it and exits with 1). Never interactive.

export type FlagKind = 'string' | 'number' | 'integer' | 'boolean' | 'list' | 'numbers';
export type FlagSpec = Readonly<Record<string, FlagKind>>;
type ValueOf<K extends FlagKind> = K extends 'string' ? string : K extends 'number' | 'integer' ? number : K extends 'boolean' ? boolean : K extends 'list' ? string[] : number[];
export type Flags<S extends FlagSpec> = { [K in keyof S]?: ValueOf<S[K]> };

/** A mistake in the arguments (printed as it is, with the command's usage hint). */
export class ArgError extends Error { constructor(msg: string) { super(msg); this.name = 'ArgError'; } }

/** Reads `args` by `spec`. Lists are comma-separated (`--seeds=1,2,3`); `numbers` also take a range (`1..20`). */
export function parseArgs<S extends FlagSpec>(args: readonly string[], spec: S): { flags: Flags<S>; positional: string[] } {
  const flags: Record<string, unknown> = {};
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const eq = a.indexOf('=');
    const name = eq < 0 ? a.slice(2) : a.slice(2, eq);
    const kind = spec[name];
    if (!kind) throw new ArgError(`unknown option --${name} (known: ${Object.keys(spec).map((k) => `--${k}`).join(', ') || 'none'})`);
    let raw: string;
    if (eq >= 0) raw = a.slice(eq + 1);
    else if (kind === 'boolean') { flags[name] = true; continue; }
    else if (i + 1 < args.length && !args[i + 1].startsWith('--')) raw = args[++i];
    else throw new ArgError(`--${name} needs a value`);
    flags[name] = convert(name, kind, raw);
  }
  return { flags: flags as Flags<S>, positional };
}

function convert(name: string, kind: FlagKind, raw: string): unknown {
  const num = (x: string, int: boolean) => {
    const v = Number(x);
    if (x.trim() === '' || !Number.isFinite(v) || (int && !Number.isInteger(v))) throw new ArgError(`--${name}: '${x}' is not ${int ? 'a whole number' : 'a number'}`);
    return v;
  };
  switch (kind) {
    case 'string': return raw;
    case 'number': return num(raw, false);
    case 'integer': return num(raw, true);
    case 'boolean':
      if (raw === 'true' || raw === '1' || raw === 'yes') return true;
      if (raw === 'false' || raw === '0' || raw === 'no') return false;
      throw new ArgError(`--${name}: '${raw}' is not true or false`);
    case 'list': return raw.split(',').map((x) => x.trim()).filter(Boolean);
    case 'numbers': return raw.split(',').filter(Boolean).flatMap((x) => {
      const m = /^(-?\d+)\.\.(-?\d+)$/.exec(x.trim());
      if (!m) return [num(x, true)];
      const a = Number(m[1]), b = Number(m[2]);
      if (b < a || b - a > 100000) throw new ArgError(`--${name}: bad range ${x}`);
      return Array.from({ length: b - a + 1 }, (_, k) => a + k);
    });
  }
}

/** Seeds from `--seed` / `--seeds`: `--seeds=5` alone means seeds 1 to 5; a list or range means those. */
export function seedsOf(seed: number | undefined, seeds: number[] | undefined, fallback: number): number[] {
  if (seeds && seeds.length === 1 && seed === undefined) return Array.from({ length: seeds[0] }, (_, i) => i + 1);
  if (seeds && seeds.length) return seeds;
  return [seed ?? fallback];
}
