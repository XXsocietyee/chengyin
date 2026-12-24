'use strict';
// 把手和画接成一件事。不碰 wx，小程序和截图网页跑同一份。
const { createModel, layout } = require('./model.js');
const { openPen } = require('./draw.js');
const { X0, split } = require('./type.js');
const { colors } = require('../../q-kit/colors.js');
const { SMALL } = require('../../q-kit/break.js');

const ROOM = 30;      // 画布比能用的地方往上多出这么多：影子、拎起来的那条

/**
 * o = { st, clock, look, pal, reduced, step, left:[字], right:[字], W, H 能用到画布里多低, rand,
 *       answer([[行, 条]…]) settle({ok, at, image, box}) feel(name) busy(on) count(n) moved(), words() → 页面上写字的那一层，没有就都由画布写，top 画布的上沿在屏幕哪一行 }
 */
function open(o) {
  const { st, clock } = o;
  const N = Math.min(6, o.left.length);
  const right = o.right.slice(0, 7);
  const { mat, face } = colors(o.look, o.pal, o.dice);
  const T = o.left.slice(0, N).concat(right);
  const even = layout(Math.max(N, right.length), o.W, ROOM, o.H);
  const L = split(o.W < SMALL && st.make2d(1, 1).ctx, T, N, mat, Object.assign({ lw: even.half, rw: even.half }, even), o.W, face);
  const pen = openPen({ st, look: o.look, pal: o.pal, dice: o.dice, T, N, H: L.H, xs: L.xs, sw: L.sw, half: L.half, side: { N, lw: L.lw, rw: L.rw, small: o.W < SMALL }, y: L.y });
  let dead = false;
  const kick = () => { if (!dead) clock.kick(loop); };
  // 最下面那行字的底边：宠物露头要避开它
  const low = () => {
    const last = m.g.S.find((s) => s.slot === right.length - 1);
    const rows = Math.max(pen.lines.l[N + last.i].length, right.length === N ? pen.lines.l[N - 1].length : 0);
    return L.y + (right.length - 0.5) * L.H + (rows * pen.lines.lh) / 2;
  };
  const done = () => m.g.R.filter((r) => r.ok).map((r) => [r.k, r.s.i]);
  const m = createModel({
    mat, N, SN: right.length, H: L.H, xs: L.xs, sw: L.sw, y: L.y, step: o.step, reduced: o.reduced, rand: o.rand, kick,
    // 这一对放在最后，前面是已经连上的
    bite: (k, i) => o.answer(done().filter((p) => p[0] !== k).concat([[k, i]])),
    all: (pairs) => o.answer(pairs),
    feel: o.feel, busy: o.busy, count: o.count, moved: () => o.moved(),
    settle(d) {
      if (!d.ok) { o.settle({ ok: false, low: low() }); return; }
      st.rest();
      pen.paint(m);
      const at = Object.assign({}, d.at, { y: L.y + d.at.y });
      o.settle({ ok: true, at, low: low(), image: pen.shot(at).catch(() => '') });
    },
  });
  function loop(dt, now) {
    if (dead) return false;
    const go = m.step(dt, now);
    if (dead) return go;
    // 相纸停着也一直轻轻漂：没人碰的时候照停稳了画
    const calm = !go || (mat === 'stardust' && m.g.al === 1 && !m.g.fin && m.g.R.every((r) => !r.t) && m.g.S.every((s) => !s.up && Math.abs(s.vx) < 1 && Math.abs(s.vy) < 4));
    if (go) { if (calm) st.idle(now); else st.move(now); } else st.rest();
    const w = o.words && o.words();
    pen.paint(m, !go && w && w.has());
    if (w) { if (!go && pen.words) w.put(pen.words(m, o.top), kick); else w.lift(); }
    return go;
  }
  kick();
  return {
    m, kick, low,
    // 每条、每行在屏幕上的框，给读屏
    boxes: () => ({ left: m.g.R.map((r) => ({ x: X0, y: L.y + r.k * L.H, w: L.lw, h: L.H })), right: m.g.S.map((s) => ({ x: L.xs, y: L.y + s.slot * L.H, w: L.rw + 17, h: L.H, done: s.done })) }),
    y: L.y,
    free() { dead = true; pen.free(); },
  };
}

module.exports = { open, ROOM };
