'use strict';
// 进场：页面给的「正在读的那几行字」→ 公用底子的进题动画。
const kit = require('../q-kit/entry.js');
const { lead } = require('../q-kit/lead.js');
const { holes } = require('../q-dot/engine/model.js');

/** → draw(秒)：0 还在演，1 题可以出来了，2 演完 */
function opening(o) {
  const story = kit.chars(o.ctx, o.from, o.C), Z = kit.gait(o.look, { C: o.C, W: o.w, H: o.h, y0: o.y0, dpr: o.dpr, avoid: o.avoid || '', holes: o.kind === 'choice-dot' && o.n ? holes(o.n, o.w, o.h - (o.foot || 0), lead(o.w, o.dice, true)) : null });
  return (t) => { if (!story.length) return 2; o.ctx.clearRect(0, 0, o.w, o.h); return kit.enter(o.kind === 'table' ? 'choice' : o.kind, o.ctx, t, story, Z); };
}
module.exports = { opening };
