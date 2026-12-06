// Greenwood in the Medieval Age (work in progress).
import * as K from '../../kit/index.js';
export default async function board(B) {
  B.ground.base('meadow');
  B.ground.road(B.path, { kind: 'cobbles', width: 0.66 });
}
