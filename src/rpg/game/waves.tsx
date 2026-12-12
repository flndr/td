// The wave bar above the tray and the wave panel in the dock (concept/docs/next/SCREENS.md, ui-1a to 1d; the owner:
// "the wave bar names the defence", the formation's name and question live in the panel). The bar: the next wave,
// its timer, the ONE defence that matters (word and mark), the enemies by mark and count, NEW with the newcomer's
// rule, tiers and modifiers; Call now as before. One tap on its text: the panel in the dock (the board keeps its
// size). Everything reads FightView.nextWave(); a field the generator does not give yet falls back to the groups.
import type { JSX } from 'preact';
import type { DefenceWord, EnemyId, ModifierId } from '../contract';
import type { WavePreview } from '../sim';
import { IcCross } from './common';
import { EnemyMark, FMark, WORD_CLASS, WORD_LABEL, WORD_MEANS, archOfKind, enemyDef, foeName } from './foes';
import { bump, rev, run, wavePanel } from './store';

interface Group { id: EnemyId; count: number; tiered: number; tier: 'enhanced' | 'elite' | 'champion' | null; mods: readonly ModifierId[] }

/** The wave's groups: the generator's lines, else today's groups by kind. */
export function groupsOf(p: WavePreview): Group[] {
  if (p.lines && p.lines.length) {
    return p.lines.map((l) => {
      const tiered = (l.enhanced ?? 0) + (l.elite ?? 0) + (l.champion ?? 0);
      const tier = l.champion ? 'champion' : l.elite ? 'elite' : l.enhanced ? 'enhanced' : null;
      return { id: l.id, count: l.count, tiered, tier, mods: l.mods ?? [] };
    });
  }
  const by = new Map<EnemyId, Group>();
  for (const g of p.groups) {
    const id = archOfKind(g.kind);
    const was = by.get(id);
    if (was) was.count += g.count; else by.set(id, { id, count: g.count, tiered: 0, tier: null, mods: [] });
  }
  return [...by.values()];
}
/** Counts as the wave bar says them: exact under 20, then about (to 5, then to 10). */
export const roughly = (n: number): string => (n < 20 ? String(n) : `~${n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10}`);

function Key({ word }: { word: DefenceWord }): JSX.Element {
  return <em class={`rg-wv-key is-${WORD_CLASS[word]}`}><FMark set="word" id={word} size={12} />{WORD_LABEL[word]}</em>;
}

/** The bar's text column, one button (a tap opens the panel). */
export function WaveText({ p, timer }: { p: WavePreview; timer: string }): JSX.Element {
  const gs = groupsOf(p);
  const boss = p.boss ?? null;
  const fresh = p.isNew ?? null;
  const freshGroup = fresh ? gs.find((g) => g.id === fresh) : null;
  // the row: the boss, then up to four groups by size, then a gold chip for tiers with their modifiers
  const plain = gs.filter((g) => g.id !== fresh).sort((a, b) => b.count - a.count);
  const tiers = gs.filter((g) => g.tiered > 0);
  const shown = plain.slice(0, fresh ? 1 : boss ? 2 : 3);
  const more = plain.length - shown.length;
  const label = `Next: wave ${p.wave}${p.word ? `, ${WORD_LABEL[p.word]}` : ''}: ${gs.map((g) => `${g.count} ${foeName(g.id, g.count !== 1)}`).join(', ')}. Tap for the whole wave.`;
  return (
    <button type="button" class="rg-wv" aria-label={label} onClick={() => { wavePanel.value = p.wave; bump(); }}>
      <span class="rg-wv-top"><b>Next: wave {p.wave}{timer}</b>{p.word && <Key word={p.word} />}</span>
      <span class="rg-wv-row">
        {boss && <span class="rg-wv-g is-boss"><EnemyMark id={boss} />{foeName(boss)}</span>}
        {fresh && (
          // the newcomer by name; its rule is the panel's first line (one tap), whole, never cut
          <span class="rg-wv-g is-new"><EnemyMark id={fresh} />{freshGroup ? `${roughly(freshGroup.count)} ` : ''}{foeName(fresh, (freshGroup?.count ?? 2) !== 1)}</span>
        )}
        {shown.map((g) => <span key={g.id} class="rg-wv-g"><EnemyMark id={g.id} />{roughly(g.count)}</span>)}
        {!fresh && tiers.slice(0, 1).map((g) => (
          <span key={`t${g.id}`} class="rg-wv-g is-elite"><FMark set="tier" id={g.tier!} size={12} /><EnemyMark id={g.id} />{g.tiered}{g.mods.slice(0, 2).map((m) => <FMark key={m} set="mod" id={m} size={13} />)}</span>
        ))}
        {!fresh && more > 0 && <span class="rg-wv-more">+{more}</span>}
      </span>
    </button>
  );
}

/** The whole wave in the dock: its formation and question, the defence and what it means, every group. */
export function WavePanel(): JSX.Element | null {
  void rev.value;
  const f = run?.fight;
  if (!f) return null;
  const p = f.nextWave();
  // it closes by itself once that wave is on its way
  if (wavePanel.value !== null && p.wave !== wavePanel.value) { queueMicrotask(() => { wavePanel.value = null; bump(); }); return null; }
  const gs = groupsOf(p).sort((a, b) => b.count - a.count);
  const boss = p.boss ?? null;
  const close = () => { wavePanel.value = null; bump(); };
  const means = p.isNew ? (p.newRule ?? enemyDef(p.isNew)?.rule ?? '') : p.word ? WORD_MEANS[p.word] : '';
  return (
    <section class="rg-wp" aria-label={`Wave ${p.wave}`}>
      <div class="rg-wp-head">
        <div class="rg-wp-t">
          <b><span>Wave {p.wave}{p.formation ? ` · ${p.formation}` : ''}</span>{p.word && <Key word={p.word} />}</b>
          {p.isNew ? <em class="is-new">{means}</em> : <>{p.question && <em>{p.question}</em>}{means && <em>{means}</em>}</>}
        </div>
        <button type="button" class="rg-icon" aria-label="Close" onClick={close}><IcCross /></button>
      </div>
      <div class="rg-wp-row">
        {boss && (
          <div class="rg-wp-g is-boss"><span><EnemyMark id={boss} size={16} />{foeName(boss)}</span><em>{enemyDef(boss)?.rule ? 'Boss · see its bar' : 'Boss'}</em></div>
        )}
        {gs.map((g) => (
          <div key={g.id} class={`rg-wp-g${g.tiered ? ' is-elite' : ''}${p.isNew === g.id ? ' is-new' : ''}`}>
            <span>{g.tier && <FMark set="tier" id={g.tier} size={12} />}<EnemyMark id={g.id} size={16} />{roughly(g.count)}</span>
            <em>{g.mods.length > 0 && <span class="rg-wp-mods">{g.mods.slice(0, 3).map((m) => <FMark key={m} set="mod" id={m} size={12} />)}</span>}{foeName(g.id, g.count !== 1)}{p.isNew === g.id ? ' · new' : ''}</em>
          </div>
        ))}
      </div>
    </section>
  );
}
