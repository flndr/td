// The first-person preview of the fight as one 3D scene (src/rpg/live/field/): live-field.html built into
// dist-livefield/index.html as ONE file with three.js, the models and the board's picture inside it.
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-livefield';
const ship = {
  name: 'livefield-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'live-field.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    if (existsSync(page)) console.log(`livefield: index.html ${Math.round(statSync(page).size / 1024)} kB`);
  },
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [viteSingleFile(), ship],
  build: { target: ['es2020', 'safari14'], outDir: 'dist-livefield', emptyOutDir: true, assetsInlineLimit: 100000000, rollupOptions: { input: 'live-field.html' } },
});
