import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The whole game builds into one self-contained dist/index.html.
export default defineConfig({
  base: './',
  plugins: [preact(), viteSingleFile()],
  build: { target: ['es2020', 'safari14'] },
  server: { host: true },
});
