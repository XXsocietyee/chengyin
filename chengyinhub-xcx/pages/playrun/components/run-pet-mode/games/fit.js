/* 对：把它拖远拖近，刚好填进那个影子，一共三个。照原型 play3d.js 的 fit。不会输。 */
const K = require('./_kit.js'), R = [[27, .55], [14.5, -.5], [36, -.35], [19, .6]], N = 3, TOL = [1.5, 1.1, .8], FINGER = 46;   // 手指按在身子上，脚在手指下面 46px
const closest = c => K.clamp(K.C.distY(c, c.h - 80), 12, 46);   // 手指最近能拖到哪；小屏上影子不能比这更近
function next(s) { const r = R[(s.i + s.lv) % 4]; s.gd = Math.max(r[0], closest(s.cam)); s.gx = r[1] * Math.max(0, s.cam.wide(s.gd) / 2 - 2.6); s.inn = 0; s.st = 'go'; s.idle = 0; }
module.exports = K.define('fit', {
  pu: 4.6,
  init(s) { Object.assign(s, { i: 0, to: null }); K.place(s, 44, 2.5, 1); s.pet.d = 17; s.pet.x = 0; next(s); },
  on: { next(s) { if (s.i >= N) K.end(s, true); else next(s); } },
  input(s, ev) {
    if (ev.type !== 'down' && ev.type !== 'move' || s.st !== 'go') return;
    const c = s.cam, d = K.clamp(K.C.distY(c, K.clamp(ev.y + FINGER, c.hor + 60, c.h - 80)), 12, 46); s.to = [d, K.clamp(K.C.toX(c, ev.x, d), -12, 12)];
  },
  step(s, dt) {
    if (s.st !== 'go') return; const p = s.pet;
    if (s.to) { if (s.reduced) { p.d = s.to[0]; p.x = s.to[1]; } else if (Math.hypot(s.to[0] - p.d, s.to[1] - p.x) > .35) K.go(s, s.to[1], s.to[0], dt, 40); else K.stand(s); }
    if (Math.hypot((p.d - s.gd) / (s.gd / 15), (p.x - s.gx) * 1.1) >= TOL[s.lv]) { s.inn = 0; return; }
    s.inn += dt; if (s.inn <= .35) return;
    s.st = 'ok'; s.i++; s.to = null; p.v = 0; K.act(s, 'cheer', 900); K.hop(s, 2); K.tone(s, K.note(s.i * 2), .3, .16); K.buzz(s, 'hit'); K.shock(s); K.later(s, 900, 'next');
  },
  view(s) {
    const c = s.cam, on = s.st === 'ok' || s.inn > 0, a = K.spotAt(s, s.pet.d, s.pet.x, 1.6), to = K.spotAt(s, s.gd, s.gx, 1.6), h = K.hint(s, 'pull', a);
    /* 手指圈从它身上拖到影子里；停下来就留在影子上 */
    if (h) { h.kind = 'tap'; const p = K.C.box(c, a), q = K.C.box(c, to); if (h.still) h.at = [to]; else h.pull = [q.x - p.x, q.y - p.y]; }
    return {
      things: [K.propView(s), Object.assign({ id: 'g' + s.gd, img: 'x:ghost', act: 'idle', on: on ? 1 : 0, alpha: on ? .85 : s.reduced ? .42 : +(.42 + Math.sin(s.t / 260) * .1).toFixed(3) }, K.C.put(c, s.gd, s.gx, 0, c.pu, c.pu))],
      prog: { n: s.i, of: N }, hint: s.st === 'go' && h ? Object.assign(h, { to }) : null
    };
  }
});
