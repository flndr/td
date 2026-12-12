// The tower screens (the tower page and the Build screen: src/rpg/ui/host.tsx), full screen over the board, for
// one tower, with the game's host: every purchase goes through the fight's own commands.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import type { NodeId, TowerBuild } from '../contract';
import { RULES } from '../data';
import { elementChangeBlocked, node as nodeDef } from '../model';
import { wname } from './common';
import { ui } from './sound';
import { bump, cancelPlacing, markSpent, run, rev, saveRun, screensOpen, selected, syncPause } from './store';
import { TowerScreens, type CopySource, type TowerHost } from '../ui/host';

export type { TowerHost };

/** Opens the screens for a tower; pauses the fight unless the setting keeps it live. Placing ends. */
export function openScreens(tower: number, start: 'tower' | 'build' | 'element' = 'tower'): void {
  const r = run;
  if (!r) return;
  cancelPlacing();
  screensOpen.value = { tower, start };
  ui('open');
  syncPause();
  bump();
}
export function closeScreens(): void {
  const r = run;
  const s = screensOpen.value;
  screensOpen.value = null;
  ui('close');
  syncPause();
  if (s && r?.fight.tower(s.tower)) selected.value = s.tower;
  bump();
}

/** A form or a synergy (its own sound). */
export function isKeystone(id: NodeId): boolean { const k = nodeDef(id)?.kind; return k === 'keystone' || k === 'hybridKeystone'; }

const res = (r: { ok: boolean; reason?: string }): string | null => (r.ok ? null : r.reason ?? 'Not possible now.');

export function makeHost(id: number): TowerHost {
  const r = run!;
  const f = r.fight;
  let last: TowerBuild = f.tower(id)!.build;
  return {
    build: () => { void rev.value; const t = f.tower(id); if (t) last = t.build; return last; },
    xp: () => { void rev.value; const t = f.tower(id); return t && t.xpNext > 0 ? { now: Math.floor(t.xp), next: t.xpNext } : null; },
    buy: (node) => {
      const x = f.buy(id, node); bump();
      if (x.ok) { r.lastBought.set(id, node); markSpent(); ui(isKeystone(node) ? 'keystone' : 'buy'); } else ui('deny');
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
      r.lastBought.set(id, node); markSpent(); ui(isKeystone(node) ? 'keystone' : 'buy');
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
    reset: () => { const x = f.respec(id); bump(); if (x.ok) r.lastBought.delete(id); return res(x); },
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
    onClose: closeScreens,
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

export function ScreensOverlay(): JSX.Element | null {
  const s = screensOpen.value;
  const r = run;
  // one host per opened tower: the screens keep their state while it stays the same object
  const host = useMemo(() => (s && r ? makeHost(s.tower) : null), [s?.tower, r]);
  if (!s || !r || !host) return null;
  return (
    <div class="rg-screens" role="dialog" aria-label="Tower">
      <TowerScreens host={host} start={s.start} />
    </div>
  );
}
