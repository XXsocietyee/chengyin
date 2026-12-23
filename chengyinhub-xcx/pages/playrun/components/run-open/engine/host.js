// run-open、run-points 共用的壳：外面给的属性、一只能停的钟
const { canvasClock } = require('../../../core/clock.js');
const { hold } = require('./hold.js');

const extra = {
  petName: { type: String, value: '' },
  geo: { type: Object, value: null },        // {die, rival, pet}，run-duel 的 geo() 给
};
const clock = () => hold(canvasClock(null));
function props(d, win) {
  const g = d.geo || {};
  return {
    show: !!d.show, look: d.look || 'stardust', pal: d.pal || 'default', run: d.run, reduced: !!d.reduced, data: d.data || {},
    pet: d.pet || 'peng', petName: d.petName || '', geo: d.geo || null,
    W: g.W || win.W, H: g.H || win.H, safe: win.safe,
  };
}
module.exports = { props, extra, clock };
