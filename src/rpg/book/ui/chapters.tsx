// Chapters 1 to 3: the idea and the rules, the roster, and per weapon its lanes, forms and upgrades and what it
// adds as a second weapon (lanes.tsx).
import type { JSX } from 'preact';
import { LATER_WEAPONS, type WeaponId } from '../../contract';
import { baseDps, countWord, DELIVERY_WORDS, GUN_COUNT, PAIR_COUNT, PATHS, RULES, W, WEAPON_IDS, fmt, isStub, mechText, modText, STATS, wname } from '../derive';
import { OWNER_ROSTER, PILLARS, VISION_LINE, ruling } from '../owner';
import { Chip, Pending } from './common';
import { formatStat } from '../../model/format';
import { LaneRules, LaneWeapon } from './lanes';
import { RenameNote } from './renames';
import { Portrait } from '../../ui/portrait';
import { jump } from '../state';
import { RHYTHM_TITLE, bandText, level1 } from './guns';

/* ---------- 1. idea and rules ---------- */

const OPEN: { topic: string; question: string }[] = [
  { topic: 'Points', question: 'Level cap 40, one point per level: is that the right size for a tower?' },
  { topic: 'Experience', question: 'Towers learn by fighting, and gold can buy experience: is that how a tower should grow?' },
  { topic: 'Reset', question: 'May a player take a tower\'s points back in the game, and at what price?' },
  { topic: 'Setting', question: 'One science-fiction world for the whole game: yes?' },
  { topic: 'Name', question: 'What is the game called?' },
];
const ALSO = ['First roster', 'Secondary mastery', 'Keystones'];

export function RulesChapter(): JSX.Element {
  const cap = RULES.levelCap;
  let xpAll = 0;
  const xp: { lv: number; v: number }[] = [];
  try {
    for (let l = 1; l < cap; l++) { const v = RULES.xpToNext(l); xpAll += v; if ([1, 5, 10, 20, 30, cap - 1].includes(l)) xp.push({ lv: l, v }); }
  } catch { /* shown as unknown */ }
  return (
    <section id="rules" class="bk-chapter">
      <p class="bk-kicker">Chapter 1</p>
      <h2>The idea and the rules</h2>
      <p class="bk-lead">{VISION_LINE}</p>
      <ol class="bk-pillars">
        {PILLARS.map((p, i) => <li key={i}><b>{p.title}</b> {p.text}</li>)}
      </ol>

      <h3 id="rules-points">Levels and points</h3>
      <div class="bk-facts">
        <div><span class="bk-fact-n">{cap}</span><span>level cap</span></div>
        <div><span class="bk-fact-n">{RULES.pointsPerLevel}</span><span>point per level</span></div>
        <div><span class="bk-fact-n">{cap * RULES.pointsPerLevel}</span><span>points at level {cap}</span></div>
        <div><span class="bk-fact-n">{xpAll ? Math.round(xpAll).toLocaleString('en-US') : '?'}</span><span>experience to reach level {cap}</span></div>
      </div>
      <p>A new tower is level 1 with 1 point. Every level also gives, by itself: <b>{RULES.perLevel.map(modText).join(', ') || 'nothing'}</b>, on every weapon, so a level with an unspent point is never a dead level.</p>
      {xp.length ? <p class="bk-small">Experience to the next level: {xp.map((x) => `level ${x.lv}: ${x.v.toLocaleString('en-US')}`).join(' · ')}.</p> : null}

      <LaneRules />

      <h3 id="rules-open">Open decisions for the owner</h3>
      <p>The lead ruled these provisionally (VISION.md). Each is a question only the owner can answer.</p>
      <div class="bk-open">
        {OPEN.map((o) => (
          <div key={o.topic} class="bk-q">
            <p class="bk-q-q"><span class="bk-q-tag">{o.topic}</span>{o.question}</p>
            <p class="bk-q-r"><span class="bk-lbl">Ruled for now</span>{ruling(o.topic) ?? 'No ruling found in VISION.md.'}</p>
          </div>
        ))}
      </div>
      <p class="bk-small">Also provisional: {ALSO.map((t) => `${t.toLowerCase()} (${ruling(t) ?? '—'})`).join(' ')}</p>
    </section>
  );
}

/* ---------- 2. roster ---------- */

