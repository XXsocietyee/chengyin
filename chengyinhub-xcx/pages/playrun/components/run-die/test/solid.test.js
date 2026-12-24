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
test('刻痕认得每一面的上：有字的面带着字朝上的方向，和面垂直；棱上没有', () => {
  const seen = [], cv = F.canvas(), base = cv.getContext(), buf = []; cv.getContext = () => new Proxy({}, {get: (o, k) => k === 'bufferData' ? (t, d) => { buf.push(d); } : base[k]});
  const Q = scene({canvas: cv, look: 'paper'}), d = makeDie(Q, {}); d.body.layer.draw(Q.gl, Q.view); const {NUMF, dot} = require('../engine/geom'), n = NUMF.filter(Boolean).length; assert.equal(n, 20);
  const want = f => f.up.map(v => +v.toFixed(4)).join(); buf.filter(b => b && b.length % 3 === 0).forEach(b => { const s = new Set(); for (let i = 0; i < b.length; i += 3) s.add([b[i], b[i + 1], b[i + 2]].map(v => +v.toFixed(4)).join()); seen.push(s); });
  assert.ok(seen.some(s => s.has('0,0,0') && NUMF.filter(Boolean).every(f => s.has(want(f)))), '网格里没有字朝上的方向'); NUMF.filter(Boolean).forEach(f => assert.ok(Math.abs(dot(f.up, f.n)) < 1e-6)); Q.free();
});
test('取哪一格的字先取整：插值差一点点也不会串到隔壁那格（网页的 11 就是这样碎的）', () => {
  const src = fs(true); assert.ok(/floor\(f-\.5\)/.test(src)); assert.ok(!/float i=f-1\./.test(src));
  const cell = f => { const i = Math.floor(f - .5), r = Math.floor((i + .5) / 5); return [i - r * 5, r].join(); }; for (let n = 1; n <= 20; n++) for (const e of [-1e-3, 0, 1e-3]) assert.equal(cell(n + e), [(n - 1) % 5, Math.floor((n - 1) / 5)].join());
});
