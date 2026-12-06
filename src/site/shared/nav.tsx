// The site menu, shared by every page of the website except the game itself.
//
//   import '../shared/site.css';                 // site variables and base styles (site pages only)
//   import { SiteNav } from '../shared/nav';     // the menu brings its own styles (nav.css)
//   <SiteNav page="towers" root="../" />         // first element of the page
//
// `root` is the RELATIVE path from the current page to the site root, ending in "/": "./" on the landing
// page, "../" on ./towers/, ./enemies/, ./leaderboard/ and ./lab/. Every link is built from it, so the site works under
// any sub-path (GitHub project pages).
//
// Phone: a slim sticky bar (mark, name, PLAY, menu button); the menu opens a sheet from the bottom with
// large rows. From 760 px wide: a normal top bar with the links inline.
//
// For a page that is not a Preact site page (the Tower Lab built for the site): mountSiteNav('lab', '../')
// puts the bar as the first element of <body>.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './nav.css';
import { ensureSiteFonts } from './fonts';

export type SitePage = 'home' | 'play' | 'towers' | 'enemies' | 'lab' | 'leaderboard' | 'notfound';

export interface SiteNavProps {
  /** Internal: false when the page brings its own Chakra Petch faces (the Tower Lab). */
  fonts?: boolean;
  /** Which page this is: its link is marked as the current page. */
  page: SitePage;
  /** Relative path from this page to the site root, ending in "/" ("./" or "../"). */
  root: string;
}

interface Item { id: SitePage; label: string; href: string; note: string }

export function siteLinks(root: string): Item[] {
  const r = root.endsWith('/') ? root : root + '/';
  return [
    { id: 'home', label: 'Home', href: r, note: 'The front page' },
    { id: 'play', label: 'Play', href: r + 'play/', note: 'Start or continue a run' },
    { id: 'towers', label: 'Towers', href: r + 'towers/', note: 'Every tower and its numbers' },
    { id: 'enemies', label: 'Enemies', href: r + 'enemies/', note: 'Every enemy, age by age' },
    { id: 'lab', label: 'Lab', href: r + 'lab/', note: 'Test towers side by side' },
    { id: 'leaderboard', label: 'Leaderboard', href: r + 'leaderboard/', note: 'Your best runs' },
  ];
}

/** The brass gate mark used beside the name. */
export function GateMark({ size = 26 }: { size?: number }) {
  return (
    <svg class="sn-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M4 29V9l4-3 4 3v4h8V9l4-3 4 3v20h-9v-7a3 3 0 0 0-6 0v7z" fill="#0e1420" stroke="#d9c38a" stroke-width="2" stroke-linejoin="round" />
      <path d="M7 12h2M23 12h2" stroke="#d9c38a" stroke-width="2" stroke-linecap="round" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <path d="M3 6h16M3 11h16M3 16h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

export function SiteNav({ page, root, fonts = true }: SiteNavProps) {
  if (fonts) ensureSiteFonts(root);
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const items = siteLinks(root);
  const play = items[1];

  useEffect(() => {
    if (!open) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onWide = () => { if (window.innerWidth >= 760) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onWide);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onWide);
      btn.current?.focus();
    };
  }, [open]);

  return (
    <>
      <nav class="sn" aria-label="Site">
        <div class="sn-in">
          <a class="sn-name" href={items[0].href} aria-current={page === 'home' ? 'page' : undefined}>
            <GateMark />Age of Defense
          </a>
          <span class="sn-sp" />
          <ul class="sn-links">
            {items.filter((i) => i.id !== 'play').map((i) => (
              <li key={i.id}><a class="sn-link" href={i.href} aria-current={page === i.id ? 'page' : undefined}>{i.label}</a></li>
            ))}
          </ul>
          <a class="sn-play" href={play.href}>Play</a>
          <button ref={btn} class="sn-menu" type="button" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            <MenuIcon />
          </button>
        </div>
      </nav>
      {open && (
        <div class="sn-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <button class="sn-back" type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />
          <div class="sn-panel">
            <div class="sn-grab" aria-hidden="true" />
            <ul>
              {items.map((i, n) => (
                <li key={i.id}>
                  <a ref={n === 0 ? first : undefined} class={'sn-row' + (i.id === 'play' ? ' play' : '')} href={i.href}
                    aria-current={page === i.id ? 'page' : undefined} onClick={() => setOpen(false)}>
                    {i.label}<small>{i.note}</small>
                  </a>
                </li>
              ))}
            </ul>
            <button class="sn-close" type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Puts the menu as the first element of <body> on a page that is not a site page (the Tower Lab). */
export function mountSiteNav(page: SitePage, root: string): void {
  if (typeof document === 'undefined' || document.getElementById('site-nav')) return;
  const host = document.createElement('div');
  host.id = 'site-nav';
  document.body.insertBefore(host, document.body.firstChild);
  render(<SiteNav page={page} root={root} fonts={false} />, host);
}
