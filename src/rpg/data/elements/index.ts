// Every element's data in one place (the trees e:<element>). Owner: CORE. Element owners edit only their own file.
import { ELEMENT_IDS, type ElementDef, type ElementId } from '../../contract';
import { ELEMENT as fire } from './fire';
import { ELEMENT as frost } from './frost';
import { ELEMENT as poison } from './poison';
import { ELEMENT as corrosion } from './corrosion';
import { ELEMENT as electricity } from './electricity';
import { ELEMENT as gravity } from './gravity';
import { ELEMENT as radiation } from './radiation';
import { ELEMENT as voidEl } from './void';

const files: Record<ElementId, ElementDef> = { fire, frost, poison, corrosion, electricity, gravity, radiation, void: voidEl };

/** The eight elements by id, in ELEMENT_IDS order. A stub (ElementDef.stub) is listed but cannot be chosen. */
export const ELEMENTS: Record<ElementId, ElementDef> = Object.fromEntries(ELEMENT_IDS.map((id) => [id, files[id]])) as Record<ElementId, ElementDef>;
