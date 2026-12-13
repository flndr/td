// Chapter 4: the directional pairings (rows: the tower's weapon, columns: its second weapon), a grid of every gun by
// every gun read from WEAPON_IDS (7 x 7, 42 pairings, on 13 December 2026), a plain list of them all, and a pairing's own
// page that opens over the book. A pairing still written as a stand-in shows as being built and fills in by itself.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { PairDef, PairId, WeaponId } from '../../contract';
import { PAIR_COUNT, WEAPON_IDS, isPlaceholder, pairOf, wname } from '../derive';
import { ownerFor, ownerName } from '../owner';
import { openPair } from '../state';
import { Chip, Pending } from './common';
import { LanePair } from './lanes';

type Origin = 'owner' | 'owner-pair' | 'new';
export function origin(p: PairDef): Origin {
  if (ownerName(p.id, p.name)) return 'owner';
  return ownerFor(p.id).length ? 'owner-pair' : 'new';
}
const ORIGIN_WORDS: Record<Origin, string> = { owner: "owner's name", 'owner-pair': 'pair in owner\'s catalogue, new name', new: 'newly designed' };
const ORIGIN_SHORT: Record<Origin, string> = { owner: "owner's", 'owner-pair': 'owner pair', new: 'new' };

export function PairingsChapter(): JSX.Element {
  const all = WEAPON_IDS.flatMap((p) => WEAPON_IDS.filter((s) => s !== p).map((s) => ({ p, s, def: pairOf(p, s) })));
  const done = all.filter((x) => x.def && !isPlaceholder(x.def)).length;
  const building = all.filter((x) => isPlaceholder(x.def)).length;
  return (
    <section id="pairings" class="bk-chapter">
      <p class="bk-kicker">Chapter 4</p>
      <h2>The pairings</h2>
      <p>Rows are the tower's own weapon (<span class="bk-wn t-p">primary</span>), columns the mastery it takes on top (<span class="bk-wn t-s">secondary</span>). Read a cell as “a <b>row</b> tower that learned the <b>column</b>”: the row's attack carries the column's mechanic. So the cell in the Gunner row and Arc column and the cell in the Arc row and Gunner column are two different towers. {done} of {PAIR_COUNT} are designed{building ? `; ${building} are being built and show their names only` : ''}.</p>
      <div class="bk-gridbox" role="region" aria-label="Pairing grid, scrolls sideways" tabIndex={0}>
        <table class="bk-grid">
          <thead>
            <tr>
              <th class="bk-corner"><span class="t-p">primary ↓</span><span class="t-s">secondary →</span></th>
              {WEAPON_IDS.map((s) => <th key={s} scope="col" class="bk-colh"><span class="bk-wn t-s">{wname(s)}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {WEAPON_IDS.map((p) => (
              <tr key={p}>
                <th scope="row" class="bk-rowh"><span class="bk-wn t-p">{wname(p)}</span></th>
                {WEAPON_IDS.map((s) => {
                  if (s === p) return <td key={s} class="bk-diag" aria-label="no pairing with itself"><span>—</span></td>;
                  const def = pairOf(p, s);
                  if (!def) return <td key={s} class="bk-cellx"><div class="bk-cell is-missing"><small>{wname(p)} + {wname(s)}</small><span>not designed yet</span></div></td>;
                  if (isPlaceholder(def)) return <td key={s} class="bk-cellx"><div class="bk-cell is-missing"><small>{wname(p)} + {wname(s)}</small><span class="bk-cell-n">{def.name}</span><em>being built</em></div></td>;
                  const o = origin(def);
                  return (
                    <td key={s}>
                      <button class={`bk-cell o-${o}`} onClick={() => { openPair.value = def.id; }}>
                        <small>{wname(p)} + {wname(s)}</small>
                        <span class="bk-cell-n">{def.name}</span>
                        <em>{ORIGIN_SHORT[o]}</em>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="bk-small bk-scrollhint">The grid scrolls sideways inside its frame. Tags: <b>owner's</b> = the name is in the owner's catalogue for this pair; <b>owner pair</b> = the owner listed this pair under another name or none; <b>new</b> = designed from scratch.</p>

      <h3 id="pairings-list">All {PAIR_COUNT}, to read through</h3>
      {WEAPON_IDS.map((p) => (
        <div key={p} class="bk-plist">
          <h4 class="bk-plist-h"><span class="bk-wn t-p">{wname(p)}</span> as the primary</h4>
          <ul>
            {WEAPON_IDS.filter((s) => s !== p).map((s) => {
              const def = pairOf(p, s);
              if (!def || isPlaceholder(def)) return <li key={s} class="bk-prow is-missing"><span class="bk-prow-w">{wname(p)} + <span class="bk-wn t-s">{wname(s)}</span></span><span class="bk-prow-n">{def ? <>{def.name} <Chip tone="warn">being built</Chip></> : 'not designed yet'}</span></li>;
              const o = origin(def);
              return (
                <li key={s}>
                  <button class="bk-prow" onClick={() => { openPair.value = def.id; }}>
                    <span class="bk-prow-w">{wname(p)} + <span class="bk-wn t-s">{wname(s)}</span></span>
                    <span class="bk-prow-n">{def.name} <Chip tone={o === 'owner' ? 'owner' : o === 'new' ? 'new' : 'muted'}>{ORIGIN_WORDS[o]}</Chip></span>
                    <span class="bk-prow-r">{def.role}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

/* ---------- a pairing's page ---------- */

export function PairSheet(): JSX.Element | null {
  const id = openPair.value;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!id) return;
    box.current?.scrollTo(0, 0);
    box.current?.focus();
    document.documentElement.classList.add('bk-lock');
    return () => document.documentElement.classList.remove('bk-lock');
  }, [id]);
  if (!id) return null;
  const [a, b] = id.split('+') as [WeaponId, WeaponId];
  const p = pairOf(a, b);
  const close = (): void => { openPair.value = null; };
  return (
    <div class="bk-modal" role="dialog" aria-modal="true" aria-label={`${wname(a)} + ${wname(b)}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class="bk-sheet" ref={box} tabIndex={-1}>
        <div class="bk-sheet-bar">
          <p class="bk-sheet-pair"><span class="bk-wn t-p">{wname(a)}</span><span class="bk-plus">+</span><span class="bk-wn t-s">{wname(b)}</span></p>
          <button class="bk-sq" onClick={close} aria-label="Close"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg></button>
        </div>
        {p && !isPlaceholder(p) ? <PairBody p={p} /> : <div class="bk-sheet-body"><Pending>{wname(a)} + {wname(b)}{p ? ` (${p.name})` : ''} is not designed yet.</Pending></div>}
      </div>
    </div>
  );
}

function PairBody({ p }: { p: PairDef }): JSX.Element {
  const o = origin(p);
  const owner = ownerFor(p.id);
  const reverse = pairOf(p.secondary, p.primary);
  return (
    <div class="bk-sheet-body">
      <p class="bk-kicker">A {wname(p.primary)} tower with the {wname(p.secondary)} as its second weapon</p>
      <h2 class="bk-pname">{p.name}</h2>
      <p class="bk-porigin"><Chip tone={o === 'owner' ? 'owner' : o === 'new' ? 'new' : 'muted'}>{ORIGIN_WORDS[o]}</Chip></p>
      <LanePair p={p} />

      <h3 class="bk-treeh"><span class="bk-swatch" />In the owner's catalogue</h3>
      {owner.length ? (
        <ul class="bk-owner">
          {owner.map((s, i) => <li key={i}><b>{s.name ?? '(no name)'}</b> <span class="bk-small">({s.source})</span>: {s.effect}</li>)}
        </ul>
      ) : <p class="bk-small">The owner's catalogue does not list {wname(p.primary)} + {wname(p.secondary)}: this pairing is designed from scratch.</p>}

      <p class="bk-reverse">
        The other direction: {reverse ? <button class="bk-link-btn" onClick={() => { openPair.value = reverse.id as PairId; }}>{wname(p.secondary)} + {wname(p.primary)}: {reverse.name}</button> : <span>{wname(p.secondary)} + {wname(p.primary)} is not designed yet.</span>}
      </p>
    </div>
  );
}
