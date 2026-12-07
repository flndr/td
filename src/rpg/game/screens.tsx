// The tower screens (tower page, trees, node sheet, mastery selection, synergies), full screen over the board,
// for one tower. The real ones are the prototype's, made into a component by their author:
// `TowerScreens` from src/rpg/ui/host.tsx. Until that file exists a plain stand-in behind the same host
// interface lists the buyable nodes and secondary masteries, so a run can be played through.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { NodeId, TowerBuild } from '../contract';
import { RULES } from '../data';
import { offer, secondaryOptions, sheet, treeNodes, treesOf } from '../model';
import { IcCross, IcStar, pathNameOf, wname } from './common';
import { ui } from './sound';
import { node as nodeDef } from '../model';
import { OfferView } from './offer';
import { bump, cancelPlacing, markSpent, quick, run, rev, screensOpen, selected, syncPause } from './store';
import type { CopySource, TowerHost } from '../ui/host';

export type { TowerHost };
type ScreensComp = (p: { host: TowerHost; start?: 'tower' | 'trees' }) => JSX.Element | null;
const mods = import.meta.glob('../ui/host.tsx', { eager: true }) as Record<string, { TowerScreens?: ScreensComp }>;
const Real: ScreensComp | null = Object.values(mods)[0]?.TowerScreens ?? null;
export const realScreens = Real !== null;

/** Opens the screens for a tower; pauses the fight unless the setting keeps it live. Placing ends, a sheet closes. */
export function openScreens(tower: number, start: 'tower' | 'trees' = 'tower'): void {
  const r = run;
  if (!r) return;
  cancelPlacing();
  quick.value = null;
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

/** A specialization or hybrid keystone (its own sound). */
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
      {Real ? <Real host={host} start={s.start} /> : <StandIn host={host} />}
    </div>
  );
}

/* ---------------------------------------------------------------- the stand-in */

function StandIn({ host }: { host: TowerHost }): JSX.Element {
  const b = host.build();
  const sh = sheet(b);
  const xp = host.xp();
  const [open, setOpen] = useState<NodeId | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const trees = treesOf(b);
  const nodes = trees.flatMap((t) => treeNodes(t)).filter((n) => n.kind !== 'gateway');
  const avail = nodes.filter((n) => offer(b, n.id).can);
  const owned = nodes.filter((n) => (b.ranks[n.id] ?? 0) > 0);
  const secs = !b.secondary && b.level >= RULES.gateway.level ? secondaryOptions(b) : [];
  return (
    <div class="rg-sc">
      <header class="rg-sc-head">
        <div><b>{host.name()}</b><span>Lv {b.level}{xp ? ` · ${xp.now} / ${xp.next} XP` : ''}</span></div>
        <span class="rg-pts"><IcStar size={14} /><b>{sh.pointsFree}</b></span>
        <button type="button" class="rg-icon" aria-label="Close" onClick={host.onClose}><IcCross /></button>
      </header>
      <div class="rg-sc-body">
        <p class="rg-fine">Stand-in for the tower screens (src/rpg/ui/host.tsx is not there yet).</p>
        {msg && <p class="rg-warn">{msg}</p>}
        {open ? (
          <div class="rg-sc-offer">
            <OfferView b={b} id={open} />
            <div class="rg-row">
              <button type="button" class="rg-btn" onClick={() => setOpen(null)}>Back</button>
              <button type="button" class="rg-btn rg-gold rg-grow" disabled={!offer(b, open).can}
                onClick={() => { const e = host.buy(open); setMsg(e); if (!e) setOpen(null); }}>Buy</button>
            </div>
          </div>
        ) : (
          <>
            {secs.length > 0 && <h3 class="rg-h3">Secondary mastery</h3>}
            {secs.map((o) => (
              <button key={o.weapon} type="button" class="rg-sc-node" disabled={!o.can}
                onClick={() => { const e = host.pickSecondary(o.weapon); setMsg(e); }}>
                <b>{wname(o.weapon)}{o.pair ? ` · ${o.pair.name}` : ''}</b>
                <span>{o.can ? (o.pair?.gateway.text ?? '') : o.blockers[0]}</span>
              </button>
            ))}
            <h3 class="rg-h3">Buyable now ({avail.length})</h3>
            {avail.map((n) => (
              <button key={n.id} type="button" class="rg-sc-node" onClick={() => setOpen(n.id)}>
                <b>{n.name} <em>{b.ranks[n.id] ?? 0}/{n.ranks.length}</em></b>
                <span>{n.path ? pathNameOf(n.id.split('/')[0] as never, n.path) ?? '' : ''} · {offer(b, n.id).text}</span>
              </button>
            ))}
            {owned.length > 0 && <h3 class="rg-h3">Owned</h3>}
            {owned.map((n) => <p key={n.id} class="rg-fine">{n.name} {b.ranks[n.id]}/{n.ranks.length}</p>)}
            {host.reset && <button type="button" class="rg-btn rg-wide" onClick={() => setMsg(host.reset!())}>Reset points</button>}
          </>
        )}
      </div>
    </div>
  );
}

