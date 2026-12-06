import * as K from '../../kit/index.js';
export default async function board(B) { B.ground.base('grass'); B.ground.road(B.path, { kind: 'trail' }); }
