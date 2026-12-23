/* 摇：画着圈转，转得匀它才肯动，宠物跟着跳。照原型 play3d.js 的 turn。
   原型没有输：这里加了 40 秒的上限，到了还没摇动就算没成。 */
const K = require('./_kit.js'), D = 22.5, NEED = [5, 7, 9];
const spot = s => [s.prop.d, s.prop.x + s.prop.spin[0], s.prop.spin[1]];
module.exports = K.define('turn', {
  max: 40000,
  init(s) { Object.assign(s, { p: null, a0: null, sp: 0, v: 0, got: 0, ph: 0, n: 0, dir: 1, rot: 0 }); K.place(s, D, 1, 1); K.side(s, 15.4); },
  on: {},
  input(s, ev) {
    /* 看手指自己拐了多少，在哪儿画圈都算：小屏上摇把靠边，绕着它画不开。来回蹭（一下拐太多）不算 */
    if (ev.type === 'down') { s.p = [ev.x, ev.y]; s.a0 = null; }
    else if (ev.type === 'move' && s.p) { const x = ev.x - s.p[0], y = ev.y - s.p[1]; if (Math.hypot(x, y) < 4) return; const a = Math.atan2(y, x), d = s.a0 == null ? 0 : Math.atan2(Math.sin(a - s.a0), Math.cos(a - s.a0)); s.p = [ev.x, ev.y]; s.a0 = a; if (Math.abs(d) < 1.6) s.sp += d; }
    else if (ev.type === 'up' || ev.type === 'cancel') s.p = s.a0 = null;
  },
  step(s, dt) {
    const need = NEED[s.lv]; s.v += (s.sp / dt - s.v) * Math.min(1, dt * 5); s.sp = 0;
    const av = Math.abs(s.v), ok = av > 2.6 && av < 11; s.rot += s.v * dt;
    if (ok) s.got += dt; else if (av < 1) s.got = Math.max(0, s.got - dt * .25);
    s.ph += av * dt;
    if (s.ph > 1.7) { s.ph = 0; K.tone(s, K.note(s.n++, K.clamp(av / 6, .6, 1.5)), .32, .15); K.buzz(s, 'tick'); K.squash(s, -2.2); if (ok) { K.pose(s, s.n % 2 ? 'cheer' : 'poke', s.n % 2 ? 5 : 3); K.lean(s, s.dir = -s.dir); } else K.act(s, av >= 11 ? 'sad' : 'idle'); }
    if (s.got >= need) K.end(s, true);
  },
  view(s) {
    const p = spot(s), c = s.cam, show = K.demoing(s), rot = show ? Math.sin(Math.min(1, (s.t % 1400) / 1000) * Math.PI / 2) * 6.283 : s.rot, part = s.leg.part;
    const things = [K.propView(s, { mv: { a: +rot.toFixed(3), v: show ? 0 : +s.v.toFixed(2), lift: K.clamp(s.got / NEED[s.lv], 0, 1) } })];
    /* 没有会转的地方，才把手里那块摆上去转 */
    if (part && !K.T.SPIN[s.leg.thing]) things.push(Object.assign({ id: 'part', img: 'p:' + part, rot: +rot.toFixed(3) }, K.C.put(c, p[0], p[1], p[2] - 1.7, 3.4, 3.4)));
    return { things, bar: K.clamp(s.got / NEED[s.lv], 0, 1), hint: K.hint(s, 'turn', K.spotAt(s, p[0], p[1], p[2])) };
  }
});
