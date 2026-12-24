'use strict';
// 同 live.js，外面再套真的 run-stage：掉心、恢复球、宠物都在各自真的那一层
const L = require('./live.js'), { scenes } = require('../cmp-run/page/demo.js');
window.HOST = 'stage';
/** o.hp 开局几颗心 */
async function start(root, o) {
  window.CMP = { hp: o.hp || 5, late: 0, from: [], kit: {} };
  return scenes[`walk-${o.name}`].mount({ root, W: root.clientWidth, H: root.clientHeight, dpr: 1, clock: L.clock, look: o.look, pal: 'default', pet: 'peng', reduced: false });
}
module.exports = Object.assign({}, L, { start });
