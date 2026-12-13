// The site menu, shared by every page of the website except the game itself.
//
//   import '../shared/site.css';                 // site variables and base styles (site pages only)
//   import { SiteNav } from '../shared/nav';     // the menu brings its own styles (nav.css)
//   <SiteNav page="home" root="./" />            // first element of the page
//
// `root` is the RELATIVE path from the current page to the site root, ending in "/": "./" on the landing
// page, "../" one level down. Every link is built from it, so the site works under any sub-path (GitHub project
// pages).
//
// The site is about one game, BFG: its design book and the game are the links (siteLinks, group 'main'), and
// below them the game's workshop (group 'work'): the pages the game is made with.
//   main: Design book (book/), Play (rpg/)
//   work: Balance Lab (lab/), Balance report (lab/report/), every preview (preview/<id>/, src/site/preview/index.ts)
// Phone: a slim sticky bar (name, PLAY, menu button); the menu button opens a sheet from the bottom with
// the pages as large rows, the workshop as a second group. It fits a 360 x 520 viewport. From 760 px wide: a top
// bar with the links inline, a Workshop button that drops the second group down, and PLAY.
//
// For a page that is not a Preact site page: mountSiteNav(page, '../') puts the bar as the first element of
// <body>. The earlier games' own builds still call it (src/lab, src/mastery, src/catalogue with VITE_SITE=1);
// they are no longer part of the site, and their page names mark no link.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './nav.css';
import { ensureSiteFonts } from './fonts';
import { PREVIEWS } from '../preview/index';

export type SitePage = 'home' | 'play' | 'book' | 'notfound' | 'lab' | 'report' | `preview-${string}`;

export interface SiteNavProps {
  /** Internal: false when the page brings its own Chakra Petch faces (mountSiteNav). */
  fonts?: boolean;
  /** Which page this is: its link is marked as the current page. */
  page: SitePage;
  /** Relative path from this page to the site root, ending in "/" ("./" or "../"). */
  root: string;
}

export interface Item { id: SitePage; label: string; href: string; note: string; group: 'home' | 'main' | 'work' }

export function siteLinks(root: string): Item[] {
  const r = root.endsWith('/') ? root : root + '/';
  return [
    { id: 'home', label: 'Home', href: r, note: 'The front page', group: 'home' },
    // the game the site is about: BFG (rpg/) and its design book (book/)
    { id: 'book', label: 'Design book', href: r + 'book/', note: 'Weapons, forms and pairings', group: 'main' },
    { id: 'play', label: 'Play', href: r + 'rpg/', note: 'The game', group: 'main' },
    // the workshop: the pages the game is made with
    { id: 'lab', label: 'Balance Lab', href: r + 'lab/', note: 'Try numbers in the fight', group: 'work' },
    { id: 'report', label: 'Balance report', href: r + 'lab/report/', note: 'The latest measurements', group: 'work' },
    ...PREVIEWS.map((p): Item => ({ id: `preview-${p.id}`, label: `${p.name} preview`, href: `${r}preview/${p.id}/`, note: p.kicker, group: 'work' })),
  ];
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
  const [drop, setDrop] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLLIElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const items = siteLinks(root);
  const home = items.find((i) => i.group === 'home')!;
  const play = items.find((i) => i.id === 'play')!;
  const main = items.filter((i) => i.group === 'main' && i.id !== 'play');
  const work = items.filter((i) => i.group === 'work');

  // the Workshop drop-down of the wide bar: closes on Escape, on a tap elsewhere, when the bar narrows
  useEffect(() => {
    if (!drop) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrop(false); };
    const onDown = (e: PointerEvent) => { if (!dropRef.current?.contains(e.target as Node)) setDrop(false); };
    const onNarrow = () => { if (window.innerWidth < 760) setDrop(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', onNarrow);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', onNarrow); };
  }, [drop]);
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

  const cur = (id: SitePage) => (page === id ? 'page' as const : undefined);

  return (
    <>
      <nav class="sn" aria-label="Site">
        <div class="sn-in">
          <a class="sn-name" href={home.href} aria-current={cur('home')} aria-label="BFG, home">
            <span class="sn-nm">BFG</span>
          </a>
          <span class="sn-sp" />
          <ul class="sn-links">
            {main.map((i) => (
              <li key={i.id}><a class="sn-link" href={i.href} aria-current={cur(i.id)}>{i.label}</a></li>
            ))}
            <li ref={dropRef} class="sn-dropw">
              <button type="button" class="sn-link sn-dropb" aria-expanded={drop} aria-controls="sn-drop" onClick={() => setDrop(!drop)}>
                Workshop<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M1.5 3.5 5 7l3.5-3.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" /></svg>
              </button>
              {drop && (
                <ul class="sn-drop" id="sn-drop">
                  {work.map((i) => <li key={i.id}><a href={i.href} aria-current={cur(i.id)} onClick={() => setDrop(false)}>{i.label}<small>{i.note}</small></a></li>)}
                </ul>
              )}
            </li>
          </ul>
          <a class="sn-play" href={play.href} aria-current={cur('play')}>Play</a>
          <button ref={btn} class="sn-menu" type="button" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            <MenuIcon />
          </button>
        </div>
      </nav>
      {open && (
        <div class="sn-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <button class="sn-back" type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpen(false)} />
          <div class="sn-panel">
            <div class="sn-top">
              <a ref={first} class="sn-home" href={home.href} aria-current={cur('home')} onClick={() => setOpen(false)}>Home</a>
              <button class="sn-x" type="button" aria-label="Close menu" onClick={() => setOpen(false)}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M4 4l10 10M14 4 4 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
              </button>
            </div>
            <ul class="sn-rows">
              {[...main, play].map((i) => (
                <li key={i.id}>
                  <a class={'sn-row' + (i.id === 'play' ? ' play' : '')} href={i.href} aria-current={cur(i.id)} onClick={() => setOpen(false)}>
                    {i.label}<small>{i.note}</small>
                  </a>
                </li>
              ))}
            </ul>
            <p class="sn-group" id="sn-work">Workshop</p>
            <ul class="sn-rows work" aria-labelledby="sn-work">
              {work.map((i) => (
                <li key={i.id}>
                  <a class="sn-row" href={i.href} aria-current={cur(i.id)} onClick={() => setOpen(false)}>
                    <span>{i.label}</span><small>{i.note}</small>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

/** Puts the menu as the first element of <body> on a page that is not a Preact site page. A page name that is not
 *  one of the site's (the earlier games' builds still pass theirs) marks no link. */
export function mountSiteNav(page: string, root: string): void {
  if (typeof document === 'undefined' || document.getElementById('site-nav')) return;
  const host = document.createElement('div');
  host.id = 'site-nav';
  document.body.insertBefore(host, document.body.firstChild);
  render(<SiteNav page={page as SitePage} root={root} fonts={false} />, host);
}
