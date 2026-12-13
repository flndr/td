// The book's frame: a bar with the contents and the search on a phone, a fixed contents column on a wide
// screen, the chapters, the pairing page and the search panel.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { PairId, WeaponId } from '../../contract';
import { GUN_COUNT, MECHS, PAIRS, PAIR_COUNT, countWord, mechText, WEAPON_IDS, W, anchor, isStub, pairDone, wname, NODES } from '../derive';
import { jump, menuOpen, openPair, query, searchOpen } from '../state';
import { RosterChapter, RulesChapter, WeaponChapter } from './chapters';
import { ElementsChapter, elementDocs } from './elements';
import { PairSheet, PairingsChapter } from './pairs';
import { BossesChapter, CampaignChapter, DefencesChapter, EnemiesChapter, StrongerChapter, TargetingChapter, foeDocs } from './foes';
import { RHYTHM_TITLE, RhythmSection } from './guns';
import { OpenChapter } from './open';
import { ARCHETYPE_IDS, BOSS_IDS, CAMPAIGN_WAVES, FAMILIES, TARGET_MODES } from '../foes';
import { RenamesChapter } from './renames';
import { ELEMENT_IDS, designedCount, elStub, elName } from '../elements';
import { RENAMED_ON, RENAMES } from '../renames';

/** The chapter's title counts the guns of the data. */
const WEAPONS_TITLE = `The ${countWord(GUN_COUNT)} weapons`;

interface Entry { id: string; label: string; depth: 0 | 1 | 2; note?: string }

function contents(): Entry[] {
  const e: Entry[] = [
    { id: 'top', label: 'Design book', depth: 0 },
    { id: 'rules', label: '1 · The idea and the rules', depth: 0 },
    { id: 'rules-lanes', label: 'What a tower can buy', depth: 1 },
    { id: 'rules-open', label: 'Open decisions for the owner', depth: 1 },
    { id: 'roster', label: '2 · The roster', depth: 0 },
    { id: 'weapons', label: `3 · ${WEAPONS_TITLE}`, depth: 0 },
    { id: 'guns-rhythm', label: RHYTHM_TITLE, depth: 1 },
  ];
  WEAPON_IDS.forEach((w, i) => {
    e.push({ id: `w-${w}`, label: `3.${i + 1} ${wname(w)}`, depth: 1, note: isStub(w) ? 'being designed' : undefined });
    if (!isStub(w)) {
      e.push({ id: `w-${w}-primary`, label: 'Lanes and forms', depth: 2 });
      e.push({ id: `w-${w}-secondary`, label: 'As a second weapon', depth: 2 });
    }
  });
  e.push(
    { id: 'pairings', label: '4 · The pairings', depth: 0 },
    { id: 'pairings-list', label: `All ${PAIR_COUNT}, as a list`, depth: 1 },
    { id: 'elements', label: '5 · Elements', depth: 0 },
    { id: 'el-rules', label: 'The rules', depth: 1 },
    { id: 'el-meters', label: 'The eight meters', depth: 1 },
    { id: 'el-combos', label: 'Combinations', depth: 1 },
    { id: 'el-list', label: 'The elements and their trees', depth: 1, note: ELEMENT_IDS.some(elStub) ? `${ELEMENT_IDS.filter(elStub).map(elName).join(', ')} being built` : undefined },
    { id: 'foes', label: '6 · Enemies', depth: 0 },
    ...FAMILIES.map((f) => ({ id: `fam-${f.id}`, label: f.name, depth: 1 as const })),
    { id: 'foes-offspring', label: 'Offspring', depth: 1 },
    { id: 'defences', label: '7 · How enemies defend themselves', depth: 0 },
    { id: 'def-fair', label: 'Fair by rule', depth: 1 },
    { id: 'stronger', label: '8 · Stronger versions', depth: 0 },
    { id: 'bosses', label: '9 · Bosses', depth: 0 },
    { id: 'campaign', label: '10 · The campaign', depth: 0 },
    { id: 'camp-win', label: 'The win, and endless', depth: 1 },
    { id: 'camp-formations', label: 'Formations', depth: 1 },
    { id: 'targeting', label: '11 · Targeting', depth: 0 },
    { id: 'renamed', label: `12 · Renamed on ${RENAMED_ON}`, depth: 0 },
    { id: 'renamed-words', label: 'One word, one meaning', depth: 1 },
    { id: 'open', label: '13 · Still open', depth: 0 },
    { id: 'open-table', label: "The owner's table (target)", depth: 1 },
  );
  return e;
}

