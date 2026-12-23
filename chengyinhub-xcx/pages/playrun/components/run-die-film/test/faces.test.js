const test = require('node:test'), {assert, world, flush, makeFilm, seeded} = require('./help');
/* 二十个数各 50 次：点数马上到、滚到一半到、等了很久才到，轮着来 */
const WAIT = [0, 60, 350, 1100, 2600];
test('land(n) 的 face 一定等于 n，画出来的那一格也是 n：20 × 50', async () => {
  const W = world(), K = makeFilm(W.S, {random: seeded(11)}), V = W.S.view; let worst = 0; await W.tick(1500);
  for (let i = 0; i < 1000; i++) {
    const n = 1 + i % 20; K.reset(); K.throw([(i % 7 - 3) / 6, -.3 - i % 5 * .5]); await W.tick(WAIT[Math.floor(i / 20) % 5]); let clip = ''; K.land(n); const {r, t} = await (async () => { const p = K.land(n); let q = 0, v = null; p.then(x => { v = x; }); while (!v && q < 5000) { await W.tick(1000 / 60); q += 1000 / 60; if (K.body.drawn.img) clip = K.body.drawn.img.name; } return {r: v, t: q}; })(); assert.equal(clip, `land-${n}.webp`, '落定放错了图'); assert.ok(K.body.drawn.cv, '停稳那一下静止图还没备好'); worst = Math.max(worst, t);
    assert.deepEqual(r, {n, face: n}); await W.tick(120); assert.equal(W.face(K.body), n); const a = K.at(); assert.ok(a.x - a.r > 4 && a.x + a.r < V.W - 4, '出界 ' + a.x); assert.ok(!K.log.cut, '是硬停的');
  }
  assert.ok(worst < 3200, '到点数以后太久 ' + worst); console.log('点数到了以后最久', Math.round(worst), '毫秒'); W.S.free(); await flush();
});
