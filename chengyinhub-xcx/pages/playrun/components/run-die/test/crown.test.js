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
