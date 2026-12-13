// The live 3D test scene (src/rpg/live/scene/): live-scene.html built into dist-livescene/index.html as ONE file
// with three.js and the tower models inside it, for an artifact. Nothing from another host, no pictures.
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

let outDir = 'dist-livescene';
const ship = {
  name: 'livescene-ship',
  configResolved(c: { root: string; build: { outDir: string } }): void { outDir = resolve(c.root, c.build.outDir); },
  closeBundle(): void {
    const from = join(outDir, 'live-scene.html'), page = join(outDir, 'index.html');
    if (existsSync(from)) renameSync(from, page);
    if (existsSync(page)) console.log(`livescene: index.html ${Math.round(statSync(page).size / 1024)} kB`);
  },
};

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [viteSingleFile(), ship],
  build: { target: ['es2020', 'safari14'], outDir: 'dist-livescene', emptyOutDir: true, rollupOptions: { input: 'live-scene.html' } },
});
