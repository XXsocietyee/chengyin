/* 心 hp、星 luck、闪电 sta 的点，和恢复球用同一份算法（run-ball/engine/shape.js）。坐标以图形中心为原点。 */
const { shape: raw, seed, MID } = require('../../run-ball/engine/shape.js');
const D = {
  hp: 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z',
  luck: 'M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z',
  sta: 'M13.5 2.5 5 13.5h5.5L9.5 21.5 19 10h-6z',
}, made = {};
/* line：描边一圈 121 点；fill：里面一把 240 点，a 往哪飞、v 飞多远、r 多大、w 闪的先后 */
function shape(k) {
  if (!made[k]) made[k] = { line: raw(k).line, fill: raw(k).fill.map((q, i) => Object.assign({ v: 30 + 180 * seed(i + 500) }, q)) };
  return made[k];
}
function trace(c, k) { c.save(); c.translate(-12, -MID[k]); raw(k).trace(c); c.restore(); }
module.exports = { shape, trace, MID, d: k => D[k] };
