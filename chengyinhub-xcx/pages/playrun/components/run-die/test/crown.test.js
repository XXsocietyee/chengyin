const test = require('node:test'), {assert, scene, until, makeDie} = require('./help');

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
