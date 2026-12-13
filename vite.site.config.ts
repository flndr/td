// Website build: multi-page, HTML entries under site/ (the landing page and the 404 page), output in dist-site/.
// The game (rpggame.html) and its design book (rpgbook.html) build separately; scripts/site-assemble.ts puts
// everything together into site-out/ (site at the root, the game under rpg/, the book under book/).
//
// The site ships no art of its own beyond its icons (site/public/icons/, made from the game's logo): the landing
// page loads the towers' portraits from rpg/art/ and the Chakra Petch fonts from rpg/fonts/, with relative paths.
// In dev (`bun run dev:site`) the server maps /rpg/art/ and /rpg/fonts/ to public/.
//
// virtual:site-rpg gives the landing page the game's data it shows (weapons, forms, rules' numbers, portraits),
// read from src/rpg/ at build time. __SITE_BUILD__ is the build the site reflects: commit (SITE_COMMIT,
// LAB_COMMIT, GITHUB_SHA or git) and date.
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, relative, resolve } from 'node:path';
import { baseScript, headTags, readTitle } from './scripts/site-meta';
import { WEAPONS as RPG_WEAPONS, PAIRS as RPG_PAIRS, RULES as RPG_RULES } from './src/rpg/data';
import { LANES as RPG_LANES, PATHS as RPG_PATHS, SHAPE as RPG_SHAPE, WEAPON_IDS as RPG_WEAPON_IDS } from './src/rpg/contract';
import { BOSS as RPG_BOSS, GATE as RPG_GATE, KINDS as RPG_KINDS } from './src/rpg/sim/rules';
import { RPG_ART as RPG_PICS, towerPortrait as rpgPortrait } from './src/rpg/art';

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

