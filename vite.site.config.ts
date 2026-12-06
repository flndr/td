// Website build (landing page, towers, enemies, leaderboard): multi-page, HTML entries under site/, output in
// dist-site/. The game (vite.config.ts) and the Tower Lab (vite.lab.config.ts) build separately and stay as
// they are; scripts/site-assemble.ts puts the three together into site-out/ (site at the root, game under
// play/, lab under lab/).
//
// The site ships NO art of its own: pages load the game's images from play/art/ with relative paths
// ("./play/art/..." on the landing page, "../play/art/..." one level down). In dev (`bun run dev:site`) the
// server maps /play/art/ and /play/fonts/ to public/.
//
// virtual:site-art gives the pages the few manifest numbers they need (each tower form's base and one turret
// frame, the board images), so the 200 KB manifest does not ship to the site.
// __SITE_BUILD__ is the build the site reflects: commit (SITE_COMMIT, LAB_COMMIT, GITHUB_SHA or git) and date.
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, relative, resolve } from 'node:path';
import { MANIFEST, AGE_IDS, FAMILIES } from './src/art/manifest';
import { baseScript, headTags, readTitle } from './scripts/site-meta';

function commitInfo(): { commit: string; date: string } {
  const env = process.env.SITE_COMMIT || process.env.LAB_COMMIT || process.env.GITHUB_SHA;
  let commit = env ? env.slice(0, 9) : '';
  let date = '';
  try {
    const out = execSync(`git log -1 --format=%h%n%cI ${env ?? 'HEAD'}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n');
    if (!commit) commit = out[0] ?? '';
    date = (out[1] ?? '').slice(0, 10);
  } catch { /* no git */ }
  return { commit: commit || 'unknown', date: date || new Date().toISOString().slice(0, 10) };
}

// Every page of the site. SITE_PAGES=home,leaderboard builds only those (to check a page while another is
// being written); the deployment always builds all of them.
const ALL_PAGES: Record<string, string> = {
  home: resolve(__dirname, 'site/index.html'),
  towers: resolve(__dirname, 'site/towers/index.html'),
  machine: resolve(__dirname, 'site/machine/index.html'),
  masteries: resolve(__dirname, 'site/masteries/index.html'),
  enemies: resolve(__dirname, 'site/enemies/index.html'),
  leaderboard: resolve(__dirname, 'site/leaderboard/index.html'),
  notfound: resolve(__dirname, 'site/404.html'),
};
const only = (process.env.SITE_PAGES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const PAGES = only.length ? Object.fromEntries(Object.entries(ALL_PAGES).filter(([k]) => only.includes(k))) : ALL_PAGES;

const BUILD = { ...commitInfo(), built: new Date().toISOString().slice(0, 10) };

/** The art numbers the site uses, as a tiny generated module. */
function siteArt(): Plugin {
  const id = 'virtual:site-art';
  const rid = '\0' + id;
  return {
    name: 'site-art',
    resolveId: (s) => (s === id ? rid : null),
    load(s) {
      if (s !== rid) return null;
      const towers: Record<string, Record<string, unknown>> = {};
      const boards: Record<string, { image: string; bytes: number }> = {};
      for (const age of AGE_IDS) {
        const a = MANIFEST[age];
        if (!a) continue;
        boards[age] = { image: a.board.image, bytes: a.board.bytes };
        const t: Record<string, unknown> = {};
        for (const f of FAMILIES) {
          const form = a.towers[f];
          if (!form) continue;
          // facing 3: a little east of south, the turret turned towards the viewer
          t[f] = { name: form.name, image: form.image, base: form.base, turret: form.turret?.frames[3] ?? form.idle?.frames[0] ?? null, top: form.top };
        }
        towers[age] = t;
      }
      return `export const TOWER_ART = ${JSON.stringify(towers)};\nexport const BOARDS = ${JSON.stringify(boards)};\n`;
    },
  };
}

/**
 * Head tags of every site page (scripts/site-meta.ts): icons from play/icons/, the web manifest at the site
 * root, Apple home-screen tags, canonical and link previews with absolute addresses from SITE_URL.
 * The 404 page also gets the <base> script first, since GitHub Pages serves it at any depth.
 * Runs after Vite's own HTML processing, so these addresses are left as written.
 */
function siteHead(): Plugin {
  const siteDir = resolve(__dirname, 'site');
  return {
    name: 'site-head',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const rel = relative(siteDir, ctx.filename).split('\\').join('/');
        const is404 = rel === '404.html';
        const depth = rel.split('/').length - 1;
        const root = is404 ? '' : depth ? '../'.repeat(depth) : './';
        const path = is404 ? null : rel.replace(/index\.html$/, '');
        const tags = headTags({ root, path, ...readTitle(html), icons: root + 'play/icons/', appTags: true });
        let out = html.replace('</head>', tags + '\n  </head>');
        if (is404) {
          const assets: { tag: 'script' | 'link'; rel?: string; src: string }[] = [];
          out = out.replace(/\s*<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_m, src: string) => { assets.push({ tag: 'script', src }); return ''; });
          out = out.replace(/\s*<link rel="(stylesheet|modulepreload)"[^>]*href="([^"]+)"[^>]*>/g, (_m, rel: string, src: string) => { assets.push({ tag: 'link', rel, src }); return ''; });
          out = out.replace(/(<meta charset="utf-8" \/>)/i, '$1\n    ' + baseScript(assets));
        }
        return out;
      },
    },
  };
}

/** Dev only: serve the game's art and fonts under /play/art/ and /play/fonts/ as the assembled site does. */
function devArt(): Plugin {
  const root = resolve(__dirname, 'public');
  return {
    name: 'site-dev-art',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /\/play\/((?:art|fonts)\/[^?#]+)/.exec(req.url ?? '');
        if (!m) return next();
        const p = normalize(join(root, decodeURIComponent(m[1])));
        if (!p.startsWith(root) || !existsSync(p) || !statSync(p).isFile()) return next();
        res.setHeader('Content-Type', p.endsWith('.webp') ? 'image/webp' : p.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream');
        createReadStream(p).pipe(res);
      });
    },
  };
}

export default defineConfig({
  root: 'site',
  base: './',
  // manifest.webmanifest and og.jpg (made by scripts/site-icons.ts) go to the site root
  publicDir: resolve(__dirname, 'site/public'),
  plugins: [preact(), siteArt(), siteHead(), devArt()],
  define: { __SITE_BUILD__: JSON.stringify(BUILD) },
  build: {
    target: ['es2020', 'safari14'],
    outDir: resolve(__dirname, 'dist-site'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: { input: PAGES },
  },
  server: { host: true, fs: { allow: [__dirname] } },
});
