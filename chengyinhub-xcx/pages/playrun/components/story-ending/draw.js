/* 两块小画布：那句手写的话、结尾那颗骰子。画法用 M7-b / M7-d 的，这里只管大小和位置。 */
const deps = require('./deps.js');
const { measure } = require('./model.js');
const MAX = 1365;   // 小程序二维画布的上限，含像素比

const scaleFor = (w, h, dpr) => Math.min(Math.max(1, dpr || 1), 3, MAX / w, MAX / h);

/* box = model.soloBox(...) → { l, w, h, pad }，w h 是画布的显示大小 */
function inkBox(said, box, cut) {
  const ink = deps.ink, pad = ink.PAD || 0;
  const fs = ink.fit(measure, said, box);
  const l = ink.layout(measure, said, { fs, width: box.width, cut });
  return { l, w: Math.ceil(l.w + pad * 2), h: Math.ceil(l.h + pad * 2), pad };
}
function paintInk(ctx, b, o) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.ceil(b.w * o.scale), Math.ceil(b.h * o.scale));
  ctx.setTransform(o.scale, 0, 0, o.scale, b.pad * o.scale, b.pad * o.scale);
  deps.ink.paint(ctx, b.l, { look: o.look, pal: o.pal, colors: o.colors, p: o.p, cut: o.cut, font: o.font, own: true, scale: o.scale });
}
function paintDie(ctx, size, scale, die, base) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, size, size);
  deps.die.paint(ctx, { x: size / 2, y: size / 2, size, rot: 0 }, die, deps.die.palette(base, 'line'));
}

module.exports = { MAX, scaleFor, inkBox, paintInk, paintDie, dieLabel: (d) => deps.die.label(d) };
