// Machine mode: a machine's full-screen page, opened from its panel (TREE, SHEET) and by a double tap on the
// machine: the mastery tree, the character sheet, its items, the combinations and all lanes.
//
// The page itself is NOT built here. It is the one component of the tree's author, `MachineScreen` of
// src/mastery/embed.tsx (the published preview's look and behaviour: the three-lane tree with its mastery
// picker, the node window with the sheet's numbers before and after, the character sheet, the item slots).
// This file HOSTS it: a container with a height, and live data and actions from the game through the shell's
// machine controller. Every purchase goes through the game (buyNode, refundNode, buyLevel, fitItem,
// takeOffItem); every number comes from the game (machineSheet, the sheet offers, nodeQuote, levelQuote,
// fitQuote, takeOffQuote). The component keeps no copy of the build.
import type { JSX } from 'preact';
import * as S from '../store';
import * as M from './store';
import type { LevelQuote, Machine, NodeQuote } from '../../types';
import type { ItemId, NodeId } from '../../mastery/contract';
import { MachineScreen, type ScreenView } from '../../mastery/embed';
import type { NextStep, Plan } from './logic';
import type { MachinePort } from './port';

/** What the shell's machine controller gives the page (installed once; see controller `host`). */
export interface PageHost {
  machine(): Machine | null;
  /** Buys a node for the page: the sound, no result line (the page says it itself, with its Undo). */
  buyNode(m: Machine, node: NodeId): boolean;
  refundNode(m: Machine, node: NodeId): boolean;
  buyLevels(m: Machine, count: number): number;
  fitItem(m: Machine, item: ItemId, slot?: number): boolean;
  takeOff(m: Machine, slot: number): boolean;
  follow(m: Machine, plan: readonly NodeId[] | null, name?: string): void;
  copy(m: Machine): string;
  paste(m: Machine, code: string): string;
  port(): MachinePort;
  planOf(m: Machine): Plan | null;
  stepOf(m: Machine): NextStep | null;
  nodeQuote(m: Machine, node: NodeId): NodeQuote;
  levelQuote(m: Machine, count: number): LevelQuote;
  gold(): number;
}
let host: PageHost | null = null;
export function setPageHost(h: PageHost): void { host = h; }

const LEVEL_COUNTS: readonly number[] = [1, 5, 10, Infinity];

export function MachinePageLayer(): JSX.Element | null {
  const pg = M.page.value;
  const version = M.version.value;
  const flash = M.flash.value;
  void S.gold.value; // prices are shown against the gold at hand: re-read when it changes
  if (!pg || !host) return null;
  const h = host;
  const m = h.machine();
  if (!m) return null;
  const port = h.port();
  const plan = h.planOf(m);
  return (
    <div class="mpg" role="dialog" aria-label="Machine: tree and character sheet" key={pg.key}>
      <div class="mpg-in">
        <MachineScreen
          build={m} version={version} pointsLeft={m.pointsLeft} frame={m.worldAge} gold={h.gold()}
          sheet={port.sheet(m)}
          offer={(node) => port.nodeOffer(m, node)}
          quote={(node) => h.nodeQuote(m, node)}
          levelQuote={(count) => h.levelQuote(m, count)}
          levelOffer={(count) => port.levelOffer(m, count)}
          levelCounts={LEVEL_COUNTS}
          catalogue={port.catalogue()}
          stash={port.stash()}
          fitted={port.slots(m)}
          itemOffer={(item, slot) => port.itemOffer(m, item, slot)}
          takeOffOffer={(slot) => port.takeOffOffer(m, slot)}
          fitQuote={(item, slot) => { const q = port.canFit(m, item, slot); return { ok: q.ok, reason: q.reason, slot: q.slot, idle: q.idle }; }}
          takeOffQuote={(slot) => ({ pause: port.takeOffPause(m, slot) })}
          onFit={(item, slot) => h.fitItem(m, item, slot)}
          onTakeOff={(slot) => h.takeOff(m, slot)}
          onBuy={(node) => h.buyNode(m, node)}
          onRefund={(node) => h.refundNode(m, node)}
          onBuyLevel={(count) => h.buyLevels(m, count)}
          onClose={() => M.act().closePage()}
          plan={plan ? plan.nodes : null}
          planName={plan ? plan.name : undefined}
          onFollow={(nodes, name) => h.follow(m, nodes, name)}
          onCopy={() => h.copy(m)}
          onPaste={(code) => h.paste(m, code)}
          view={pg.tab as ScreenView}
          onView={(v) => M.act().setPageTab(v)}
          layout="phone"
          message={flash && flash.page ? { key: flash.key, text: flash.text } : null}
        />
      </div>
    </div>
  );
}
