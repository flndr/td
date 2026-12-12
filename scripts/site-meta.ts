// Head tags shared by the website build (vite.site.config.ts) and the assembly (scripts/site-assemble.ts):
// icons, web manifest, canonical address and link previews (Open Graph, Twitter).
//
// SITE_URL (env) is the public address of the site root, used ONLY where an absolute address is required
// (canonical, og:url, og:image). Default: https://flndr.github.io/td/. Everything else stays relative.

export const SITE_URL = ((process.env.SITE_URL || 'https://flndr.github.io/td/').trim()).replace(/\/*$/, '/');
/** Path part of SITE_URL ('/td/'). */
export const SITE_PATH = new URL(SITE_URL).pathname;

export const OG_IMAGE = { file: 'og.jpg', w: 1200, h: 630, alt: 'BFG: a board of specialized towers fires beams, lightning and shells at a boss and its swarm.' };

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export interface MetaOpts {
  /** Relative path from the page to the site root ('./', '../'), or '' when the page sets a <base> to the root. */
  root: string;
  /** Page address relative to the site root ('', 'rpg/', 'book/'); null: no canonical (the 404 page). */
  path: string | null;
  title: string;
  description: string;
  /** The site's icons (site/public/icons/, made from the game's logo): where they are relative to the page
   *  ('./icons/' on the landing page, 'icons/' on the 404 page with its <base>, '../icons/' one level down). */
  icons: string;
  /** Also add icons, manifest and Apple home-screen tags (site pages; the game and the book HTML carry their own). */
  appTags: boolean;
}

export function headTags(o: MetaOpts): string {
  const t: string[] = [];
  if (o.appTags) {
    t.push(
      `<link rel="manifest" href="${o.root}manifest.webmanifest" />`,
      `<link rel="icon" href="${o.icons}favicon-32.png" sizes="32x32" type="image/png" />`,
      `<link rel="icon" href="${o.icons}favicon-16.png" sizes="16x16" type="image/png" />`,
      `<link rel="apple-touch-icon" href="${o.icons}apple-touch-icon.png" />`,
      `<meta name="apple-mobile-web-app-capable" content="yes" />`,
      `<meta name="mobile-web-app-capable" content="yes" />`,
      `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />`,
      `<meta name="apple-mobile-web-app-title" content="BFG" />`,
    );
  }
  const url = o.path === null ? null : SITE_URL + o.path;
  if (url) t.push(`<link rel="canonical" href="${url}" />`);
  t.push(
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="BFG" />`,
    `<meta property="og:title" content="${esc(o.title)}" />`,
    `<meta property="og:description" content="${esc(o.description)}" />`,
    ...(url ? [`<meta property="og:url" content="${url}" />`] : []),
    `<meta property="og:image" content="${SITE_URL}${OG_IMAGE.file}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="${OG_IMAGE.w}" />`,
    `<meta property="og:image:height" content="${OG_IMAGE.h}" />`,
    `<meta property="og:image:alt" content="${esc(OG_IMAGE.alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(o.title)}" />`,
    `<meta name="twitter:description" content="${esc(o.description)}" />`,
    `<meta name="twitter:image" content="${SITE_URL}${OG_IMAGE.file}" />`,
  );
  return t.map((s) => '    ' + s).join('\n');
}

/** Title and description as written in an HTML file. */
export function readTitle(html: string): { title: string; description: string } {
  const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const title = unesc(/<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? 'BFG');
  const description = unesc(/<meta\s+name="description"\s+content="([^"]*)"/i.exec(html)?.[1] ?? 'BFG is a tower defense for your phone in which every tower is a build. Plays in the browser.');
  return { title, description };
}

/**
 * First thing in the 404 page's <head>: GitHub Pages serves 404.html at whatever address was asked for, so the
 * page works out the site root, sets a <base> to it and only then adds its own scripts and styles (`assets`,
 * taken out of the built HTML so the browser does not fetch them early against the wrong address).
 * Root: SITE_PATH when the address is under it; else, on *.github.io, the first path segment (project site);
 * else '/'.
 */
export function baseScript(assets: { tag: 'script' | 'link'; rel?: string; src: string }[]): string {
  return `<script>(function(){var p=${JSON.stringify(SITE_PATH)},l=location.pathname,b='/',d=document,h=d.head;` +
    `if(l.indexOf(p)===0)b=p;else if(/\\.github\\.io$/.test(location.hostname)){var m=/^\\/[^\\/]+\\//.exec(l);if(m)b=m[0];}` +
    `var e=d.createElement('base');e.href=b;h.appendChild(e);` +
    `${JSON.stringify(assets)}.forEach(function(a){var x;if(a.tag==='script'){x=d.createElement('script');x.type='module';x.crossOrigin='';x.src=a.src;}` +
    `else{x=d.createElement('link');x.rel=a.rel;x.crossOrigin='';x.href=a.src;}h.appendChild(x);});})();</script>`;
}
