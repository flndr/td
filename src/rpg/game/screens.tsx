// The tower's skills in a fight: the DRAWER above the tower's card (concept/docs/next/TOWER_UI.md 2.3 and 3), for
// the selected tower, with the game's host: every purchase goes through the fight's own commands. The fight goes on
// while it is open unless the setting says wait (store.ts choosingHolds). It follows the selection: another tower
// selected (a tap, Next) shows that tower on the tab that has something to do; no tower selected closes it.
// Behind "More": the full tower page (every stat, the damage meter, Copy build), full screen as before.
import type { JSX } from 'preact';
import { effect, signal, untracked } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import type { NodeId, TowerBuild } from '../contract';
import { RULES } from '../data';
import { elementChangeBlocked, node as nodeDef } from '../model';
import { wname } from './common';
import { ui } from './sound';
import { goldLane, nextTower, towerNeeds, type SkillTab } from './needs';
import { bump, cancelPlacing, markSpent, noteBought, run, rev, saveRun, say, screensOpen, selected, syncPause } from './store';
import { TowerScreens, type CopySource, type TowerHost } from '../ui/host';
import { Skills, type SkillsTab } from '../ui/skills';

export type { TowerHost };

/** Where the drawer opens: a tab, "More", or 'auto' (the tab with something to do: towerNeeds(t).tab). The old
 *  values still work: 'tower' is More, 'build' is auto, 'element' is the Element tab. */
export type SkillsStart = SkillTab | 'more' | 'auto' | 'tower' | 'build' | 'element';

/** The tab the drawer shows now (read only outside this file). */
export const skillsTab = signal<SkillsTab>('lanes');
/** The full tower page behind "More" (full screen), for this tower, or null. */
const fullPage = signal<number | null>(null);
/** CARD's "All nine": a body shown in the drawer's frame instead of the tabs, for this tower. */
const aimBody = signal<{ tower: number; body: () => JSX.Element } | null>(null);

function autoTab(tower: number): SkillTab {
  const t = run?.fight.tower(tower);
  return t ? towerNeeds(t).tab : 'lanes';
}
function tabOf(tower: number, start: SkillsStart): SkillsTab {
  if (start === 'tower' || start === 'more') return 'more';
  if (start === 'auto' || start === 'build') return autoTab(tower);
  return start;
}

/** Opens the drawer for a tower on a tab (default: the one with something to do). Placing ends; the tower is
 *  selected; the fight waits only when the setting says so. */
export function openScreens(tower: number, start: SkillsStart = 'auto'): void {
  const r = run;
  if (!r || !r.fight.tower(tower)) return;
  cancelPlacing();
  aimBody.value = null;
  skillsTab.value = tabOf(tower, start);
  const was = screensOpen.value;
  screensOpen.value = { tower, start: 'build' };
  if (selected.value !== tower) selected.value = tower;
  if (!was) ui('open');
  syncPause();
  bump();
}
/** Closes the drawer (and the full page behind More); the tower stays selected. */
export function closeScreens(): void {
  const was = screensOpen.value;
  screensOpen.value = null;
  fullPage.value = null;
  aimBody.value = null;
  if (was) ui('close');
  syncPause();
  bump();
}
/** The card's Skills button: opens the drawer on what is ready, or closes it when it is open for this tower. */
export function toggleScreens(tower: number): void {
  if (screensOpen.value?.tower === tower && !aimBody.value) closeScreens();
  else openScreens(tower, 'auto');
}
/** Shows `body` in the drawer's frame (title "Aim", a back button) for this tower: the card's "All nine". The
 *  body sets the mode and calls closeScreens(). */
export function drawerAim(tower: number, body: () => JSX.Element): void {
  if (!run?.fight.tower(tower)) return;
  if (screensOpen.value?.tower !== tower) openScreens(tower, 'auto');
  aimBody.value = { tower, body };
  bump();
}

// the drawer follows the selection
effect(() => {
  const s = selected.value;
  untracked(() => {
    const o = screensOpen.value;
    if (!o) return;
    if (s === null) { closeScreens(); return; }
    if (s !== o.tower) {
      aimBody.value = null;
      fullPage.value = null;
      skillsTab.value = autoTab(s);
      screensOpen.value = { tower: s, start: 'build' };
    }
  });
});

/** A form or a synergy (its own sound). */
export function isKeystone(id: NodeId): boolean { const k = nodeDef(id)?.kind; return k === 'keystone' || k === 'hybridKeystone'; }

const res = (r: { ok: boolean; reason?: string }): string | null => (r.ok ? null : r.reason ?? 'Not possible now.');

