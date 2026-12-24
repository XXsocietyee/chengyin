const test = require('node:test'), {assert, scene, until, flush, makeDie} = require('./help');

test('掷出 20：停稳那一刻朝人的那一面已经压黑、数字已经亮；别的点数不亮；再掷就收掉', async () => {
  const S = scene();
  for (const n of [20, 7]) {
    const K = makeDie(S); let at = null; K.on(k => { if (k === 'settle') at = K.body.U.cr; }); K.throw([.2, -1.4]); await until(S, K.land(n));
    n === 20 ? assert.ok(at > .9, '停稳时才 ' + at) : assert.equal(at, 0); assert.equal(K.body.U.face, n);
    S.tick(1800); K.glow(n === 20 ? 'crit' : true); S.tick(700); n === 20 ? assert.ok(K.body.U.cr > .99) : assert.equal(K.body.U.cr, 0);
    K.reset(); S.tick(1200); assert.ok(K.body.U.cr < .01); K.free();
  }
  S.free();
});
test('末世滚着的字：0.15 秒烧起来，停住以前别的面先暗好，要停的那一面一直亮；别的主题不烧', async () => {
  for (const look of ['survival', 'cyber']) {
    const S = scene({look}), K = makeDie(S), U = K.body.U; S.tick(1500); K.throw([0, -1]); const p = K.land(7); let r = null; p.then(q => { r = q; }); S.tick(160); const up = [U.rn, U.ro]; let was = 1, last = up; for (let i = 0; i < 300 && !r; i++) { if (U.rf === 7) { assert.ok(U.ro <= was + 1e-6, '只会越来越暗'); was = U.ro; } last = [U.rn, U.ro]; S.tick(16); await null; await null; }
    assert.ok(r); if (look === 'cyber') { assert.deepEqual([...up, ...last], [0, 0, 0, 0]); } else { assert.ok(up[0] > .99 && up[1] > .99, up.join()); assert.ok(last[0] > .99 && last[1] < .05, last.join()); S.tick(700); assert.ok(U.rn < .01 && U.lit > .9); } S.free();
  }
});
test('另外三套：停住前半秒那一面自己亮起来，只增不减，停稳那一刻已经满了，停稳以后不掉；滚的前半段不亮；末世不走这条', async () => {
  for (const look of ['paper', 'stardust', 'cyber', 'survival']) for (const n of [1, 14, 15]) {
    const S = scene({look}), K = makeDie(S), U = K.body.U; S.tick(1500); K.throw([.2, -1.4]); let at = null; K.on(k => { if (k === 'settle') at = [U.lit, U.face]; }); const p = K.land(n), log = []; let r = null; p.then(q => { r = q; });
    for (let i = 0; i < 400 && !r; i++) { log.push(U.lit); S.tick(1000 / 60); await flush(); } assert.ok(r);
    if (look === 'survival') { assert.ok(at[0] < .01); S.free(); continue; }
    assert.deepEqual(at, [1, n]); const from = log.findIndex(v => v > .001), ms = (log.length - from) * 1000 / 60; assert.ok(ms > 380 && ms < 560, look + n + ' 提前 ' + ms); assert.ok(log[log.length - 4] > .97, '最后几帧才亮 ' + log.slice(-6));
    for (let i = from + 1; i < log.length; i++) assert.ok(log[i] >= log[i - 1] - 1e-6); for (let i = 0; i < 60; i++) { S.tick(1000 / 60); assert.ok(U.lit > .99, '停稳后又暗了'); }
    K.reset(); S.tick(1200); assert.ok(U.lit < .01); K.throw(); S.tick(100); K.land(9); K.skip(); assert.equal(U.lit, 1, '点一下快进也一样'); S.free();
  }
});
