/* 两块小画布：那句手写的话、结尾那颗骰子。画法用 M7-b / M7-d 的，这里只管大小和位置。 */
const deps = require('./deps.js');
const { measure } = require('./model.js');
const { fit } = require('./breaks.js');
const MAX = 1365;   // 小程序二维画布的上限，含像素比

const scaleFor = (w, h, dpr) => Math.min(Math.max(1, dpr || 1), 3, MAX / w, MAX / h);

/* 离屏画布；拿不到是 null */
function off(w, h) {
  try { return typeof wx !== 'undefined' && wx.createOffscreenCanvas ? wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : null; } catch (e) { return null; }
}
/* 量字和故事里那一句用同一把尺，英文才一样疏密；没有画布就按字数估 */
function ruler(font, look) {
  const cv = off(8, 8), ctx = cv && cv.getContext('2d');
  return ctx ? deps.ink.measurer(ctx, font, look) : measure;
}
/* box = model.soloBox(...) → { l, w, h, pad }，w h 是画布的显示大小 */
function inkBox(said, box, cut, by) {
  const ink = deps.ink, pad = ink.PAD || 0;
  const m = by || measure, text = said.text;
  let f = fit(m, text, box);
  if (f.lines.length * f.fs * 1.42 > box.room) f = fit(m, text, { width: box.width, height: box.room, max: box.min, min: box.least });   // 话太长，24 号也放不下一屏
  const l = ink.layout(m, { text, fs: f.fs, lines: f.lines, dwell: said.dwell }, { fs: f.fs, width: box.width, cut });
  /* 几时写完：遗憾停在没写成的地方，比圆满早 */
  const end = ink.reach(l, 1, cut);
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const p = (lo + hi) / 2; if (ink.reach(l, p, cut) < end - 0.5) lo = p; else hi = p; }
  /* 网页四个像素一格地写，没写成的那句停在格子边上，早这一点点 */
  return { l, ms: ink.time(l), stop: Math.max(0, hi - (cut ? 6 / (l.L + 8) : 0)), w: Math.ceil(l.w + pad * 2), h: Math.ceil(l.h + pad * 2), pad };
}
function paintInk(ctx, b, o) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.ceil(b.w * o.scale), Math.ceil(b.h * o.scale));
  ctx.setTransform(o.scale, 0, 0, o.scale, b.pad * o.scale, b.pad * o.scale);
  deps.ink.paint(ctx, b.l, { look: o.look, pal: o.pal, colors: o.colors, p: o.p, cut: o.cut, font: o.font, own: true, off, scale: o.scale });
}
function paintDie(ctx, size, scale, die, base) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, size, size);
  deps.die.paint(ctx, { x: size / 2, y: size / 2, size, rot: 0 }, die, deps.die.palette(base, 'line'));
}

module.exports = { MAX, scaleFor, ruler, inkBox, paintInk, paintDie, dieLabel: (d) => deps.die.label(d) };
