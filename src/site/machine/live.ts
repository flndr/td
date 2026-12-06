// The lazy part of the Machine page: the real numbers. It pulls the simulation in (the sandbox builds each
// example machine in a hidden game), so the page imports it only after its first paint.
import type { ItemId, MachineSheet, SheetOffer } from '../../mastery/contract';
import { sandbox } from '../../mastery/sandbox';
import type { MachineBuild } from '../../mastery/model';

export interface Live {
  sheet(b: MachineBuild): MachineSheet;
  /** What fitting the item to the machine (first free slot) would change; null when it cannot be fitted. */
  itemOffer(b: MachineBuild, item: ItemId): SheetOffer | null;
}

export const live: Live = {
  sheet: (b) => sandbox(b, []).sheet(),
  itemOffer: (b, item) => sandbox(b, []).itemOffer(item),
};
