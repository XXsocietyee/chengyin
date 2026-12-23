'use strict';
// 进场：把页面给的「正在读的那几行字」拆成一个个字，交给 enter() 画。
const { enter } = require('./_stub-entry.js');   // q-kit/entry.js 到了换成它，wire.js 会改

/** 行 {text,x,y,w,h,fs,color,alpha} → 字 {c,x,w,y,t,h,z,f,col,a,ln}；y 是基线，t 是行顶 */
function chars(from, ctx, ink) {
  const o = [];
  from.forEach((l, ln) => {
    const z = l.fs || 17, h = l.h || z * 1.8, f = (l.weight || 400) + ' ' + z + 'px ' + (l.face || 'sans-serif'), g = Array.from(String(l.text || '')); ctx.font = f;
    const ws = g.map((c) => ctx.measureText(c).width), sum = ws.reduce((a, b) => a + b, 0) || 1, k = l.w > 0 ? l.w / sum : 1; let x = l.x || 0;
    g.forEach((c, i) => { const w = ws[i] * k; if (c.trim() && o.length < 500) o.push({ c, x, w, t: l.y, y: l.y + h / 2 + z * 0.36, h, z, f, col: l.color || ink, a: l.alpha == null ? 1 : l.alpha, ln }); x += w; });
  });
  const ids = []; o.forEach((q) => { let i = ids.indexOf(q.ln); if (i < 0) i = ids.push(q.ln) - 1; q.ln = i; });
  return o;
}
/** → draw(秒)：0 还在演，1 题可以出来了，2 演完 */
function opening(o) {
  const story = chars(o.from, o.ctx, o.skin.ink), gait = { look: o.look, ink: o.skin.ink, acc: o.skin.acc, w: o.w, h: o.h, y0: o.y0 };
  return (t) => { if (!story.length) return 2; o.ctx.clearRect(0, 0, o.w, o.h); return enter(o.kind, o.ctx, t, story, gait); };
}
module.exports = { opening, chars };
