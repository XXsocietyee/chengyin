'use strict';
// 画布里的字交给 q-words 以前要问清楚的两件事。
const { offscreen } = require('./stage.js');
const pen = require('./pen.js');

const Z = 100;
const mids = new Map();
/** 写一个字，回 [画了多少墨, 最低一行在哪] */
function ink(ctx, font, base) {
  ctx.clearRect(0, 0, 160, 210);
  ctx.textBaseline = base;
  ctx.fillStyle = '#000';   /* ds-ok 只用来量 */
  pen.fill(ctx, '国', 20, 120, font);
  const d = ctx.getImageData(0, 0, 160, 210).data;
  let n = 0;
  let low = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 127) { n += i % 9973; low = (i / 640) | 0; }
  return [n, low];
}
/** 画布里 textBaseline 是 middle 的字，基线比给的 y 低几个字高。
 *  手写字体画布认不出来时回 null：画布写的是别的字体，页面可能写得出，两边不是同一个字 */
function middle(face) {
  const key = face + (pen.has('CyWenKai') ? 1 : 0) + (pen.has('CyMaShan') ? 1 : 0);
  if (mids.has(key)) return mids.get(key);
  const o = offscreen(160, 210);
  let v = null;
  if (o) {
    const font = `400 ${Z}px ${face}`;
    try {
      const [n, low] = ink(o.ctx, font, 'alphabetic');
      const own = !/^Cy/.test(face) || pen.has(face.split(',')[0]) || ink(o.ctx, `400 ${Z}px ${face.slice(face.indexOf(',') + 1)}`, 'alphabetic')[0] !== n;
      if (n && own) v = (ink(o.ctx, font, 'middle')[1] - low) / Z;
    } catch (_) { /* 读不到像素：量不出来，字留在画布里 */ }
    o.canvas.width = o.canvas.height = 1;
  }
  mids.set(key, v);
  return v;
}

module.exports = { middle };
