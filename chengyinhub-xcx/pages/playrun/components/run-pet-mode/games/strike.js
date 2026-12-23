/* 正点：指针走到顶上那一下，敲。敲准三次赢，敲空四次输。照原型 play3d.js 的 strike。 */
const K = require('./_kit.js'), D = 25, S = [2.5, 3.3, 4.2], TOL = [.34, .28, .22];
const off = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
module.exports = K.define('strike', {
  pu: 3.7,
  init(s) { Object.assign(s, { a: 2.2, n: 0, miss: 0, wait: 0, last: '' }); K.place(s, D, .8, 1); K.side(s, 15); },
  on: { win(s) { K.end(s, true); }, lose(s) { K.end(s, false); } },
  input(s, ev) {
    if (ev.type !== 'down' || s.wait > 0 || s.n >= 3 || s.miss >= 4) return; s.wait = 1.1;
    if (off(s.a) < TOL[s.lv] + .06) { s.n++; s.a = 0; s.last = 'ok'; K.tone(s, 196, 1.6, .26); K.tone(s, 392, 1.1, .12); K.tone(s, 587, .7, .06); K.buzz(s, 'heal'); K.act(s, 'cheer', 1000); K.hop(s, 3); K.shock(s); if (s.n >= 3) K.later(s, 1500, 'win'); }
    else { s.miss++; s.last = 'bad'; K.tone(s, 140, .25, .18); K.act(s, 'sad', 900); K.buzz(s, 'stomp'); if (s.miss >= 4) K.later(s, 800, 'lose'); }
  },
  step(s, dt) { s.wait -= dt; if (s.wait > 0 || s.n >= 3 || s.miss >= 4) return; s.last = ''; const b = s.a; s.a = (s.a + S[s.lv] * dt) % (Math.PI * 2); if (Math.floor(b / .5236) !== Math.floor(s.a / .5236)) K.tone(s, 1200, .03, .04); },
  view(s) {
    const c = s.cam, F = K.T.of(s.leg).face, z = s.prop.z, d = F ? s.prop.d : s.prop.d - 3.5, r = F ? F[2] * z : Math.min(4.4, c.wide(s.prop.d) * .3), y = F ? F[1] * z : s.prop.top * .55, x = s.prop.x + (F ? F[0] * z : -.1), near = off(s.a) < TOL[s.lv] + .06;
    /* 钟用它自己的分针走；没有钟的东西，圈里走一个点 */
    return {
      things: [K.propView(s, { mv: { hand: +s.a.toFixed(3), hits: s.n } })].concat(F ? [] : Object.assign({ id: 'dot', img: 'x:dot' }, K.C.put(c, d - .1, x + Math.sin(s.a) * r * .82, y + Math.cos(s.a) * r * .82 - .6, 1.2, 1.2))), prog: { n: s.n, of: 3 }, left: 4 - s.miss,
      dial: Object.assign({ hot: near ? 1 : 0, last: s.last }, K.C.put(c, d, x, y - r, r * 2, r * 2)),
      /* 照网页：一进来就在东西身上一下一下点。钟点在底座，字和别的东西点在中间 */
      hint: s.wait > 0 ? null : K.hint(s, 'tap', K.spotAt(s, s.prop.d - 2, s.prop.x, s.prop.top * (F ? .2 : .5)))
    };
  }
});
