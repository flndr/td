// The site menu, shared by every page of the website except the game itself.
//
//   import '../shared/site.css';                 // site variables and base styles (site pages only)
//   import { SiteNav } from '../shared/nav';     // the menu brings its own styles (nav.css)
//   <SiteNav page="towers" root="../" />         // first element of the page
//
// `root` is the RELATIVE path from the current page to the site root, ending in "/": "./" on the landing
// page, "../" one level down (./machine/, ./tree/, ./lab/ ...). Every link is built from it, so the site works under
// any sub-path (GitHub project pages).
//
// The site is about one game, BFGs: its design book and the game are the links (siteLinks, group 'main').
// The earlier games (Age of Defense: the machine game and the classic game) and their pages are not part of the
// site's menu any more. Their pages still use this menu, and ONLY there it also lists them (group 'more',
// "Earlier versions"), so that they can be walked among themselves; the landing page, the design book's link and
// the not-found page show nothing of them.
//   main: Design book, Play (rpg/)      more, on the earlier pages only: Machine game (play/), Machine, Masteries,
//   Tree, Lab, Combinations, Enemies, Leaderboard, Classic
// Phone: a slim sticky bar (mark, name, PLAY, menu button); the menu button opens a sheet from the bottom with
// the pages as large rows. It fits a 375 x 550 viewport. From 760 px wide: a top bar with the links inline and PLAY.
//
// For a page that is not a Preact site page (the Machine Lab, the tree, the catalogue built for the site):
// mountSiteNav('lab', '../') puts the bar as the first element of <body>.
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import './nav.css';
import { ensureSiteFonts } from './fonts';

export type SitePage = 'home' | 'play' | 'book' | 'machinegame' | 'machine' | 'masteries' | 'tree' | 'combinations' | 'towers' | 'enemies' | 'lab' | 'leaderboard' | 'classic' | 'notfound';

export interface SiteNavProps {
  /** Internal: false when the page brings its own Chakra Petch faces (the Tower Lab). */
  fonts?: boolean;
  /** Which page this is: its link is marked as the current page. */
  page: SitePage;
  /** Relative path from this page to the site root, ending in "/" ("./" or "../"). */
  root: string;
}

export interface Item { id: SitePage; label: string; href: string; note: string; group: 'home' | 'main' | 'more' }

export function siteLinks(root: string): Item[] {
  const r = root.endsWith('/') ? root : root + '/';
  return [
    { id: 'home', label: 'Home', href: r, note: 'The front page', group: 'home' },
    // the game the site is about: BFGs (rpg/) and its design book (book/)
    { id: 'book', label: 'Design book', href: r + 'book/', note: 'Weapons, forms and pairings', group: 'main' },
    { id: 'play', label: 'Play', href: r + 'rpg/', note: 'The game', group: 'main' },
    // the earlier games and their pages: listed only on those pages themselves (SiteNav, `earlier`)
    { id: 'machinegame', label: 'Machine game', href: r + 'play/', note: 'The earlier game', group: 'more' },
    { id: 'machine', label: 'Machine', href: r + 'machine/', note: 'Its one tower and frames', group: 'more' },
    { id: 'masteries', label: 'Masteries', href: r + 'masteries/', note: 'Its eight lanes', group: 'more' },
    { id: 'tree', label: 'Tree', href: r + 'tree/', note: 'Its mastery tree, to try', group: 'more' },
    { id: 'lab', label: 'Lab', href: r + 'lab/', note: 'Its builds against a wave', group: 'more' },
    { id: 'combinations', label: 'Combinations', href: r + 'combinations/', note: 'Its pairs, first draft', group: 'more' },
    { id: 'enemies', label: 'Enemies', href: r + 'enemies/', note: 'Who came down the road', group: 'more' },
    { id: 'leaderboard', label: 'Leaderboard', href: r + 'leaderboard/', note: 'Best runs of the earlier game', group: 'more' },
    { id: 'classic', label: 'Classic', href: r + 'classic/', note: 'The first tower game', group: 'more' },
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

function Caret() {
  return (
    <svg class="sn-caret" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

export function SiteNav({ page, root, fonts = true }: SiteNavProps) {
  if (fonts) ensureSiteFonts(root);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLAnchorElement>(null);
  const moreBox = useRef<HTMLLIElement>(null);
  const items = siteLinks(root);
  const home = items.find((i) => i.group === 'home')!;
  const play = items.find((i) => i.id === 'play')!;
  const main = items.filter((i) => i.group === 'main' && i.id !== 'play');
  // the earlier games' pages are listed only when this IS one of them
  const earlier = items.filter((i) => i.group === 'more');
  const inMore = earlier.some((i) => i.id === page) || page === 'towers';
  const extra = inMore ? earlier : [];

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

  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMore(false); };
    const onDown = (e: Event) => { if (!moreBox.current?.contains(e.target as Node)) setMore(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [more]);

  const cur = (id: SitePage) => (page === id ? 'page' as const : undefined);

  return (
    <>
      <nav class="sn" aria-label="Site">
        <div class="sn-in">
          <a class="sn-name" href={home.href} aria-current={cur('home')} aria-label="BFGs, home">
            <GateMark /><span class="sn-nm">BFGs</span>
          </a>
          <span class="sn-sp" />
          <ul class="sn-links">
            {main.map((i) => (
              <li key={i.id}><a class="sn-link" href={i.href} aria-current={cur(i.id)}>{i.label}</a></li>
            ))}
            {extra.length > 0 && (
              <li class="sn-more" ref={moreBox}>
                <button type="button" class={'sn-link' + (inMore ? ' on' : '')} aria-expanded={more} aria-haspopup="true" onClick={() => setMore(!more)}>
                  Earlier<Caret />
                </button>
                {more && (
                  <ul class="sn-drop">
                    {extra.map((i) => (
                      <li key={i.id}><a href={i.href} aria-current={cur(i.id)} onClick={() => setMore(false)}>{i.label}<small>{i.note}</small></a></li>
                    ))}
                  </ul>
                )}
              </li>
            )}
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
              <a ref={first} class="sn-home" href={home.href} aria-current={cur('home')} onClick={() => setOpen(false)}><GateMark size={22} />Home</a>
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
            {extra.length > 0 && <p class="sn-sub">Earlier versions</p>}
            {extra.length > 0 && (
              <ul class="sn-grid">
                {extra.map((i) => (
                  <li key={i.id}>
                    <a class="sn-tile" href={i.href} aria-current={cur(i.id)} onClick={() => setOpen(false)}>{i.label}</a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/** Puts the menu as the first element of <body> on a page that is not a site page (lab, tree, catalogue). */
export function mountSiteNav(page: SitePage, root: string): void {
  if (typeof document === 'undefined' || document.getElementById('site-nav')) return;
  const host = document.createElement('div');
  host.id = 'site-nav';
  document.body.insertBefore(host, document.body.firstChild);
  render(<SiteNav page={page} root={root} fonts={false} />, host);
}
