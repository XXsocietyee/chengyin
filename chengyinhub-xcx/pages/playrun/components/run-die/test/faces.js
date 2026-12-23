/* 20 面 × 50 次，分四份各跑各的：part 0～3，宽 390、320、430、390 */
const test = require('node:test'), {assert, scene, rival, flush, until, shown, WAIT, makeDie, F} = require('./help');

module.exports = part => test(`20 面各 50 次，朝人的面就是 n，停的地方合格（${part + 1}/4）`, async () => {
  const W = [390, 320, 430, 390][part], H = [844, 640, 932, 844][part], S = scene({W, H}), riv = rival(S), a = riv.at(); let bad = 0, cut = 0, edge = 1e9, lap = 1e9;
  for (let n = part * 5 + 1; n <= part * 5 + 5; n++) for (let i = 0; i < 50; i++) {
    const K = makeDie(S, {luck: i % 6}); K.throw(i % 3 ? [Math.random() * 3 - 1.5, -Math.random() * 3] : null); if (WAIT[i % 5]) S.tick(WAIT[i % 5]);
    const {r} = await until(S, K.land(n)), s = shown(K.body, S.view), c = K.at();
    if (s.num !== n || r.face !== n || r.n !== n) bad++; if (K.log.cut) cut++;
    assert.ok(Math.abs(s.flat) < .02, '没贴平 ' + s.flat); edge = Math.min(edge, c.x - c.r, W - c.x - c.r); lap = Math.min(lap, Math.hypot(c.x - a.x, c.y - a.y) - c.r - a.r); assert.ok(c.y + c.r < H && c.y - c.r > 0);
    K.free();
  }
  assert.equal(bad, 0); assert.equal(cut, 0, '有没算出来、直接摆好的'); assert.ok(edge >= 12, '离边 ' + edge); assert.ok(lap >= 0, '压到对手 ' + lap);
  S.free();
});

