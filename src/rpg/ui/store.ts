// The PROTOTYPE page's state (rpg.html): one tower build and whether its screens are open. The screens
// themselves keep their own state per host (ctx.ts); this file only backs the prototype's host.
// Storage only through try/catch (the viewer may forbid it).
import { signal } from '@preact/signals';
import { WEAPON_IDS, type NodeId, type Offer, type TowerBuild, type WeaponId } from '../contract';
import { RULES } from '../data';
import { buy, clearElement, elementOptions, newBuild, offer, pickElement, pickSecondary, reset, secondaryOptions, setLevel, sheet } from '../model';
import type { TowerHost } from './host';

export const build = signal<TowerBuild | null>(null);
/** The tower screens are open over the roster. */
export const open = signal(false);
/** Bumped on every opening, so each opening mounts fresh screens. */
export const opening = signal(0);

// v3 since the lanes rebuild: a build of the old trees is not read
const KEY = 'td-rpg-proto-v3';

export function openTower(b: TowerBuild): void { build.value = b; opening.value++; open.value = true; save(); }
export function newTower(w: WeaponId): void { openTower(newBuild(w, 1)); }
export function reopen(): void { if (build.value) { opening.value++; open.value = true; save(); } }

function set(b: TowerBuild): void { build.value = b; save(); }
const cur = (): TowerBuild => build.value!;

/** Why the model said no, in the player's words. */
function why(o: Offer): string {
  return o.blockers[0] ?? (o.state === 'maxed' ? 'Already at its highest rank.' : 'Not possible right now.');
}

/** The prototype's host: the store's build, with free level control and Reset. */
export const protoHost: TowerHost = {
  build: () => cur(),
  xp: () => {
    const b = cur();
    return { now: b.xp, next: b.level >= RULES.levelCap ? 0 : RULES.xpToNext(b.level) };
  },
  buy(id: NodeId) {
    const b = cur();
    const next = buy(b, id);
    if (!next) return why(offer(b, id));
    set(next);
    return null;
  },
  pickSecondary(w: WeaponId) {
    const b = cur();
    const next = pickSecondary(b, w);
    if (next) { set(next); return null; }
    const o = secondaryOptions(b).find((x) => x.weapon === w);
    return o?.blockers[0] ?? (b.secondary ? 'This tower already has a secondary mastery.' : 'Not possible right now.');
  },
  reset: () => { set(reset(cur())); return null; },
  setLevel: (level: number) => {
    const b = cur();
    const next = setLevel(b, Math.max(1, Math.min(RULES.levelCap, Math.round(level))));
    if (next !== b && next.level !== b.level) set(next);
  },
  // the element: no waves on this page, so changing is always allowed
  element: {
    pick(el) {
      const b = cur();
      if (el === null) { set(clearElement(b)); return null; }
      const next = pickElement(b, el);
      if (next) { set(next); return null; }
      return elementOptions(b).find((o) => o.element === el)?.blockers[0] ?? 'Not possible right now.';
    },
    changeBlocked: () => null,
    waveRunning: () => false,
  },
  name: () => sheet(cur()).weapon.name,
  onClose: () => { open.value = false; save(); },
};

// ---------- storage ----------
export function save(): void {
  try { localStorage.setItem(KEY, JSON.stringify({ build: build.value, open: open.value })); } catch { /* this visit only */ }
}
export function load(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as { build?: TowerBuild | null; open?: boolean };
    const b = s.build;
    if (!b || !(WEAPON_IDS as readonly string[]).includes(b.weapon) || typeof b.level !== 'number' || typeof b.ranks !== 'object') return;
    sheet(b); // throws if the stored build no longer fits the data
    build.value = b;
    open.value = !!s.open;
  } catch { /* nothing stored, or out of date */ }
}
