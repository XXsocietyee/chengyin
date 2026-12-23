'use strict';
// 进场：页面给的「正在读的那几行字」→ 公用底子的进题动画。
const kit = require('./_stub-entry.js');   // wire:entry q-kit/entry.js 到了由 wire.js 换掉

/** → draw(秒)：0 还在演，1 题可以出来了，2 演完 */
function opening(o) {
  const story = kit.chars(o.ctx, o.from, o.C), Z = kit.gait(o.look, { C: o.C, W: o.w, H: o.h, y0: o.y0, dpr: o.dpr, avoid: o.avoid || '' });
  return (t) => { if (!story.length) return 2; o.ctx.clearRect(0, 0, o.w, o.h); return kit.enter(o.kind, o.ctx, t, story, Z); };
}
module.exports = { opening };
