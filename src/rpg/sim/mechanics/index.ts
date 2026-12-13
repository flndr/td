// Every implemented mechanic: the seven weapon folders. The core reads this list; implementers edit only their
// own folder's index.ts.
import type { MechanicImpl } from '../contract';
import { MECHANICS as gunner } from './gunner';
import { MECHANICS as cannon } from './cannon';
import { MECHANICS as missile } from './missile';
import { MECHANICS as railgun } from './railgun';
import { MECHANICS as arc } from './arc';
import { MECHANICS as beam } from './beam';
import { MECHANICS as plasma } from './plasma';

export const ALL_MECHANICS: readonly MechanicImpl<any>[] = [...gunner, ...cannon, ...missile, ...railgun, ...arc, ...beam, ...plasma];