// Every page of the site. SITE_PAGES=home builds only those (to check a page while another is
// being written); the deployment always builds all of them.
const ALL_PAGES: Record<string, string> = {
  home: resolve(__dirname, 'site/index.html'),
  notfound: resolve(__dirname, 'site/404.html'),
};
const only = (process.env.SITE_PAGES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const PAGES = only.length ? Object.fromEntries(Object.entries(ALL_PAGES).filter(([k]) => only.includes(k))) : ALL_PAGES;

const BUILD = { ...commitInfo(), built: new Date().toISOString().slice(0, 10) };

/**
 * Head tags of every site page (scripts/site-meta.ts): icons from icons/ (site/public/icons/), the web manifest at the site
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
        const tags = headTags({ root, path, ...readTitle(html), icons: root + 'icons/', appTags: true });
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

/**
 * The Tower RPG's data as the landing page shows it, read from src/rpg/ at build time: the six weapons with their
 * line and the three specializations, the rules' numbers, the counts. Types: src/site/shared/env.d.ts. The page
 * writes no name or number of the game by hand, and the game's full data does not ship to the site.
 */
function siteRpg(): Plugin {
  const id = 'virtual:site-rpg';
  const rid = '\0' + id;
  return {
    name: 'site-rpg',
    resolveId: (s) => (s === id ? rid : null),
    load(s) {
      if (s !== rid) return null;
      const weapons = RPG_WEAPON_IDS.map((w) => {
        const W = RPG_WEAPONS[w];
        const lane = (id: string) => W.primary.find((n) => n.role === 'lane' && n.lane === id);
        return {
          id: w, name: W.name, line: W.line, noun: W.noun,
          // as a second weapon: the one word and the one sentence
          adds: W.secondary.adds, addsLine: W.secondary.signature,
          // what Spread means on this weapon: the lane's first step, as the data words it (null until converted)
          spread: lane('spread')?.ranks[0]?.text ?? null,
          specs: RPG_PATHS[w].map((p) => {
            const k = W.primary.find((n) => n.id === `p:${w}/${p.keystone}`);
            return {
              id: p.id, path: p.name, name: p.keystoneName,
              best: k?.best ?? null, line: k?.ranks[0]?.text ?? null, price: k?.tradeoff ?? null,
              upgrades: W.primary.filter((n) => n.role === 'upgrade' && n.path === p.id).map((n) => n.name),
            };
          }),
          nodes: W.primary.length,
        };
      });
      // the towers' layered portraits the page shows (base, head, hardware where it is baked), with the box of
      // the drawn part: every weapon plain and specialized, and the Gunner's with a second weapon's hardware
      const portraits: Record<string, unknown> = {};
      const pic = (w: string, spec: string | null, sec: string | null): void => {
        const a = rpgPortrait(w as never, spec, sec as never);
        if (a && a.box && (!sec || a.layers.length > 2)) portraits[`${w}/${spec ?? 'plain'}${sec ? '+' + sec : ''}`] = a;
      };
      for (const w of RPG_WEAPON_IDS) { pic(w, null, null); for (const p of RPG_PATHS[w]) pic(w, p.id, null); }
      for (const p of RPG_PATHS.gunner) for (const sec of RPG_WEAPON_IDS) if (sec !== 'gunner') pic('gunner', p.id, sec);
      const pairs = Object.values(RPG_PAIRS).filter(Boolean);
      const data = {
        weapons,
        portraits, ring: RPG_PICS.portrait.base?.box ?? null,
        pairings: pairs.length,
        nodes: weapons.reduce((n, w) => n + w.nodes, 0) + RPG_WEAPON_IDS.reduce((n, w) => n + RPG_WEAPONS[w].secondary.nodes.length, 0) + pairs.reduce((n, p) => n + (p?.nodes.length ?? 0), 0),
        rules: {
          levelCap: RPG_RULES.levelCap, pointsPerLevel: RPG_RULES.pointsPerLevel, keystoneLevel: RPG_RULES.keystoneLevel,
          hybridKeystoneLevel: RPG_RULES.hybridKeystoneLevel, gatewayLevel: RPG_RULES.gateway.level, gatewayCost: RPG_RULES.gateway.cost,
        },
        boss: { every: RPG_BOSS.every, gate: RPG_KINDS.boss.gate },
        lanes: [...RPG_LANES], shape: RPG_SHAPE,
        // every pairing's name, '<primary>+<secondary>' -> name
        pairNames: Object.fromEntries(pairs.map((p) => [p!.id, p!.name])),
        gate: RPG_GATE,
      };
      return `export const RPG = ${JSON.stringify(data)};\n`;
    },
  };
}

/** Dev only: serve the game's art and fonts under /rpg/art/ and /rpg/fonts/ as the assembled site does, and the
 *  previews' pictures under /preview/<id>/img/ (the landing page's workshop shows one of each). */
function devArt(): Plugin {
  const root = resolve(__dirname, 'public');
  const previews = resolve(__dirname, 'src/site/preview');
  return {
    name: 'site-dev-art',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /\/rpg\/((?:art|fonts)\/[^?#]+)/.exec(req.url ?? '');
        const v = /\/preview\/([\w-]+\/img\/[^?#]+)/.exec(req.url ?? '');
        if (!m && !v) return next();
        const base = m ? root : previews;
        const p = normalize(join(base, decodeURIComponent(m ? m[1] : v![1])));
        if (!p.startsWith(base) || !existsSync(p) || !statSync(p).isFile()) return next();
        res.setHeader('Content-Type', p.endsWith('.webp') ? 'image/webp' : p.endsWith('.woff2') ? 'font/woff2' : 'application/octet-stream');
        createReadStream(p).pipe(res);
      });
    },
  };
}

export default defineConfig({
  root: 'site',
  base: './',
  // manifest.webmanifest, og.jpg (scripts/site-icons.cjs) and icons/ (from src/rpg/art/logo.webp) go to the site root
  publicDir: resolve(__dirname, 'site/public'),
  plugins: [preact(), siteRpg(), siteHead(), devArt()],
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
