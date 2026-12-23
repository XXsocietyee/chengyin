/* 心 hp、星 luck、闪电 sta 的点。点是提前算好的，见 tools/make-shape.js。 */
const D = require('./shape-data.js');
const TAU = Math.PI * 2, made = {};
const hash = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const pairs = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
/* line：描边一圈 121 点；fill：里面一把 240 点，a 往哪飞、v 飞多远、r 多大、w 闪的先后 */
function shape(k) {
  if (!made[k]) made[k] = { line: pairs(D[k].line), fill: pairs(D[k].fill).map((q, i) => ({ x: q[0], y: q[1], a: hash(i) * TAU, v: 30 + 180 * hash(i + 500), r: .7 + 1.6 * hash(i + 900), w: 9 * hash(i + 1300) })) };
  return made[k];
}
function trace(c, k) { c.beginPath(); D[k].cmd.forEach((q, i) => { if (!i) c.moveTo(q[0], q[1]); else if (q.length === 2) c.lineTo(q[0], q[1]); else c.bezierCurveTo(q[0], q[1], q[2], q[3], q[4], q[5]); }); c.closePath(); }
module.exports = { shape, trace, d: k => D[k].d };
