/* 四种材料。搬自原型 feel.js 的 MAT，单位是设计稿像素（宽 390）。
   t 从 0 到 1：0 是完整的，1 是没了；得到就是倒着放。o = {x, y, s, col, ink, px}，px 是一个单位等于几个画布像素（阴影不跟着缩放，要自己乘）。 */
const { shape, trace } = require('./shape.js');
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ez = t => 1 - Math.pow(1 - t, 3), io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const put = (c, x, y, s, r, sx) => { c.translate(x, y); if (r) c.rotate(r); c.scale(s * (sx == null ? 1 : sx), s); };
const glow = (c, col, blur, dy) => { c.shadowColor = col; c.shadowBlur = blur; c.shadowOffsetY = dy || 0; };
const solid = (c, k, x, y, s, col) => { c.save(); put(c, x, y, s); trace(c, k); c.fillStyle = col; c.fill(); c.restore(); };

const RIP = [[0, -2], [1.2, 6], [-1.1, 9.2], [1.4, 12.6], [-1, 16], [.6, 26]], MID = { hp: 13.4, luck: 11.6, sta: 12 };
const TUBE = [[0, 41], [40, 82], [81, 120]], FLICK = [1, .15, 1, 1, .08, .7, .1, 1, 0];
const MAT = {
  stardust(c, k, t, o) {
    const a = t < .14 ? 1 - .45 * io(t / .14) : 0, u = clamp((t - .14) / .86, 0, 1), e = ez(u);
    shape(k).fill.forEach(q => {
      const n = a || .55 + e * .2, g = q.a + e * 1.4, x = o.x + q.x * o.s * n + Math.cos(g) * q.v * e, y = o.y + q.y * o.s * n + Math.sin(g) * q.v * e * .9 + 60 * u * u;
      c.globalAlpha = (1 - u * u) * (.65 + .35 * Math.sin(q.w + t * 22)); c.fillStyle = q.r > 1.7 ? o.ink : o.col;
      c.beginPath(); c.arc(x, y, q.r * (a ? 1.35 : 1.25 - .6 * u), 0, TAU); c.fill();
    });
  },
  paper(c, k, t, o) {
    const u = clamp((t - .16) / .84, 0, 1), gap = Math.min(1, t / .16), m = MID[k];
    [-1, 1].forEach(d => {
      const x = o.x + d * (4.5 * gap + 74 * u) + Math.sin(u * 6 + d) * 22 * u, y = o.y + 560 * u * u + (d > 0 ? 70 * u : 0), f = Math.cos(u * (d > 0 ? 6 : 4.8));
      c.save(); put(c, x, y, o.s, d * (.1 * gap + .9 * u), (f < 0 ? -1 : 1) * Math.max(.12, Math.abs(f)));
      c.beginPath(); c.moveTo(d * 18, -2 - m); RIP.forEach(q => c.lineTo(q[0], q[1] - m)); c.lineTo(d * 18, 26 - m); c.closePath(); c.clip();
      glow(c, 'rgba(0,0,0,.4)', 4 * o.px, 2 * o.px); trace(c, k); c.fillStyle = f < 0 ? o.back : o.col; c.fill(); c.restore();
    });
  },
  survival(c, k, t, o) {
    const L = shape(k).line, n = L.length - 1, u = io(clamp(t / .5, 0, 1)), flat = clamp((t - .5) / .22, 0, 1);
    const beat = v => { const q = (v - .5) * 14; return Math.abs(q) > 1.6 ? 0 : (q < -.5 ? -.25 * (q + 1.6) : q < .2 ? 1.7 * (q + .5) - .28 : 1 - 1.4 * (q - .2)) * -46; };
    c.save(); c.globalAlpha = 1 - clamp((t - .8) / .2, 0, 1); c.strokeStyle = o.col; c.lineWidth = 4 - 1.6 * u; c.lineJoin = c.lineCap = 'round'; c.beginPath();
    L.forEach((q, i) => { const v = i / n, x = (o.x + q[0] * o.s) * (1 - u) + 390 * v * u, y = (o.y + q[1] * o.s) * (1 - u) + (o.y + beat(v) * (1 - flat)) * u; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.stroke(); c.restore();
    if (u < .3) { c.save(); c.globalAlpha = 1 - u / .3; solid(c, k, o.x, o.y, o.s, o.col); c.restore(); }
  },
  cyber(c, k, t, o) {
    const L = shape(k).line, on = t < .4 ? FLICK[Math.floor(t / .4 * 9)] : 0, u = clamp((t - .4) / .6, 0, 1);
    TUBE.forEach((g, j) => {
      const m = L[Math.round((g[0] + g[1]) / 2)], d = j - 1; c.save();
      c.translate(o.x + m[0] * o.s + d * 46 * u, o.y + m[1] * o.s + 640 * u * u - (1 - Math.abs(d)) * 34 * u); c.rotate((d || .6) * 2.6 * u); c.beginPath();
      for (let i = g[0]; i <= g[1]; i++) { const x = (L[i][0] - m[0]) * o.s, y = (L[i][1] - m[1]) * o.s; if (i > g[0]) c.lineTo(x, y); else c.moveTo(x, y); }
      c.lineCap = c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = o.tube; c.globalAlpha = 1 - clamp((u - .75) / .25, 0, 1); c.stroke();
      if (on) { c.globalAlpha = on; glow(c, o.col, 13 * o.px); c.strokeStyle = o.col; c.stroke(); glow(c, 'rgba(0,0,0,0)', 0); c.lineWidth = 2.2; c.strokeStyle = o.core; c.stroke(); }
      c.restore();
    });
    if (u > 0 && u < .5) for (let i = 0; i < 16; i++) { const a = i * 2.4, v = 60 + i * 11 % 90; c.globalAlpha = 1 - u * 2; c.fillStyle = i % 3 ? o.spark : o.core; c.fillRect(o.x + Math.cos(a) * v * u * 2, o.y + Math.sin(a) * v * u * 2 + 260 * u * u, 2.4, 2.4); }
  }
};
/* 掷出 20：二十道光，一面一道 */
function nova(c, look, t, o) {
  const e = ez(t); c.strokeStyle = c.fillStyle = o.col; c.globalAlpha = 1 - t * t; c.lineCap = look === 'paper' ? 'butt' : 'round';
  if (look === 'cyber') glow(c, o.col, 7 * o.px);
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * TAU - Math.PI / 2, r0 = 70 + 250 * e * e, r1 = 70 + 330 * e, p = [Math.cos(a), Math.sin(a)];
    if (look === 'stardust') for (let j = 0; j < 5; j++) { const r = r0 + (r1 - r0) * j / 4; c.beginPath(); c.arc(o.x + p[0] * r, o.y + p[1] * r, 2.6 - j * .4, 0, TAU); c.fill(); }
    else { c.lineWidth = look === 'paper' ? 7 : 3; c.beginPath(); c.moveTo(o.x + p[0] * r0, o.y + p[1] * r0); c.lineTo(o.x + p[0] * r1, o.y + p[1] * r1); c.stroke(); }
  }
}
/* 每种材料飞到多远：左、上、右、下，相对中心 */
const REACH = { stardust: [-255, -240, 255, 305], paper: [-165, -75, 165, 705], survival: [-390, -75, 390, 75], cyber: [-135, -125, 135, 715], nova: [-410, -410, 410, 410] };
module.exports = { MAT, nova, solid, REACH, ez, io };