export function makeHost(id: number, onClose: () => void = closeScreens): TowerHost {
  const r = run!;
  const f = r.fight;
  let last: TowerBuild = f.tower(id)!.build;
  return {
    build: () => { void rev.value; const t = f.tower(id); if (t) last = t.build; return last; },
    xp: () => { void rev.value; const t = f.tower(id); return t && t.xpNext > 0 ? { now: Math.floor(t.xp), next: t.xpNext } : null; },
    buy: (node) => {
      const x = f.buy(id, node); bump();
      if (x.ok) { noteBought(id, node); markSpent(); ui(isKeystone(node) ? 'keystone' : 'buy'); } else ui('deny');
      return res(x);
    },
    // several ranks of one node: the fight's buy once per rank, stopping at the first refusal (what could be
    // bought stays bought: null, as the screens expect); one sound for the whole purchase
    buyMany: (node, ranks) => {
      let got = 0, why: string | null = null;
      for (let i = 0; i < ranks; i++) {
        const x = f.buy(id, node);
        if (!x.ok) { why = res(x); break; }
        got++;
      }
      bump();
      if (got === 0) { ui('deny'); return why ?? 'Not possible now.'; }
      noteBought(id, node); markSpent(); ui(isKeystone(node) ? 'keystone' : 'buy');
      return null;
    },
    // gold buys levels through the fight's own train command; read during render (rev), fresh each time
    train: () => {
      void rev.value;
      const t = f.tower(id);
      if (!t || f.over) return null;
      const q1 = f.trainQuote(id, 1);
      const qm = f.trainQuote(id, 'max');
      if (t.level >= RULES.levelCap) return null; // the highest level: nothing to train
      const levels = qm.levels;
      const pay = (n: number | 'max'): string | null => {
        const x = f.train(id, n); bump();
        if (!x.ok) { ui('deny'); return res(x); }
        ui('buy');
        return null;
      };
      return {
        gold: Math.floor(f.gold), cost: q1.cost, levels, costAll: levels > 0 ? qm.cost : 0,
        one: () => pay(1),
        all: () => (levels > 0 ? pay('max') : qm.reason || 'Not enough gold.'),
      };
    },
    pickSecondary: (s) => { const x = f.pickSecondary(id, s); bump(); ui(x.ok ? 'secondary' : 'deny'); return res(x); },
    reset: () => { const x = f.respec(id); bump(); if (x.ok) { r.lastBought.delete(id); r.lastLane.delete(id); } return res(x); },
    setLevel: null,
    // the player's other towers of this weapon, to copy a build from (src/rpg/ui/copy.ts plans it, the commands
    // above carry it out)
    copySources: () => copySources(id),
    copied: (from) => { const t = f.tower(id); if (t) r.copyLead.set(t.weapon, from); },
    // what the tower has really dealt, by primary / secondary / keystone (the fight's damage meter)
    meter: () => { void rev.value; return f.tower(id)?.meter ?? null; },
    // the element: the fight's own commands (the first element and its points at any time; changing or removing it
    // between waves only: the fight refuses with code 'wave' and the reason)
    element: {
      pick: (el) => {
        if (!f.pickElement) return 'Elements are not available in this fight.';
        const x = f.pickElement(id, el); bump();
        if (x.ok) { markSpent(); ui(el ? 'keystone' : 'buy'); saveRun(); } else ui('deny');
        return res(x);
      },
      changeBlocked: () => { void rev.value; const t = f.tower(id); return t ? elementChangeBlocked(t.build, !!f.waveRunning) : null; },
      waveRunning: () => { void rev.value; return !!f.waveRunning; },
    },
    name: () => { const t = f.tower(id); return t ? `${wname(t.weapon)}${t.sheet.spec ? ' · ' + t.sheet.spec.keystoneName : ''}` : 'Tower'; },
    onClose,
  };
}

/** The other towers with the same weapon as tower `id`, strongest first, named by weapon and place in the
 *  order they were built ("Gunner 2"). */
export function copySources(id: number): CopySource[] {
  void rev.value;
  const f = run?.fight;
  const me = f?.tower(id);
  if (!f || !me) return [];
  const same = f.towers.filter((t) => t.weapon === me.weapon);
  return same
    .map((t, i) => ({ t, label: `${wname(t.weapon)} ${i + 1}` }))
    .filter(({ t }) => t.id !== id)
    .sort((a, b) => b.t.level - a.t.level || b.t.spent - a.t.spent)
    .map(({ t, label }) => ({ key: t.id, label, build: t.build }));
}

const sayLine = (text: string, bad: boolean): void => say(text, bad ? 'bad' : 'info');

/** The drawer (mounted by overlays.tsx in Top), and the full page behind More when it is open. */
export function ScreensOverlay(): JSX.Element | null {
  const s = screensOpen.value;
  const r = run;
  const id = s && r?.fight.tower(s.tower) ? s.tower : null;
  // one host per tower: the drawer keeps its state while it stays the same object
  const host = useMemo(() => (id !== null && r ? makeHost(id) : null), [id, r]);
  const page = fullPage.value;
  const pageHost = useMemo(() => (page !== null && r?.fight.tower(page) ? makeHost(page, () => { fullPage.value = null; bump(); }) : null), [page, r]);
  if (!r || id === null || !host) return null;
  const a = aimBody.value && aimBody.value.tower === id ? aimBody.value : null;
  return (
    <>
      <Skills key={id} host={host} tab={skillsTab}
        goldLane={() => { void rev.value; const t = r.fight.tower(id); return t ? goldLane(t, r.lastLane.get(id)) : null; }}
        hasNext={() => { void rev.value; return nextTower(r.fight, id) !== null; }}
        onFull={() => { fullPage.value = id; bump(); }}
        say={sayLine}
        aim={a ? { title: 'Aim', body: a.body, back: () => { aimBody.value = null; bump(); } } : null} />
      {pageHost && (
        <div class="rg-screens" role="dialog" aria-label="Tower">
          <TowerScreens host={pageHost} start="tower" />
        </div>
      )}
    </>
  );
}
