// run-open、run-points 共用的壳：外面给的属性、屏幕多大、一只能停的钟
const { canvasClock } = require('../../../core/clock.js');
const { hold } = require('./hold.js');

const extra = {
  petName: { type: String, value: '' },
  geo: { type: Object, value: null },        // {die, rival, pet}，run-duel 的 geo() 给
};
function screen() {
  try {
    const w = wx.getWindowInfo(), s = w.safeArea;
    return { W: w.windowWidth, H: w.windowHeight, safe: s ? Math.max(0, (w.screenHeight || w.windowHeight) - s.bottom) : 0 };
  } catch (e) { return { W: 390, H: 844, safe: 0 }; }
}
const clock = () => hold(canvasClock(null));
function props(d, win) {
  const g = d.geo || {};
  return {
    show: !!d.show, look: d.look || 'stardust', pal: d.pal || 'default', run: d.run, reduced: !!d.reduced, data: d.data || {},
    pet: d.pet || 'peng', petName: d.petName || '', geo: d.geo || null,
    W: g.W || win.W, H: g.H || win.H, safe: win.safe,
  };
}
module.exports = { props, extra, screen, clock };
