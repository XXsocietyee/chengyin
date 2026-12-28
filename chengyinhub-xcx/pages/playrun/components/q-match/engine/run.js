'use strict';
// 把手和画接成一件事。不碰 wx，小程序和截图网页跑同一份。
const { createModel, layout } = require('./model.js');
const { openPen } = require('./draw.js');
const { X0, split } = require('./type.js');
const { colors } = require('../../q-kit/colors.js');
const { SMALL } = require('../../q-kit/break.js');

const ROOM = 30;      // 画布比能用的地方往上多出这么多：影子、拎起来的那条

/**
 * o = { st, clock, look, pal, reduced, step, left:[字], right:[字], W, H 能用到画布里多低, mid 屏高 55% 在画布里多高, rand,
 *       answer([[行, 条]…]) settle({ok, at, image, box}) feel(name) busy(on) count(n) moved() }
 */
function open(o) {
  const { st, clock } = o;
  const N = Math.min(6, o.left.length);
  const right = o.right.slice(0, 7);
  const { mat, face } = colors(o.look, o.pal, o.dice);
  const T = o.left.slice(0, N).concat(right);
  const even = layout(Math.max(N, right.length), o.W, ROOM, o.H, o.step !== 'draft' && o.dice !== false && o.mid ? { N, mid: o.mid } : null);
  const half = Object.assign({ lw: even.half, rw: even.half }, even);
  const L = even.lead != null ? half : split(o.W < SMALL && st.make2d(1, 1).ctx, T, N, mat, half, o.W, face);
  const pen = openPen({ st, look: o.look, pal: o.pal, dice: o.dice, T, N, H: L.H, xs: L.xs, sw: L.sw, half: L.half, side: { N, lw: L.lw, rw: L.rw, small: o.W < SMALL, big: even.lead != null && Math.min(1, o.W / 390) }, y: L.y });
  let dead = false;
  const kick = () => { if (!dead) clock.kick(loop); };
  // 最下面那行字的底边：宠物露头要避开它
  const low = () => {
    const end = right.length - 1 - (L.lead || 0), last = m.g.S.find((s) => s.slot === end);
    const rows = Math.max(pen.lines.l[N + last.i].length, right.length === N ? pen.lines.l[N - 1].length : 0);
    return L.y + (end + 0.5) * L.H + (rows * pen.lines.lh) / 2;
  };
  const done = () => m.g.R.filter((r) => r.ok).map((r) => [r.k, r.s.i]);
  const m = createModel({
    mat, N, SN: right.length, H: L.H, xs: L.xs, sw: L.sw, y: L.y, lead: L.lead, rest: L.rest, step: o.step, dice: o.dice, reduced: o.reduced, rand: o.rand, kick,
    // 这一对放在最后，前面是已经连上的
    bite: (k, i) => o.answer(done().filter((p) => p[0] !== k).concat([[k, i]])),
    all: (pairs) => o.answer(pairs),
    feel: o.feel, busy: o.busy, count: o.count, moved: () => o.moved(),
    settle(d) {
      if (!d.ok) { o.settle({ ok: false, low: low() }); return; }
      pen.paint(m);
      const at = Object.assign({}, d.at, { y: L.y + d.at.y });
      o.settle({ ok: true, at, low: low(), image: pen.shot(at).catch(() => '') });
    },
  });
  function loop(dt, now) {
    if (dead) return false;
    const go = m.step(dt, now);
    if (!dead) pen.paint(m);
    return go;
  }
  kick();
  return {
    m, kick, low,
    // 每条、每行在屏幕上的框，给读屏
    boxes: () => ({ left: m.g.R.map((r) => ({ x: X0, y: L.y + r.k * L.H, w: L.lw, h: L.H })), right: m.g.S.map((s) => ({ x: L.xs, y: L.y + (s.slot + m.g.rest) * L.H, w: L.rw + 17, h: L.H, done: s.done })) }),
    y: L.y, top: L.y - ((L.lead || 0) - (L.rest || 0)) * L.H, H: L.H,
    free() { dead = true; pen.free(); },
  };
}

module.exports = { open, ROOM };
