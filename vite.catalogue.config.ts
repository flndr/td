// Combination catalogue build: catalogue.html with script and style inlined into dist-catalogue/catalogue.html (as
// the mastery preview's build does, vite.mastery.config.ts), with relative paths, so it works from any sub-path
// and as files uploaded to a page host. Next to it only what the page uses: the fonts, the three icons it links
// to, and the machine's layered pictures (public/art/machine/<frame>/chassis.webp and one layer per mastery).
// The game's own art (boards, towers, units) is not shipped. The other builds are not touched.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MACHINE_ART } from './src/mastery/art';

let outDir = 'dist-catalogue';
const onlyMachineArt = {
  name: 'catalogue-only-machine-art',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const icons = join(outDir, 'icons');
    const used = ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']; // the three catalogue.html links to
    if (existsSync(icons)) for (const f of readdirSync(icons)) if (!used.includes(f)) rmSync(join(icons, f), { force: true });
    // of public/art/ only the layers the portrait asks for: <base>/<frame>/chassis.webp and <base>/<frame>/<mastery>.webp
    const art = join(outDir, 'art');
    if (!existsSync(art)) return;
    const base = MACHINE_ART.base.replace(/^\.\//, '').replace(/\/$/, '');
    const keep = new Set<string>();
    if (MACHINE_ART.available) {
      for (const frame of MACHINE_ART.frames) for (const layer of ['chassis', ...MACHINE_ART.order]) keep.add(join(outDir, base, frame, `${layer}.webp`));
    }
    const prune = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) { prune(p); if (readdirSync(p).length === 0) rmSync(p, { recursive: true, force: true }); } else if (!keep.has(p)) rmSync(p, { force: true });
      }
    };
    prune(art);
    if (readdirSync(art).length === 0) rmSync(art, { recursive: true, force: true });
  },
};

export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile(), onlyMachineArt],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-catalogue',
    emptyOutDir: true,
    rollupOptions: { input: 'catalogue.html' },
  },
  server: { host: true },
});
