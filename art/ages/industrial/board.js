// Greenwood in the Industrial Age (placeholder while the towers are built).
import * as K from '../../kit/index.js';
export default async function board(B) {
  B.ground.base('grass');
  B.ground.road(B.path, { kind: 'cobbles', width: 0.7 });
}