function Contents({ current }: { current: string }): JSX.Element {
  const list = useMemo(contents, []);
  return (
    <nav class="bk-toc" aria-label="Contents">
      <ul>
        {list.map((x) => (
          <li key={x.id}>
            <button class={`bk-toc-i d-${x.depth}${current === x.id ? ' is-cur' : ''}`} onClick={() => jump(x.id)}>
              <span>{x.label}</span>{x.note ? <small>{x.note}</small> : null}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ---------- search ---------- */

interface Hit { title: string; where: string; text: string; go: () => void }
interface Doc { title: string; where: string; body: string; go: () => void }

function buildIndex(): Doc[] {
  const docs: Doc[] = [];
  const pairGo = (id: PairId) => (): void => { searchOpen.value = false; openPair.value = id; };
  for (const w of WEAPON_IDS) {
    const d = W(w);
    if (!d) continue;
    docs.push({ title: d.name, where: 'Weapon', body: [d.line, d.secondary?.signature].join(' '), go: () => jump(`w-${w}`) });
  }
  for (const [id, info] of NODES) {
    const n = info.def;
    const tree = info.tree;
    const where = tree.startsWith('p:') ? `${wname(tree.slice(2) as WeaponId)} tree` : tree.startsWith('s:') ? `${wname(tree.slice(2) as WeaponId)} mastery` : `Pairing ${tree.slice(2).split('+').map((x) => wname(x as WeaponId)).join(' + ')}`;
    const body = [...(n.ranks ?? []).map((r) => r?.text), n.tradeoff].filter(Boolean).join(' · ');
    docs.push({ title: n.name, where, body, go: tree.startsWith('x:') ? pairGo(tree.slice(2) as PairId) : () => jump(anchor(id)) });
  }
  for (const p of Object.values(PAIRS)) {
    if (!p) continue;
    docs.push({ title: p.name, where: `Pairing ${wname(p.primary)} + ${wname(p.secondary)}`, body: [p.text, p.role, ...(p.bullets ?? []), p.gateway?.text].join(' · '), go: pairGo(p.id) });
  }
  for (const [id, m] of MECHS) {
    const owner = id.split('.')[0];
    const go = owner.includes('+') ? pairGo(owner as PairId) : () => jump((WEAPON_IDS as readonly string[]).includes(owner) ? `w-${owner}` : 'roster');
    const gun = owner.split('+')[0] as WeaponId;
    docs.push({ title: m.name, where: `Mechanic · ${m.from}`, body: mechText(m, [], (WEAPON_IDS as readonly string[]).includes(gun) ? W(gun)?.base : undefined), go });
  }
  docs.push(...elementDocs());
  for (const r of RENAMES) docs.push({ title: `${r.old} → ${r.now}`, where: `Renamed on ${RENAMED_ON}`, body: `${r.where} · ${r.why}`, go: () => jump('renamed') });
  docs.push(...foeDocs());
  return docs;
}

function snippet(body: string, words: string[]): string {
  const low = body.toLowerCase();
  const i = Math.min(...words.map((w) => { const k = low.indexOf(w); return k < 0 ? Infinity : k; }));
  if (!Number.isFinite(i)) return body.slice(0, 120);
  const from = Math.max(0, i - 40);
  return (from > 0 ? '…' : '') + body.slice(from, from + 140) + (from + 140 < body.length ? '…' : '');
}

function Marked({ text, words }: { text: string; words: string[] }): JSX.Element {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  const parts = text.split(re);
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>;
}

function Search(): JSX.Element | null {
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(buildIndex, []);
  useEffect(() => { if (searchOpen.value) { input.current?.focus(); document.documentElement.classList.add('bk-lock'); } return () => document.documentElement.classList.remove('bk-lock'); }, [searchOpen.value]);
  if (!searchOpen.value) return null;
  const q = query.value.trim().toLowerCase();
  const words = q.split(/\s+/).filter((w) => w.length > 0);
  let hits: Hit[] = [];
  if (words.length) {
    const scored = index.map((d) => {
      const t = d.title.toLowerCase(), b = d.body.toLowerCase(), w = d.where.toLowerCase();
      if (!words.every((x) => t.includes(x) || b.includes(x) || w.includes(x))) return null;
      const score = words.reduce((s, x) => s + (t.startsWith(x) ? 6 : t.includes(x) ? 4 : 0) + (b.includes(x) ? 1 : 0), 0);
      return { d, score };
    }).filter((x): x is { d: Doc; score: number } => !!x).sort((a, b) => b.score - a.score).slice(0, 60);
    hits = scored.map(({ d }) => ({ title: d.title, where: d.where, text: snippet(d.body, words), go: d.go }));
  }
  const close = (): void => { searchOpen.value = false; };
  return (
    <div class="bk-modal bk-search" role="dialog" aria-modal="true" aria-label="Search the book" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class="bk-sheet">
        <div class="bk-sheet-bar">
          <label class="bk-sfield">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2" /><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
            <input ref={input} type="search" placeholder="Names and texts" value={query.value} onInput={(e) => { query.value = (e.target as HTMLInputElement).value; }} aria-label="Search names and texts" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellcheck={false} />
          </label>
          <button class="bk-sq" onClick={close} aria-label="Close search"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg></button>
        </div>
        <div class="bk-sheet-body">
          {!words.length ? <p class="bk-small">Search weapon, node, mechanic, pairing and element names, every rank's text, the renamed upgrades, the enemies, bosses, modifiers, formations and targeting modes. {index.length} entries.</p> : !hits.length ? <p class="bk-small">Nothing found for “{query.value}”.</p> : (
            <ul class="bk-hits">
              {hits.map((h, i) => (
                <li key={i}>
                  <button class="bk-hit" onClick={h.go}>
                    <span class="bk-hit-w">{h.where}</span>
                    <span class="bk-hit-t"><Marked text={h.title} words={words} /></span>
                    {h.text ? <span class="bk-hit-x"><Marked text={h.text} words={words} /></span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- the book ---------- */

const CHAPTERS = ['rules', 'roster', 'weapons', ...WEAPON_IDS.map((w) => `w-${w}`), 'pairings', 'elements', 'foes', 'defences', 'stronger', 'bosses', 'campaign', 'targeting', 'renamed', 'open'];
const TITLES: Record<string, string> = { rules: 'The idea and the rules', roster: 'The roster', weapons: WEAPONS_TITLE, pairings: 'The pairings', elements: 'Elements', foes: 'Enemies', defences: 'Defences', stronger: 'Stronger versions', bosses: 'Bosses', campaign: 'The campaign', targeting: 'Targeting', renamed: 'Renamed upgrades', open: 'Still open' };

export function App(): JSX.Element {
  const [cur, setCur] = useState('top');
  useEffect(() => {
    let raf = 0;
    const on = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        let c = 'top';
        for (const id of CHAPTERS) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < 90) c = id; }
        setCur(c);
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    on();
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (searchOpen.value) searchOpen.value = false;
      else if (openPair.value) openPair.value = null;
      else menuOpen.value = false;
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => { document.documentElement.classList.toggle('bk-lock-m', menuOpen.value); }, [menuOpen.value]);
  const curTitle = cur.startsWith('w-') ? wname(cur.slice(2) as WeaponId) : TITLES[cur] ?? 'Design book';
  const designed = WEAPON_IDS.filter((w) => !isStub(w)).length;
  const pairs = WEAPON_IDS.flatMap((p) => WEAPON_IDS.filter((s) => s !== p && pairDone(p, s))).length;
  return (
    <>
      <header class="bk-bar">
        <button class="bk-barbtn" onClick={() => { menuOpen.value = !menuOpen.value; }} aria-expanded={menuOpen.value} aria-label="Contents">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
          <span>Contents</span>
        </button>
        <p class="bk-bar-t">{curTitle}</p>
        <button class="bk-sq" onClick={() => { menuOpen.value = false; searchOpen.value = true; }} aria-label="Search">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2" /><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
        </button>
      </header>
      <aside class={`bk-side${menuOpen.value ? ' is-open' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) menuOpen.value = false; }}>
        <div class="bk-side-in">
          <div class="bk-side-h">
            <p class="bk-side-t">BFG<br /><b>Design book</b></p>
            <button class="bk-sq bk-side-s" onClick={() => { menuOpen.value = false; searchOpen.value = true; }} aria-label="Search"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2" /><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg></button>
          </div>
          <Contents current={cur} />
        </div>
      </aside>
      <main class="bk-main">
        <div id="top" class="bk-cover">
          <p class="bk-kicker">BFG · the design the game runs on</p>
          <h1>Design book</h1>
          <p class="bk-lead">Every weapon with its lanes, forms and upgrades, the {PAIR_COUNT} pairings with their synergies, the {ELEMENT_IDS.length} elements with their trees, the {ARCHETYPE_IDS.length} enemies, {BOSS_IDS.length} bosses and the campaign of {CAMPAIGN_WAVES} waves, all read from the game's data: the same data the playable game fights with, so a number changed there changes here.</p>
          <div class="bk-facts">
            <div><span class="bk-fact-n">{designed}/{GUN_COUNT}</span><span>weapons designed</span></div>
            <div><span class="bk-fact-n">{pairs}/{PAIR_COUNT}</span><span>pairings designed</span></div>
            <div><span class="bk-fact-n">{designedCount()}/{ELEMENT_IDS.length}</span><span>elements in the game</span></div>
            <div><span class="bk-fact-n">{ARCHETYPE_IDS.length}</span><span>enemies</span></div>
            <div><span class="bk-fact-n">{BOSS_IDS.length}</span><span>bosses</span></div>
            <div><span class="bk-fact-n">{CAMPAIGN_WAVES}</span><span>campaign waves</span></div>
            <div><span class="bk-fact-n">{TARGET_MODES.length}</span><span>targeting modes</span></div>
          </div>
          <p class="bk-small">Missing an upgrade? Some were renamed on {RENAMED_ON}: <button class="bk-link-btn" onClick={() => jump('renamed')}>the list of renames</button>.</p>
          <p class="bk-small">Colours: <span class="bk-wn t-p">cyan</span> primary, <span class="bk-wn t-s">purple</span> secondary, <span class="bk-wn t-x">gold</span> synergies. Shapes tell node kinds apart: circle attribute, diamond mechanic, octagon gateway, rounded square hybrid, hexagon keystone.</p>
        </div>
        <RulesChapter />
        <RosterChapter />
        <section id="weapons" class="bk-chapter bk-part">
          <p class="bk-kicker">Chapter 3</p>
          <h2>{WEAPONS_TITLE}</h2>
          <p>Per weapon: its rhythm, its lanes, its three forms with their upgrades, and what it adds as somebody else's second weapon. First, the {countWord(GUN_COUNT)} side by side.</p>
          <RhythmSection />
        </section>
        {WEAPON_IDS.map((w, i) => <WeaponChapter key={w} w={w} index={i} />)}
        <PairingsChapter />
        <ElementsChapter />
        <EnemiesChapter />
        <DefencesChapter />
        <StrongerChapter />
        <BossesChapter />
        <CampaignChapter />
        <TargetingChapter />
        <RenamesChapter />
        <OpenChapter />
        <footer class="bk-foot">
          <p class="bk-small">Read from src/rpg/data (the weapons with their pairings, the elements, the enemies and the waves), the fight's rules (src/rpg/sim), the owner's design documents, VISION.md, and the owner's table of guns against enemies from the lead's plan data. Rebuild the book to follow the design.</p>
        </footer>
      </main>
      <PairSheet />
      <Search />
    </>
  );
}
