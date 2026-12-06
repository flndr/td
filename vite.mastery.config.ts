// Mastery preview build: mastery.html with script and style inlined into dist-mastery/mastery.html (as the game's
// and the Tower Lab's builds do), with relative paths, so it works from any sub-path and as files uploaded to a
// page host. Next to it only what the page uses: the fonts, the icons, and the machine's layered pictures
// (public/art/machine/) once they exist. The game's own art (boards, towers, units) is not shipped.
// The game build (vite.config.ts) is not touched.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-mastery';
const onlyMachineArt = {
  name: 'mastery-only-machine-art',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const art = join(outDir, 'art');
    if (!existsSync(art)) return;
    for (const entry of readdirSync(art)) if (entry !== 'machine') rmSync(join(art, entry), { recursive: true, force: true });
    if (readdirSync(art).length === 0) rmSync(art, { recursive: true, force: true });
  },
};

export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile(), onlyMachineArt],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-mastery',
    emptyOutDir: true,
    rollupOptions: { input: 'mastery.html' },
  },
  server: { host: true },
});
