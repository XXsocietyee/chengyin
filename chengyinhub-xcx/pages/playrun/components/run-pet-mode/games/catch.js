/* 接：风把纸吹散了，带着宠物去接，别让水滴沾上。接到七成就赢。照原型 play3d.js 的 grabs。 */
const K = require('./_kit.js'), BIG = 1.15;
module.exports = K.define('catch', {
  pu: 4.2,
  init(s, leg) { const d = K.C.distRow(s.cam, .94); Object.assign(s, { d, lim: s.cam.wide(d) / 2 - 1.4, all: K.clamp(leg.count || 10, 3, 20), tx: 0, n: 0, nx: .7, stun: 0, sent: 0, ids: 0, its: [] }); K.place(s, 31, 0, 1); s.pet.d = d; s.pet.x = 0; },
  on: {},
  input(s, ev) { if (ev.type === 'down' || ev.type === 'move') s.tx = K.clamp(K.C.toX(s.cam, ev.x, s.d), -s.lim, s.lim); },
  step(s, dt) {
    const L = s.lim, p = s.pet; s.nx -= dt;
    if (s.nx < 0 && s.sent < s.all) {
      const bad = K.rnd(s) < [.2, .3, .38][s.lv]; s.nx = [.95, .75, .6][s.lv] * (.75 + K.rnd(s) * .5) * (bad ? .6 : 1); if (!bad) s.sent++;
      s.its.push({ id: ++s.ids, bad: bad ? 1 : 0, x0: bad ? (K.rnd(s) * 2 - 1) * L * .9 : (p.x > 0 ? -1 : 1) * L * (.72 + K.rnd(s) * .26), x: 0, y: 19, v: bad ? 7 : 3.6 + s.lv, p: K.rnd(s) * 6 });
    }
    if (!s.touched) s.sent = s.its.filter(q => !q.bad).length;   // 还没人玩：纸照样飘，漏掉的不算数
    s.stun -= dt; if (s.stun <= 0) { if (Math.abs(s.tx - p.x) > .3) K.go(s, s.tx, s.d, dt, 32); else { p.v = 0; if (!K.busy(s)) K.act(s, 'idle'); } }
    s.its = s.its.filter(q => {
      if (q.bad) q.v += 12 * dt; q.y -= q.v * dt; q.p += dt; q.x = q.bad ? q.x0 : K.clamp(q.x0 + Math.sin(q.p * 1.9) * L * .16, -L, L);
      const hit = q.y < 4.4 && q.y > .4 && Math.abs(q.x - p.x) < Math.min(2.1, L * .48); if (!hit) { if (q.y <= .3 && q.bad) K.puff(s, s.d - .4, q.x, 2, { wet: 1 }); return q.y > .3; }
      if (q.bad) { s.stun = .7; s.n = Math.max(0, s.n - 1); K.act(s, 'sad', 700); K.squash(s, -6); K.puff(s, s.d - .4, q.x, 4, { wet: 1, up: 4 / s.cam.pu }); K.tone(s, 130, .3, .2); K.buzz(s, 'stomp'); } else { s.n++; K.squash(s, -2.6); K.tone(s, K.note(s.n), .16, .14); K.buzz(s, 'tick'); }
      return false;
    });
    if (s.sent >= s.all && !s.its.some(q => !q.bad)) K.end(s, s.n >= Math.ceil(s.all * .7));
  },
  view(s) {
    const img = K.T.itemImg(s.leg.item || s.leg.carry || 'card'), things = [K.propView(s)], [iw, ih] = K.T.itemBox(img).map(v => v * BIG);
    s.its.forEach(q => things.push(Object.assign({ id: 'i' + q.id, img: q.bad ? 'x:drop' : img, shadow: 1, ...(q.bad ? null : { rot: +(-Math.cos(q.p * 1.9) * .5).toFixed(3), sx: +Math.cos(Math.sin(q.p * 1.3) * .6).toFixed(3), sy: +Math.cos(Math.sin(q.p * 2.3) * .7 - .3).toFixed(3) }) }, K.C.put(s.cam, s.d - .4, q.x, Math.max(.1, q.y - (q.bad ? .8 : ih / 2)), q.bad ? 1.1 : iw, q.bad ? 1.9 : ih))));
    return { things, prog: { n: s.n, of: s.all, need: Math.ceil(s.all * .7) }, hint: K.hint(s, 'side', K.spotAt(s, s.d - 1, 0, 1.2)) };
  }
});
