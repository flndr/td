// DEV ONLY: puts the fixture over the data registry before the model is first used, unless the page's URL says
// ?data=real. Imported first by the dev page's entry.
import { PAIRS, WEAPONS } from '../../../data';
import { FIXTURE_ARC, FIXTURE_GUNNER, FIXTURE_PAIR } from './fixture';

export const USING_FIXTURE = new URLSearchParams(location.search).get('data') !== 'real';

if (USING_FIXTURE) {
  WEAPONS.gunner = FIXTURE_GUNNER;
  WEAPONS.arc = FIXTURE_ARC;
  PAIRS['gunner+arc'] = FIXTURE_PAIR;
}
