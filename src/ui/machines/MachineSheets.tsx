// Machine mode: the sheets over the board (one at a time; the game stands still while one is open):
// the builds a machine can follow (the design's example builds, the player's saved builds, the build copied
// from another machine, a pasted code), the pick of one ITEM out of three (what the perk pick became), the
// step after a pick (fit it now or keep it), the stash, and the banner when the world enters a new age.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import * as M from './store';
import * as S from '../store';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { ITEM_RULES } from '../../mastery/data/items';
import { MAX_BUILD_NAME } from '../../save';
import { ItemMark, Lane, RARITY_COLOUR, RARITY_WORD } from './parts';
import { laneTitle } from './logic';
import type { ItemDef } from '../../mastery/contract';

const Close = ({ onClick, label = 'Close' }: { onClick: () => void; label?: string }): JSX.Element => (
  <button class="ag-btn ag-sq ag-plain" aria-label={label} onClick={onClick}>
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
  </button>
);
const Star = ({ on }: { on: boolean }): JSX.Element => (
  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5L12.2 7.6L17.7 8.1L13.5 11.7L14.8 17.1L10 14.2L5.2 17.1L6.5 11.7L2.3 8.1L7.8 7.6Z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" /></svg>
);

// ---------- builds ----------
function BuildsSheet({ sh }: { sh: Extract<M.MSheet, { kind: 'builds' }> }): JSX.Element {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const forMachine = sh.machineId > 0;
  const groups: { title: string; kind: M.BuildRow['kind'] }[] = [
    { title: 'COPIED FROM A MACHINE', kind: 'copied' }, { title: 'YOUR BUILDS', kind: 'saved' }, { title: 'EXAMPLE BUILDS', kind: 'preset' },
  ];
  return (
    <div class="ov ms-ov" role="dialog" aria-label={forMachine ? `Builds for ${sh.machineName}` : 'The build new machines follow'}>
      <section class="ms">
        <header class="ms-head">
          <span class="ms-title">
            <span class="ag-lbl">{forMachine ? 'FOLLOW A BUILD' : 'NEW MACHINES FOLLOW'}</span>
            <span class="ms-h">{forMachine ? sh.machineName : 'Choose the default build'}</span>
          </span>
          <Close onClick={() => M.act().closeSheet()} />
        </header>
        <p class="ms-sub">
          {forMachine
            ? <>A machine that follows a build buys its next node by itself whenever it gains a point: levelling is one tap. {sh.following ? <>It follows <b>{sh.following}</b>.</> : 'It follows none.'}</>
            : <>Every machine you place starts on this build and installs its first node at once. The star marks it.{sh.rows.some((r) => r.starter) && <> Until you choose one, new machines follow the starter build, <b>{sh.rows.find((r) => r.starter)!.name}</b>.</>}</>}
        </p>
        {(sh.note || sh.error) && <p class={'ms-note' + (sh.error ? ' err' : '')} role="status">{sh.error || sh.note}</p>}
        <div class="ms-body sheet-scroll">
          {forMachine && sh.following && (
            <button class="ag-btn ag-later ms-wide" onClick={() => M.act().stopFollowing()}>Stop following {sh.following}</button>
          )}
          {!forMachine && (
            <button class="ag-btn ag-later ms-wide" onClick={() => M.act().stopFollowing()}>Place machines empty (no build)</button>
          )}
          {groups.map((g) => {
            const rows = sh.rows.map((r, i) => ({ r, i })).filter((x) => x.r.kind === g.kind);
            if (!rows.length) return null;
            return (
              <div class="ms-group" key={g.kind}>
                <span class="ag-lbl">{g.title}</span>
                {rows.map(({ r, i }) => (
                  <div class={'ms-build' + (r.following ? ' on' : '')} key={g.kind + i}>
                    <button class="ms-build-main" aria-label={`${forMachine ? 'Follow' : 'Make default'} ${r.name}: ${r.lanes.map(laneTitle).join(' and ')}, ${r.nodes.length} nodes, ${r.cost} points`}
                      disabled={!forMachine && !r.ref}
                      onClick={() => M.act().followPlan(r.ref, i)}>
                      <span class="ms-build-top">
                        <span class="ms-build-lanes">{r.lanes.map((l) => <Lane key={l} id={l} size={16} />)}</span>
                        <b class="ms-build-n">{r.name}</b>
                        {r.following && <span class="ms-tag">following</span>}
                        {r.isDefault && <span class="ms-tag gold">default</span>}
                        {r.starter && !r.isDefault && <span class="ms-tag">starter</span>}
                      </span>
                      <span class="ms-build-l">
                        {r.lanes.map(laneTitle).join(' + ') || 'No mastery'} · {r.nodes.length} nodes · {r.cost} points
                        {forMachine && r.left < r.nodes.length && <> · {r.left} left for this machine</>}
                      </span>
                      {r.story && <span class="ms-build-s">{r.story}</span>}
                    </button>
                    <span class="ms-build-acts">
                      {r.ref && (
                        <button class={'ag-btn ag-sq ms-star' + (r.isDefault ? ' on' : '')} aria-pressed={r.isDefault}
                          aria-label={r.isDefault ? `${r.name} is the build of every new machine. Tap to stop that` : `Give ${r.name} to every new machine`}
                          onClick={() => M.act().setDefault(r.ref)}><Star on={r.isDefault} /></button>
                      )}
                      {r.kind === 'saved' && (
                        <button class="ag-btn ag-sq ag-plain ms-del" aria-label={`Delete the saved build ${r.name}`} onClick={() => M.act().deleteBuild(r.ref)}>
                          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 6H15.5M8 6V3.5H12V6M6 6L6.8 17H13.2L14 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
                        </button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            );
          })}
          <div class="ms-group">
            <span class="ag-lbl">PASTE A BUILD CODE</span>
            <div class="ms-form">
              <input class="ms-input" type="text" inputMode="text" autocomplete="off" autocapitalize="off" spellcheck={false} placeholder="AOM1…" value={code}
                aria-label="Build code" onInput={(e) => setCode((e.currentTarget as HTMLInputElement).value)} />
              <button class="ag-btn ms-go" disabled={!code.trim()} onClick={() => M.act().pasteCode(code)}>{forMachine ? 'Follow' : 'Paste'}</button>
            </div>
          </div>
          {forMachine && sh.canSave && (
            <div class="ms-group">
              <span class="ag-lbl">SAVE THIS MACHINE'S BUILD</span>
              <div class="ms-form">
                <input class="ms-input" type="text" autocomplete="off" spellcheck={false} maxLength={MAX_BUILD_NAME} placeholder="Name it" value={name}
                  aria-label="Name for the build" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
                <button class="ag-btn ms-go" disabled={!name.trim()} onClick={() => { M.act().saveBuild(name); setName(''); }}>Save</button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ---------- items ----------
function fitsLine(d: ItemDef): string {
  if (d.kind === 'use') return 'Used once from the stash';
  return d.mastery ? `Fits a machine that runs ${laneTitle(d.mastery)}` : 'Fits any machine';
}
function ItemCard({ d, onClick, delay }: { d: ItemDef; onClick: () => void; delay: number }): JSX.Element {
  const rc = RARITY_COLOUR[d.rarity] ?? RARITY_COLOUR.common;
  return (
    <button class="perk-card item-card" style={`--rc:${rc};animation-delay:${delay}ms`}
      aria-label={`${d.name}, ${RARITY_WORD[d.rarity] ?? d.rarity} item. ${d.line} ${fitsLine(d)}.`} onClick={onClick}>
      <span class="pc-top">
        <span class="pc-rar">{(RARITY_WORD[d.rarity] ?? d.rarity).toUpperCase()} ITEM</span>
        <span class="pc-own">{fitsLine(d).toUpperCase()}</span>
      </span>
      <span class="item-name"><ItemMark rarity={d.rarity} size={22} /><span class="pc-name">{d.name}</span></span>
      <span class="pc-desc">{d.line}</span>
    </button>
  );
}
function ItemsSheet({ sh }: { sh: Extract<M.MSheet, { kind: 'items' }> }): JSX.Element {
  // the PLAYER's level (the board is full of machine levels): said so in the heading
  const title = sh.epic ? 'EPIC ITEM' : `PLAYER LEVEL ${sh.level}`;
  return (
    <div class="ov ov-perk item-ov" role="dialog" aria-label={sh.epic ? 'Epic item: choose one' : `You reached player level ${sh.level}: choose an item`}>
      <div class="perk-head">
        <span class={'perk-lv' + (sh.epic ? ' epic' : ' player')}>{title}</span>
        <span class="perk-sub">Choose one item{sh.more > 0 ? ` · ${sh.more} more after this` : ''}</span>
        {sh.more > 0 && !sh.intro && <span class="perk-intro pick-flow">One tap a pick: the next three come up at once.</span>}
        {!sh.last && <span class="perk-intro">{sh.intro
          ? 'It goes into your stash; fit it to a machine and it works for that machine. Picks wait under the ✦ badge and never expire: this first one opened by itself.'
          : 'It goes into your stash. Fitted to a machine, it works for that machine only.'}</span>}
      </div>
      {/* While more picks wait, the next three cards come up at once; the item just taken stays in reach here. */}
      {sh.last && (
        <div class="pick-last" role="status" style={{ '--rc': RARITY_COLOUR[sh.last.item.rarity] }}>
          <ItemMark rarity={sh.last.item.rarity} size={20} />
          <span class="pick-last-t"><b>{sh.last.item.name}</b> is in your stash{sh.last.canFit === 0 ? ': no machine has a free slot for it now' : ''}</span>
          {sh.last.canFit > 0 && <button class="ag-btn pick-last-fit" onClick={() => M.act().fitNow(sh.last!.item.id)}>Fit it now</button>}
        </div>
      )}
      <div class="perk-cards" key={sh.key}>
        {sh.cards.map((d, i) => <ItemCard key={d.id} d={d} delay={i * 60} onClick={() => M.act().pickItem(d.id)} />)}
      </div>
      <button class="btn mid perk-later" onClick={() => M.act().laterItems()}>
        {sh.epic ? 'LATER · IT WAITS UNDER ✦' : S.saveData.value.autoPerks ? 'LATER · AFTER THE NEXT WAVE' : sh.more > 0 ? `LATER · ${sh.more + 1} WAIT UNDER ✦` : 'LATER · IT WAITS UNDER ✦'}
      </button>
    </div>
  );
}
function PickedSheet({ sh }: { sh: Extract<M.MSheet, { kind: 'picked' }> }): JSX.Element {
  const d = sh.item;
  return (
    <div class="ov ov-perk item-ov" role="dialog" aria-label={`${d.name} is in your stash`}>
      <div class="perk-head">
        <span class="perk-sub">IN YOUR STASH</span>
        <span class="item-name big" style={{ '--rc': RARITY_COLOUR[d.rarity] }}><ItemMark rarity={d.rarity} size={30} /><span class="pc-name">{d.name}</span></span>
        <span class="perk-intro">{d.line}</span>
      </div>
      <div class="picked-btns" key={sh.key}>
        <button class="btn big primary" disabled={sh.canFit === 0} onClick={() => M.act().fitNow(d.id)}>
          FIT TO A MACHINE NOW
        </button>
        <span class="picked-note">{sh.canFit === 0
          ? 'No machine has a free slot for it now: it waits in the stash.'
          : `Tap a machine on the board and see what it changes there before you confirm. ${sh.canFit} ${sh.canFit === 1 ? 'machine has' : 'machines have'} a free slot.`}</span>
        <button class="btn mid perk-later" onClick={() => M.act().keepItem()}>
          KEEP IT IN THE STASH{sh.more > 0 ? ` · ${sh.more} MORE TO CHOOSE` : ''}
        </button>
      </div>
    </div>
  );
}
function StashSheet({ sh }: { sh: Extract<M.MSheet, { kind: 'stash' }> }): JSX.Element {
  const panel = M.sel.value;
  const here = sh.forMachine > 0 && panel && panel.id === sh.forMachine ? panel : null;
  return (
    <div class="ov ms-ov" role="dialog" aria-label="Stash">
      <section class="ms">
        <header class="ms-head">
          <span class="ms-title">
            <span class="ag-lbl">{here ? `ITEMS OF ${here.name.toUpperCase()}` : 'STASH'}</span>
            <span class="ms-h">{sh.rows.length ? `${sh.rows.reduce((n, r) => n + r.count, 0)} in the stash` : 'The stash is empty'}</span>
          </span>
          <Close onClick={() => M.act().closeSheet()} />
        </header>
        <p class="ms-sub">An item works for the one machine it is fitted to. A machine gains slots at levels {ITEM_RULES.slotsAtLevel.join(', ')}; taking an item off stops its weapons for {ITEM_RULES.unfitPause} s.</p>
        <div class="ms-body sheet-scroll">
          {here && (
            <div class="ms-group">
              <span class="ag-lbl">FITTED HERE · {here.slots.filter((s) => s.id).length} OF {here.slots.length} SLOTS</span>
              {here.slots.map((s, i) => (
                <div class={'ms-item' + (s.id ? '' : ' empty')} key={i} style={{ '--rc': RARITY_COLOUR[s.rarity] ?? 'var(--ag-muted)' }}>
                  <ItemMark rarity={s.rarity} empty={!s.id} size={22} />
                  <span class="ms-item-t"><b>{s.id ? s.name : `Slot ${i + 1}: free`}</b>{s.id && <span>{s.line}</span>}</span>
                  {s.id && <button class="ag-btn ms-go" onClick={() => M.act().takeOff(i)}>Take off</button>}
                </div>
              ))}
            </div>
          )}
          <div class="ms-group">
            <span class="ag-lbl">IN THE STASH</span>
            {sh.rows.length === 0 && <p class="ms-empty">Nothing waits here. Every level you gain offers a new item; the first machine to reach level 10, 20, … 60 brings an epic one.</p>}
            {sh.rows.map((r) => (
              <div class="ms-item" key={r.item.id} style={{ '--rc': RARITY_COLOUR[r.item.rarity] }}>
                <ItemMark rarity={r.item.rarity} size={22} />
                <span class="ms-item-t">
                  <b>{r.item.name}{r.count > 1 ? ` ×${r.count}` : ''}</b>
                  <span>{r.item.line}</span>
                  <span class="mut">{fitsLine(r.item)}{r.item.kind === 'fit' && r.fits === 0 ? (here ? ' · does not fit here now' : ' · no free slot on the board') : ''}</span>
                </span>
                {r.item.kind === 'use'
                  ? <button class="ag-btn ms-go" onClick={() => M.act().useItem(r.item.id)}>Use</button>
                  : <button class="ag-btn ms-go" disabled={r.fits === 0} onClick={() => M.act().fitNow(r.item.id, here ? here.id : undefined)}>Fit</button>}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export function MachineSheetLayer(): JSX.Element | null {
  const sh = M.sheet.value;
  if (!sh) return null;
  if (sh.kind === 'builds') return <BuildsSheet key={sh.key} sh={sh} />;
  if (sh.kind === 'items') return <ItemsSheet sh={sh} />;
  if (sh.kind === 'picked') return <PickedSheet sh={sh} />;
  return <StashSheet key={sh.key} sh={sh} />;
}

// ---------- the world enters a new age ----------
export function AgeBanner(): JSX.Element | null {
  const b = M.ageBanner.value;
  if (!b) return null;
  const ages = MASTERY_RULES.worldAges;
  const a = ages[Math.max(0, Math.min(ages.length - 1, b.age))];
  return (
    <div class="ov ov-banner" key={b.key}>
      <section class="ag-banner world" role="alertdialog" aria-label={`The world has entered the ${a.name}`}>
        <div class="ag-banner-top">
          <span class="ag-lbl">{b.defeated ? `${b.defeated.toUpperCase()} ${b.broke ? 'BROKE THROUGH' : 'DEFEATED'} · ` : ''}THE WORLD HAS ENTERED</span>
          <Close onClick={() => M.act().closeAgeBanner(false)} />
        </div>
        <h2 class="ag-banner-h">the {a.name}</h2>
        <span class="mh-pips lg" aria-hidden="true">{ages.map((_, i) => <i key={i} class={i <= b.age ? 'on' : ''} />)}</span>
        <ul class="ag-banner-list">
          {b.lines.map((c, i) => <li key={i}>{c}</li>)}
        </ul>
        {b.spendable > 0 && (
          <button class="ag-btn ag-primary ag-banner-go" onClick={() => M.act().closeAgeBanner(true)}>Spend the points along every build</button>
        )}
        <button class={'ag-btn ag-banner-go ' + (b.spendable > 0 ? 'ag-later' : 'ag-primary')} onClick={() => M.act().closeAgeBanner(false)}>Continue</button>
      </section>
    </div>
  );
}

/** On the board while an item is being fitted: a mark on every machine that can take it. */
export function FitMarks(): JSX.Element | null {
  const f = M.fit.value;
  if (!f) return null;
  return (
    <>
      {f.marks.map((m) => (
        <i key={m.id} class={'fit-mark' + (f.target?.id === m.id ? ' on' : '')} aria-hidden="true"
          style={{ left: `${m.x}px`, top: `${m.y}px`, width: `${f.tile}px`, height: `${f.tile}px` }} />
      ))}
    </>
  );
}
