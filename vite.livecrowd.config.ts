// The late fight in 3D on the phone, with its numbers (src/rpg/live/crowd/): live-crowd.html built into
// dist-livecrowd/index.html as ONE file with three.js, the models and the board's picture inside it.
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-livecrowd';
const ship = {
  name: 'livecrowd-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'live-crowd.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    if (existsSync(page)) console.log(`livecrowd: index.html ${Math.round(statSync(page).size / 1024)} kB`);
  },
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [viteSingleFile(), ship],
  build: { target: ['es2020', 'safari14'], outDir: 'dist-livecrowd', emptyOutDir: true, assetsInlineLimit: 100000000, rollupOptions: { input: 'live-crowd.html' } },
});
