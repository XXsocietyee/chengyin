/* 摇：画着圈转，转得匀它才肯动，宠物跟着跳。照原型 play3d.js 的 turn。不会输。 */
const K = require('./_kit.js'), D = 22.5, NEED = [5, 7, 9];
const RY = -.18, turned = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/* 转的那一处：东西斜 .18 站着，前后也算上，照网页的 X.spot */
const spot = s => { const q = s.prop, o = K.T.SPIN[s.leg.thing]; if (!o) return [q.d - 1, q.x, q.top * .55]; const [a, y, b] = o.map(v => v * q.z), c = Math.cos(RY), n = Math.sin(RY); return [q.d - b * c + a * n, q.x + a * c + b * n, y]; };
module.exports = K.define('turn', {
  pu: 3.7,
  init(s) { Object.assign(s, { p: null, a0: null, sp: 0, v: 0, got: 0, ph: 0, n: 0, dir: 1, rot: 0, rv: 0 }); K.place(s, D, 1, 1); K.side(s, 15.4); },
  on: {},
  input(s, ev) {
    /* 绕着那一处画按绕它转了多少算，同网页；离得远看手指自己拐了多少，摇把靠边也画得开。来回蹭（一下拐太多）不算 */
    if (ev.type === 'down') { s.p = [ev.x, ev.y]; s.a0 = null; }
    else if (ev.type === 'move' && s.p) { const x = ev.x - s.p[0], y = ev.y - s.p[1]; if (Math.hypot(x, y) < 4) return; const a = Math.atan2(y, x), d = s.a0 == null ? 0 : turned(a, s.a0), c = K.C.px(s.cam, ...spot(s)), f = q => Math.atan2(q[1] - c.y, q[0] - c.x), w = turned(f([ev.x, ev.y]), f(s.p)); s.p = [ev.x, ev.y]; s.a0 = a; if (Math.abs(d) < 1.6) s.sp += w * d > 0 && Math.hypot(ev.x - c.x, ev.y - c.y) < 100 ? w : d; }
    else if (ev.type === 'up' || ev.type === 'cancel') s.p = s.a0 = null;
  },
  step(s, dt) {
    const need = NEED[s.lv]; s.v += (s.sp / dt - s.v) * Math.min(1, dt * 5); s.sp = 0;
    const av = Math.abs(s.v), ok = av > 2.6 && av < 11; s.rv = s.p ? s.v : K.near(s.rv, 0, 1 - Math.exp(-dt * 16), .05); s.rot += s.rv * dt;   // 画面上松手就停；算数的 v 照旧
    if (ok) s.got += dt; else if (av < 1) s.got = Math.max(0, s.got - dt * .25);
    s.ph += av * dt;
    if (s.ph > 1.7) { s.ph = 0; K.tone(s, K.note(s.n++, K.clamp(av / 6, .6, 1.5)), .32, .15); K.buzz(s, 'tick'); K.squash(s, -2.2); if (ok) { K.pose(s, s.n % 2 ? 'cheer' : 'poke', s.n % 2 ? 5 : 3); K.lean(s, s.dir = -s.dir); } else K.act(s, av >= 11 ? 'sad' : 'idle'); }
    if (s.got >= need) K.end(s, true);
  },
  view(s) {
    const p = spot(s), c = s.cam, u = K.cue(s, 'turn'), show = u >= 0, rot = show ? Math.sin(Math.min(1, u * 1.8) * Math.PI / 2) * 6.283 : s.rot, part = s.leg.part;
    const things = [K.propView(s, { mv: { a: +rot.toFixed(3), v: show ? 0 : +s.rv.toFixed(2), lift: K.clamp(s.got / NEED[s.lv], 0, 1) } })];
    /* 没有会转的地方，才把手里那块摆上去转 */
    if (part && !K.T.SPIN[s.leg.thing]) things.push(Object.assign({ id: 'part', img: 'p:' + part, rot: +rot.toFixed(3) }, K.C.put(c, p[0], p[1], p[2] - 1.7, 3.4, 3.4)));
    return { things, bar: K.clamp(s.got / NEED[s.lv], 0, 1), hint: K.hint(s, 'turn', K.spotAt(s, p[0], p[1], p[2])) };
  }
});
