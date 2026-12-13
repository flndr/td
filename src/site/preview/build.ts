// Builds the preview pages: every entry of index.ts, from src/site/preview/<id>/ into <out>/preview/<id>/
// (index.html with its style and lane engine inline, and the folder's img/). Called by scripts/site-assemble.ts;
// by hand: `bun src/site/preview/build.ts [<out dir>]` (default site-out). Build time only (Bun).
// The page loads the fonts and the game's sprites from the game's folder (rpg/), as the landing page does; a file
// the game does not ship is reported. A preview that fails is reported and left out: it never stops the others.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREVIEWS } from './index';
import { gameFiles, page, type Page } from './layout';

export interface Built { id: string; dir: string; bytes: number; missing: string[] }

/** Builds every preview into `out`/preview/; `gameRoot` is where the game's files are (public/, or the built rpg/). */
export async function buildPreviews(out: string, gameRoot = 'public'): Promise<Built[]> {
  const built: Built[] = [];
  for (const p of PREVIEWS) {
    const src = join(import.meta.dir, p.id), dest = join(out, 'preview', p.id);
    try {
      const mod = (await import(join(src, 'preview.ts'))) as { default: (dir: string) => Page };
      gameFiles.clear();
      const html = page(mod.default(src));
      rmSync(dest, { recursive: true, force: true });
      mkdirSync(dest, { recursive: true });
      writeFileSync(join(dest, 'index.html'), html);
      if (existsSync(join(src, 'img'))) cpSync(join(src, 'img'), join(dest, 'img'), { recursive: true });
      const missing = [...gameFiles].filter((f) => !existsSync(join(gameRoot, f)));
      built.push({ id: p.id, dir: dest, bytes: Bun.file(join(dest, 'index.html')).size, missing });
    } catch (e) {
      console.warn(`preview ${p.id} not built: ${(e as Error).stack ?? e}`);
    }
  }
  return built;
}

if (import.meta.main) {
  const out = process.argv[2] ?? 'site-out';
  for (const b of await buildPreviews(out)) console.log(`${b.dir}/index.html ${(b.bytes / 1024).toFixed(0)} KB${b.missing.length ? `; the game does not ship: ${b.missing.join(', ')}` : ''}`);
}
