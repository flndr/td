// Combination catalogue build: catalogue.html with script and style inlined into dist-catalogue/catalogue.html (as
// the mastery preview's build does, vite.mastery.config.ts), with relative paths, so it works from any sub-path
// and as files uploaded to a page host. Next to it only what the page uses: the fonts, the three icons it links
// to, and the machine's layered pictures (public/art/machine/<frame>/chassis.webp and one layer per mastery).
// The game's own art (boards, towers, units) is not shipped. The other builds are not touched.
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { copyFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MACHINE_ART } from './src/mastery/art';
import { headTags } from './scripts/site-meta';

/** VITE_SITE=1: built for the website, where this folder is copied as it is to <site>/combinations/. The page then shows the
 *  site's menu (main.tsx), gets the site's title, description and link-preview tags, and an index.html beside
 *  catalogue.html so that <site>/combinations/ opens it. It ships its own fonts/, icons/ and art/machine/ as the stand-alone build does:
 *  it works wherever the folder is put, and loads nothing from the site's other folders. */
const SITE = !!process.env.VITE_SITE;
const TITLE = 'Combinations · Age of Defense';
const DESCRIPTION = "Every pair of the machine's eight masteries and what the two fuse into: names, lines and the three combination nodes of each pair. A first draft, being reworked.";
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const sitePage = {
  name: 'combinations-site-page',
  transformIndexHtml(html: string): string {
    if (!SITE) return html;
    return html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(TITLE)}</title>\n    <meta name="description" content="${esc(DESCRIPTION)}" />`)
      .replace('</head>', headTags({ root: '../', path: 'combinations/', title: TITLE, description: DESCRIPTION, icons: 'icons/', appTags: false }) + '\n  </head>');
  },
  closeBundle(): void {
    if (SITE && existsSync(join(outDir, 'catalogue.html'))) copyFileSync(join(outDir, 'catalogue.html'), join(outDir, 'index.html'));
  },
};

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
  plugins: [preact(), viteSingleFile(), onlyMachineArt, sitePage],
  build: {
    target: ['es2020', 'safari14'],
    outDir: 'dist-catalogue',
    emptyOutDir: true,
    rollupOptions: { input: 'catalogue.html' },
  },
  server: { host: true },
});
