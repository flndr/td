// Chapter 4: the thirty directional pairings. A 6 x 6 grid (rows: primary, columns: secondary), a plain list
// of all thirty, and a pairing's own page that opens over the book.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { PairDef, PairId, WeaponId } from '../../contract';
import { MECHS, RULES, WEAPON_IDS, codes, mechText, modText, nodeCost, ordered, pairOf, pairTree, wname } from '../derive';
import { ownerFor, ownerName, ownerNameElsewhere } from '../owner';
import { openPair } from '../state';
import { Chip, Mechanics, NodeCard, Pending, Requirements } from './common';
import { TreeDiagram } from './tree';

type Origin = 'owner' | 'owner-pair' | 'new';
export function origin(p: PairDef): Origin {
  if (ownerName(p.id, p.name)) return 'owner';
  return ownerFor(p.id).length ? 'owner-pair' : 'new';
}
const ORIGIN_WORDS: Record<Origin, string> = { owner: "owner's name", 'owner-pair': 'pair in owner\'s catalogue, new name', new: 'newly designed' };
const ORIGIN_SHORT: Record<Origin, string> = { owner: "owner's", 'owner-pair': 'owner pair', new: 'new' };

export function PairingsChapter(): JSX.Element {
  const all = WEAPON_IDS.flatMap((p) => WEAPON_IDS.filter((s) => s !== p).map((s) => ({ p, s, def: pairOf(p, s) })));
  const done = all.filter((x) => x.def).length;
  return (
    <section id="pairings" class="bk-chapter">
      <p class="bk-kicker">Chapter 4</p>
      <h2>The pairings</h2>
      <p>Rows are the tower's own weapon (<span class="bk-wn t-p">primary</span>), columns the mastery it takes on top (<span class="bk-wn t-s">secondary</span>). Read a cell as “a <b>row</b> tower that learned the <b>column</b>”: the row's attack carries the column's mechanic. So the cell in the Gunner row and Arc column and the cell in the Arc row and Gunner column are two different towers. {done} of 30 are designed.</p>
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

      <h3 id="pairings-list">All thirty, to read through</h3>
      {WEAPON_IDS.map((p) => (
        <div key={p} class="bk-plist">
          <h4 class="bk-plist-h"><span class="bk-wn t-p">{wname(p)}</span> as the primary</h4>
          <ul>
            {WEAPON_IDS.filter((s) => s !== p).map((s) => {
              const def = pairOf(p, s);
              if (!def) return <li key={s} class="bk-prow is-missing"><span class="bk-prow-w">{wname(p)} + <span class="bk-wn t-s">{wname(s)}</span></span><span class="bk-prow-n">not designed yet</span></li>;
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
        {p ? <PairBody p={p} /> : <div class="bk-sheet-body"><Pending>{wname(a)} + {wname(b)} is not designed yet.</Pending></div>}
      </div>
    </div>
  );
}

function PairBody({ p }: { p: PairDef }): JSX.Element {
  const t = pairTree(p);
  const code = codes(t.nodes);
  const keys = ordered(t.nodes.filter((n) => n.kind === 'hybridKeystone'));
  const hybrids = ordered(t.nodes.filter((n) => n.kind !== 'hybridKeystone'));
  const o = origin(p);
  const owner = ownerFor(p.id);
  const reverse = pairOf(p.secondary, p.primary);
  const hPts = hybrids.reduce((s, n) => s + nodeCost(n), 0);
  return (
    <div class="bk-sheet-body">
      <p class="bk-kicker">A {wname(p.primary)} tower with the {wname(p.secondary)} mastery</p>
      <h2 class="bk-pname">{p.name}</h2>
      <p class="bk-porigin"><Chip tone={o === 'owner' ? 'owner' : o === 'new' ? 'new' : 'muted'}>{ORIGIN_WORDS[o]}</Chip></p>
      <p class="bk-lead">{p.text}</p>
      <p class="bk-role"><span class="bk-lbl">Role</span>{p.role}</p>
      {p.bullets?.length ? <ul class="bk-checks">{p.bullets.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}

      <h3 class="bk-treeh t-s"><span class="bk-swatch" />At once, with the gateway</h3>
      <div class="bk-gate">
        <p class="bk-small">{RULES.gateway.cost} points, from level {RULES.gateway.level}.</p>
        <p>{p.gateway?.text}</p>
        {p.gateway?.mods?.length ? <p class="bk-nums"><span class="bk-lbl">Numbers</span>{p.gateway.mods.map(modText).join(' · ')}</p> : null}
        <Mechanics ids={p.gateway?.grants} mods={p.gateway?.mods} />
      </div>

      <h3 class="bk-treeh t-x"><span class="bk-swatch" />Hybrid nodes <span class="bk-h-n">{hybrids.length} · {hPts} points</span></h3>
      {hybrids.length ? hybrids.map((n) => <NodeCard key={n.id} n={n} code={code.get(n.id)} tone="x" />) : <Pending>No hybrid nodes yet.</Pending>}

      <h3 class="bk-treeh t-x"><span class="bk-swatch" />Hybrid keystones, side by side</h3>
      <p class="bk-small">A tower owns one of them. Each from level {RULES.hybridKeystoneLevel}.{keys.length > 1 ? ' Swipe to compare on a phone.' : ''}</p>
      {keys.length ? (
        <div class="bk-compare" role="region" aria-label="Hybrid keystones" tabIndex={0}>
          {keys.map((k) => {
            const own = ownerName(p.id, k.name) ?? ownerNameElsewhere(p.id, k.name);
            return (
              <article key={k.id} class="bk-kcard" id={`k-${k.id}`}>
                <p class="bk-kcard-n">{k.name}</p>
                <p class="bk-small">{nodeCost(k)} points{own ? <> · <Chip tone="owner">{own.pair === p.id ? "owner's name" : `owner's name for ${own.left} + ${own.right}`}</Chip></> : null}</p>
                <p>{k.ranks?.[0]?.text}</p>
                {k.grants?.map((g) => { const m = MECHS.get(g); return <p key={g} class="bk-mech"><b>{m?.name ?? g}</b>{m ? ` — ${mechText(m, k.ranks?.[0]?.mods)}` : ''}</p>; })}
                <div class={`bk-trade${k.tradeoff ? '' : ' is-missing'}`}><span class="bk-lbl">Trade-off</span><p>{k.tradeoff || 'None written.'}</p></div>
                <Requirements n={k} />
                {k.ranks?.[0]?.mods?.length ? <p class="bk-nums"><span class="bk-lbl">Numbers</span>{k.ranks[0].mods.map(modText).join(' · ')}</p> : null}
              </article>
            );
          })}
        </div>
      ) : <Pending>This pairing has no hybrid keystone yet.</Pending>}

      {t.nodes.length > 1 ? (
        <>
          <h3 class="bk-treeh t-x"><span class="bk-swatch" />The pairing's tree</h3>
          <TreeDiagram tree={t} tone="x" label={`${p.name} tree`} />
        </>
      ) : null}

      {p.mechanics?.length ? <><h3 class="bk-treeh t-x"><span class="bk-swatch" />Its mechanics</h3><Mechanics ids={p.mechanics.map((m) => m.id)} title="Declared by this pairing" /></> : null}

      <h3 class="bk-treeh"><span class="bk-swatch" />In the owner's catalogue</h3>
      {owner.length ? (
        <ul class="bk-owner">
          {owner.map((s, i) => <li key={i}><b>{s.name ?? '(no name)'}</b> <span class="bk-small">({s.source})</span> — {s.effect}</li>)}
        </ul>
      ) : <p class="bk-small">The owner's catalogue does not list {wname(p.primary)} + {wname(p.secondary)}: this pairing is designed from scratch.</p>}

      <p class="bk-reverse">
        The other direction: {reverse ? <button class="bk-link-btn" onClick={() => { openPair.value = reverse.id as PairId; }}>{wname(p.secondary)} + {wname(p.primary)}: {reverse.name}</button> : <span>{wname(p.secondary)} + {wname(p.primary)} is not designed yet.</span>}
      </p>
    </div>
  );
}
