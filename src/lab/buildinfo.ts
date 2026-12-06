// Build identity of the Machine Lab (Node/Bun only: the Vite config and scripts/lab-replay.ts use it; the page gets
// the result through the __LAB_BUILD__ define). commit: git, or LAB_COMMIT / GITHUB_SHA. sim: a hash of the
// simulation sources, so two builds with the same rules and numbers have the same sim hash.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function labCommit(root = '.'): string {
  const env = process.env.LAB_COMMIT || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 9);
  try { return execSync('git rev-parse --short=9 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'unknown'; } catch { return 'no-git'; }
}

function files(dir: string): string[] {
  const out: string[] = [];
  let names: string[] = [];
  try { names = readdirSync(dir).sort(); } catch { return out; }
  for (const n of names) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...files(p)); else if (/\.(ts|json)$/.test(n)) out.push(p);
  }
  return out;
}

export function labSimHash(root = '.'): string {
  const h = createHash('sha1');
  const rel = ['src/game.ts', 'src/config.ts', 'src/path.ts', 'src/types.ts'];
  const all = [...rel.map((p) => join(root, p)), ...files(join(root, 'src/data')), ...files(join(root, 'src/abilities'))];
  for (const p of all) {
    const name = p.startsWith(root + '/') ? p.slice(root.length + 1) : p; // same hash from any working directory
    try { h.update(name); h.update(readFileSync(p)); } catch { /* missing file */ }
  }
  return h.digest('hex').slice(0, 8);
}
