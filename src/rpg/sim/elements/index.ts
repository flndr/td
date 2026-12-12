// Every element's mechanics (src/rpg/sim/elements/<element>.ts). Owner: CORE. The fight reads this list; element
// owners edit only their own file.
import type { ElementImpl } from './core';
import { ELEMENT as fire } from './fire';
import { ELEMENT as frost } from './frost';
import { ELEMENT as poison } from './poison';
import { ELEMENT as corrosion } from './corrosion';
import { ELEMENT as electricity } from './electricity';
import { ELEMENT as gravity } from './gravity';
import { ELEMENT as radiation } from './radiation';
import { ELEMENT as voidEl } from './void';

export const ALL_ELEMENTS: readonly ElementImpl[] = [fire, frost, poison, corrosion, electricity, gravity, radiation, voidEl].filter((x): x is ElementImpl => !!x);
