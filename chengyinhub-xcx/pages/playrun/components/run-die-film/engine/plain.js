/* 没有图时用代码画的那颗：二十面、每面一块颜色、一个数字。以半径 1、中心在原点画，外面先缩放好。
   换字（合计 27 之类）也靠它：把朝人的那一面盖住重写。 */
const {FC, VX, NUMF, INR, dot, crs, qv, READ, pose, capPose, facing} = require('../../run-die/engine/geom');
const {mix, lum, contrast} = require('../../../skins/color.js');
const EYE = [0, Math.sin(READ), Math.cos(READ)], UP = [0, Math.cos(READ), -Math.sin(READ)], SUN = [-.45, .72, .53];
const FONT = 'px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';

const rest = n => n === 'cap' ? capPose(0) : pose(+n || 20, 0);
const front = q => facing(q, EYE)[0];
/* c: {base, ink, edge, tone(num) → 这一面另外的底色 | null} */
function face(g, q, f, c, text) {
  const n = qv(q, f.n), P = f.v.map(i => qv(q, VX[i])), base = c.tone && c.tone(f.num) || c.base, lit = dot(n, SUN), col = lit > .3 ? mix(base, '#ffffff', (lit - .3) * .3) : mix(base, '#000000', (.3 - lit) * .55);
  g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], -dot(p, UP))); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = .03; g.lineJoin = 'round'; g.strokeStyle = c.edge; g.stroke();
  const t = String(text), up = qv(q, f.up), r = crs(up, n), o = n.map(v => v * INR), px = 100, k = (t.length > 1 ? .44 : .56) / px;
  g.save(); g.transform(r[0] * k, -dot(r, UP) * k, -up[0] * k, dot(up, UP) * k, o[0], -dot(o, UP)); g.font = '700 ' + px + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = contrast(col, c.ink) >= 3 ? c.ink : lum(col) > .25 ? '#1b1c21' : '#ffffff'; g.fillText(t, 0, 4); g.restore();
}
function drawDie(g, q, c, text) {
  const a = front(q);
  FC.filter(f => dot(qv(q, f.n), EYE) > .02).sort((x, y) => dot(qv(q, x.n), EYE) - dot(qv(q, y.n), EYE)).forEach(f => face(g, q, f, c, text != null && f.num === a ? text : f.num));
}
/* 只盖朝人的那一面 */
function drawLabel(g, q, c, text) { face(g, q, NUMF[front(q)], c, text); }
module.exports = {drawDie, drawLabel, rest, front};
