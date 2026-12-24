/* 骰子是实心的：不混、只画正面、写深度；没有折射，画出来不透。返回时淡掉那一下才混 */
const test = require('node:test'), {assert, scene, makeDie, F} = require('./help'), {fs} = require('../engine/shader');
test('画骰子的时候：混合关着、只画正面、写深度；画完把只画正面收掉，别人不受影响', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const cv = F.canvas(), base = cv.getContext(), on = new Set(), seen = []; let write = null, watch = false;
    const mine = {enable: k => on.add(k), disable: k => on.delete(k), depthMask: v => { write = v; }, drawArrays: () => watch && seen.push([on.has('BLEND'), on.has('CULL_FACE'), on.has('DEPTH_TEST'), write])}; cv.getContext = () => new Proxy({}, {get: (o, k) => mine[k] || base[k]});
    const S = scene({canvas: cv, look}), d = makeDie(S, {}), gl = S.gl; for (let i = 0; i < 90; i++) S.tick(16); watch = true;
    d.body.layer.draw(gl, S.view); assert.deepEqual(seen, [[false, true, true, true]]); assert.ok(!on.has('CULL_FACE')); d.body.U.op = .5; d.body.layer.draw(gl, S.view); assert.equal(seen[1][0], true, '淡掉那一下要混'); S.free();
  }
});
test('着色器里没有折射', () => { for (const v of [true, false]) assert.ok(!/refract\(/.test(fs(v))); });
