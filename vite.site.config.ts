// Website build: multi-page, HTML entries under site/ (landing, machine, masteries, enemies, leaderboard, the
// towers pointer, 404), output in dist-site/. The games, the lab, the tree and the catalogue build separately;
// scripts/site-assemble.ts puts everything together into site-out/ (site at the root, the machine game under
// play/, the classic game under classic/, lab/, tree/, combinations/).
//
// The site ships NO art of its own: pages load the game's images from play/art/ with relative paths
// ("./play/art/..." on the landing page, "../play/art/..." one level down); the machine's layered pictures are
// play/art/machine/<frame>/<layer>.webp (src/site/shared/machine-pic.tsx). In dev (`bun run dev:site`) the
// server maps /play/art/ and /play/fonts/ to public/.
//
// virtual:site-art gives the pages the few manifest numbers they need (each tower form's base and one turret
// frame, the board images), so the 200 KB manifest does not ship to the site. virtual:site-machine gives them
// the machine game's data (rules, lanes, pairs, items, example builds) read from src/mastery/ at build time.
// __SITE_BUILD__ is the build the site reflects: commit (SITE_COMMIT, LAB_COMMIT, GITHUB_SHA or git) and date.
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize, relative, resolve } from 'node:path';
import { MANIFEST, AGE_IDS, FAMILIES } from './src/art/manifest';
import { baseScript, headTags, readTitle } from './scripts/site-meta';
import { TREE } from './src/mastery/model';
import { PRESET_BUILDS } from './src/mastery/data/rules';
import { PAIRS } from './src/mastery/data/synergies';
import { ITEMS, ITEM_RULES } from './src/mastery/data/items';
import { MACHINE_ART } from './src/mastery/art';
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
 * The machine game's data as the site shows it, read from src/mastery/ at build time (rules, tree, pairs, items,
 * example builds, the layered pictures), so the pages follow the data when it changes and the full tree does not
 * ship to the site. Types: src/site/shared/env.d.ts. Nothing here is written by hand.
 */
function siteMachine(): Plugin {
  const id = 'virtual:site-machine';
  const rid = '\0' + id;
  return {
    name: 'site-machine',
    resolveId: (s) => (s === id ? rid : null),
    load(s) {
      if (s !== rid) return null;
      const r = TREE.rules;
      const laneIx = (m: string): number => r.laneOrder.indexOf(m as never);
      const fav = new Set(PAIRS.filter((p) => p.favourite).map((p) => `${p.a}+${p.b}`));
      /** Position of a node in the miniature: [lane, sub-column (0 spine, 1 to 3 paths), grade column], or for a
       *  combination node [laneA, laneB, column, -1]. */
      const pos = (nid: string): number[] | null => {
        const n = TREE.nodes[nid];
        if (!n) return null;
        if (n.kind === 'core') return [laneIx(n.lane), 0, n.column];
        if (n.kind === 'tier') return [laneIx(n.lane), n.path + 1, n.column];
        return [laneIx(n.lane), laneIx(n.laneB), n.column, -1];
      };
      const data = {
        name: r.machine.name, line: r.machine.line,
        ages: r.worldAges.map((a, i) => ({ id: a.id, name: a.name, frame: a.frame, cap: r.levelCapByWorldAge[i] ?? r.pointCap, grades: r.gradeAge.map((g, k) => (g === i ? k : -1)).filter((k) => k >= 0) })),
        pointCap: r.pointCap, maxLanes: r.maxLanes ?? 2,
        lanes: TREE.lanes.map((l) => ({
          id: l.id, title: l.title, installs: l.installs, colour: l.colour, cost: l.cost,
          core: l.core.map((c) => ({ name: c.name, line: c.line })),
          paths: l.paths.map((p) => ({ name: p.name, identity: p.identity, tiers: p.tiers.length, columns: p.tiers.map((t) => t.column) })),
          nodes: l.core.length + l.paths.reduce((n, p) => n + p.tiers.length, 0),
        })),
        pairs: TREE.pairs.map((p) => ({ a: p.a, b: p.b, name: p.name, line: p.line, named: p.named, favourite: fav.has(p.key) || fav.has(`${p.b}+${p.a}`), nodes: p.nodes.map((n) => ({ name: n.name, line: n.line, column: n.column })) })),
        synergyCount: TREE.synergies.length,
        nodeCount: TREE.list.length,
        totalCost: TREE.totalCost,
        presets: PRESET_BUILDS.map((b) => ({ id: b.id, name: b.name, story: b.story, level: b.level, worldAge: b.worldAge, at: b.nodes.map(pos).filter(Boolean) })),
        items: ITEMS.map((it) => ({ id: it.id, name: it.name, rarity: it.rarity, line: it.line, kind: it.kind, mastery: it.mastery ?? null })),
        itemSlots: ITEM_RULES.slotsAtLevel,
        art: { available: MACHINE_ART.available, frames: MACHINE_ART.frames, order: MACHINE_ART.order, base: MACHINE_ART.base.replace(/^\.\//, '').replace(/\/$/, ''), size: MACHINE_ART.size },
      };
      return `export const MACHINE = ${JSON.stringify(data)};\n`;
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

/** Dev only: serve the game's art and fonts under /play/art/ and /play/fonts/ as the assembled site does. */
function devArt(): Plugin {
  const root = resolve(__dirname, 'public');
  return {
    name: 'site-dev-art',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /\/(?:play|rpg)\/((?:art|fonts)\/[^?#]+)/.exec(req.url ?? '');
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
  plugins: [preact(), siteArt(), siteMachine(), siteRpg(), siteHead(), devArt()],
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