export function RosterChapter(): JSX.Element {
  return (
    <section id="roster" class="bk-chapter">
      <p class="bk-kicker">Chapter 2</p>
      <h2>The roster</h2>
      <p>{countWord(GUN_COUNT, true)} weapons in the roster: {PAIR_COUNT} directional pairings. Each lends one signature mechanic when another tower takes it as its secondary mastery.</p>
      <div class="bk-roster">
        {WEAPON_IDS.map((w) => <RosterCard key={w} w={w} />)}
      </div>
      <h3 id="roster-later">Later</h3>
      <p>Candidates the owner's document names, kept for later. No data yet; their lines are the owner's own.</p>
      <div class="bk-later">
        {LATER_WEAPONS.map((l) => {
          const o = OWNER_ROSTER[l.id];
          return (
            <div key={l.id} class="bk-latercard">
              <p class="bk-later-n">{l.name} <Chip tone="muted">later</Chip></p>
              {o ? <><p>{o.attack}</p><p class="bk-small">Lends: {o.signature}. Paths: {o.paths}.</p></> : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RosterCard({ w }: { w: WeaponId }): JSX.Element {
  const d = W(w);
  const stub = isStub(w);
  const core = ['damage', 'rate', 'range', 'crit', 'critMult'];
  return (
    <a class={`bk-rcard${stub ? ' is-stub' : ''}`} href={`#w-${w}`} onClick={(e) => { e.preventDefault(); document.getElementById(`w-${w}`)?.scrollIntoView(); }}>
      <div class="bk-rcard-h">
        <h3>{wname(w)}</h3>
        {stub ? <Chip tone="warn">being designed</Chip> : <Chip tone="ok">designed</Chip>}
      </div>
      <p class="bk-rline">{stub ? OWNER_ROSTER[w]?.attack ?? '' : d.line}</p>
      {!stub ? <p class="bk-small">{DELIVERY_WORDS[d.delivery] ?? d.delivery}.{d.directDps?.note ? ` ${d.directDps.note}` : ''}</p> : null}
      {!stub ? (
        <dl class="bk-base">
          {core.map((id) => (
            <div key={id}><dt>{STATS.get(id)?.label ?? id}</dt><dd>{d.base?.[id] != null ? fmt(STATS.get(id), d.base[id]) : '—'}</dd></div>
          ))}
          <div class="is-dps"><dt>Direct DPS</dt><dd>{baseDps(w) != null ? Math.round(baseDps(w)!) : '—'}</dd></div>
        </dl>
      ) : null}
      <p class="bk-sig"><span class="bk-lbl">Adds as a second weapon</span>{stub ? OWNER_ROSTER[w]?.signature ?? '—' : `${d.secondary?.adds}: ${d.secondary?.signature}`}</p>
      <p class="bk-specs">{PATHS[w].map((p) => <span key={p.id}><b>{p.keystoneName}</b></span>)}</p>
    </a>
  );
}

/* ---------- 3 and 4. one weapon ---------- */

export function WeaponChapter({ w, index }: { w: WeaponId; index: number }): JSX.Element {
  const d = W(w);
  const stub = isStub(w);
  return (
    <section id={`w-${w}`} class="bk-chapter bk-weapon">
      <p class="bk-kicker">Chapter 3.{index + 1}</p>
      <h2>{wname(w)}</h2>
      {stub ? (
        <Pending>The {wname(w)} is being designed: its designer has not delivered the file yet. The owner's line: “{OWNER_ROSTER[w]?.attack ?? '—'}”, lending “{OWNER_ROSTER[w]?.signature ?? '—'}”, paths {PATHS[w].map((p) => p.keystoneName).join(', ')}.</Pending>
      ) : (
        <>
          <div class="bk-whead">
            <Portrait weapon={w} spec={null} secondary={null} class="bk-plain-pic" frame={0.8} label={`${wname(w)}, the plain gun`} />
            <p class="bk-lead">{d.line}</p>
          </div>
          <RenameNote w={w} />
          <p class="bk-small"><b>Rhythm:</b> {d.band ? `${bandText(d.band, level1(w).salvo > 1)}, whatever is bought; fire rate beyond it becomes damage per shot.` : 'a steady beam, no band.'} <button class="bk-link-btn" onClick={() => jump('guns-rhythm')}>{RHYTHM_TITLE}</button></p>
          <p class="bk-small">{DELIVERY_WORDS[d.delivery] ?? d.delivery}.{d.directDps?.note ? ` ${d.directDps.note}` : ''} Base: {Object.entries(d.base ?? {}).filter(([, v]) => v !== 0).map(([k, v]) => `${STATS.get(k)?.label ?? k} ${STATS.get(k) ? (k === 'armourPen' ? `${Math.round(v * 100)}%` : formatStat(STATS.get(k)!, v)) : v}`).join(', ')}.</p>
          {d.mechanics?.length ? (
            <details class="bk-fold">
              <summary>The {wname(w)}'s mechanics ({d.mechanics.length})</summary>
              {d.mechanics.map((m) => <p key={m.id} class="bk-mech"><b>{m.name}:</b> {mechText(m, [], d.base)}</p>)}
            </details>
          ) : null}
          <LaneWeapon w={w} />
        </>
      )}
    </section>
  );
}
