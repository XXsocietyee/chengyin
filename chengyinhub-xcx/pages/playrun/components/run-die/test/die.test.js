const test = require('node:test'), {assert, seed, frozen, reach, scene, rival, flush, until, shown, WAIT, makeDie, F} = require('./help'), {performance} = require('node:perf_hooks');

test('等 6 秒：一直在滚，没有两段一样；到了以后 3.2 秒内停', async () => {
  const S = scene(), K = makeDie(S), hop = []; let t = 0; K.on(k => k === 'hit' && hop.push(t)); K.throw([.4, -1.4]); const P = [];
  for (; t < 6000; t += 1000 / 60) { S.tick(1000 / 60); P.push([K.body.p.slice(), K.body.q.slice()]); }
  assert.equal(K.state, 'roll'); assert.ok(hop.length > 8);
  // 新的刚体会在原地打转一小会儿再弹起来：位置不动、每帧也转不到 1 度，才是停住了
  const turn = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.reduce((m, v, j) => m + v * b[j], 0)))) * 180 / Math.PI;
  let still = 0; for (let i = 30; i < P.length; i++) { const d = Math.hypot(...[0, 1, 2].map(j => P[i][0][j] - P[i - 1][0][j])); still = d < .02 && turn(P[i][1], P[i - 1][1]) < 1 ? still + 1 : 0; assert.ok(still < 8, '停住了'); }
  for (let lag = 20; lag < 180; lag++) { let m = 0; for (let i = 60; i + lag < P.length; i += 3) m += Math.hypot(...[0, 1, 2].map(j => P[i][0][j] - P[i + lag][0][j])); assert.ok(m / ((P.length - lag - 60) / 3) > .8, '在重复 ' + lag); }
  const {t: rest} = await until(S, K.land(13)); assert.ok(rest < 3200, '停得太久 ' + rest); S.free();
});

test('接上去、停下来都没有硬扭：每帧位置和朝向都连着', async () => {
  const S = scene(); let worst = 0, last = 0;
  for (let i = 0; i < 60; i++) {
    const K = makeDie(S); K.throw([Math.random() - .5, -1.2]); S.tick(WAIT[i % 5]); let done = false, r = []; K.land(1 + i % 20).then(() => { done = true; }); let p = K.body.p.slice();
    while (!done) { S.tick(1000 / 120); await flush(); const q = K.body.p; worst = Math.max(worst, Math.hypot(...[0, 1, 2].map(j => q[j] - p[j]))); p = q.slice(); r.push(K.body.q.slice()); }
    const tail = r.slice(-10); for (let j = 1; j < tail.length; j++) last = Math.max(last, 2 * Math.acos(Math.min(1, Math.abs(tail[j].reduce((s, v, k) => s + v * tail[j - 1][k], 0))))); K.free();
  }
  assert.ok(worst < .5, '跳了一下 ' + worst); assert.ok(last < .06, '最后扭了一下 ' + last); S.free();
});

test('算得快：平均每帧 ≤ 2 毫秒，一次不超过 16 毫秒', () => frozen(async () => {
  // 引擎自己看表限时，电脑忙时每帧少算几步，三遍帧数就对不上。表停住，只剩步数上限：每帧都算满，量出来只会更慢
  // 同一套输入跑三遍，每一帧取最快的那次：引擎真慢，三遍都慢；电脑忙被抢走的只慢一遍
  const best = [], rnd = Math.random; let seed = 1;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  try { for (let r = 0; r < 3; r++) {
    seed = 1;
    const S = scene(), warm = makeDie(S); warm.throw(); S.tick(50); await until(S, warm.land(3)); warm.free(); let id = 0;
    for (let i = 0; i < 24; i++) { const K = makeDie(S); K.throw(); let done = false; for (let k = 0; k < (i % 4) * 25; k++) S.tick(1000 / 60); K.land(1 + i % 20).then(() => { done = true; }); while (!done) { const a = performance.now(); S.tick(1000 / 60); const d = performance.now() - a; best[id] = Math.min(d, best[id] === undefined ? d : best[id]); id++; await flush(); } K.free(); }
    if (r) assert.equal(id, best.length, '每遍帧数一样'); S.free();
  } } finally { Math.random = rnd; }
  const sum = best.reduce((a, d) => a + d, 0), top = Math.max(...best); console.log('每帧平均', (sum / best.length).toFixed(2), '最慢', top.toFixed(1), '毫秒'); assert.ok(sum / best.length <= 2); assert.ok(top <= 16);
}));

test('太久没回来：弹回手里，能再扔；点数到了就不收', async () => {
  const S = scene(), K = makeDie(S), set = []; K.on((k, d) => k === 'settle' && set.push(d.n)); K.throw(); S.tick(8000); assert.equal(K.state, 'roll');
  const {t} = await until(S, K.abort()); assert.ok(t < 800); assert.equal(K.state, 'idle'); assert.ok(Math.abs(K.pos.x - K.home.x) < 1e-6 && Math.abs(K.pos.z - K.home.z) < 1e-6);
  K.throw(); const p = K.land(9); assert.equal(K.land(9), p); K.abort(); assert.deepEqual((await until(S, p)).r, {n: 9, face: 9}); assert.deepEqual(set, [9]); assert.equal(K.land(9), p); await flush(); assert.deepEqual(set, [9]); S.free();
});

test('点一下快进：到了就停好；没到先记着', async () => {
  const S = scene(), K = makeDie(S); K.throw(); S.tick(100); K.skip(); assert.equal(K.state, 'roll'); const {r, t} = await until(S, K.land(17)); assert.equal(t, 0); assert.equal(r.face, 17); assert.equal(shown(K.body, S.view).num, 17);
  K.reset(); K.throw(); S.tick(100); const p = K.land(4); S.tick(900); K.skip(); assert.equal((await until(S, p)).r.face, 4); assert.equal(shown(K.body, S.view).num, 4); S.free();
});

test('减弱动态：不滚不跳，直接到结果，settle 照发', async () => {
  const S = scene({reduced: true}), K = makeDie(S), ev = []; K.on(k => ev.push(k)); K.throw([1, -2]); const p0 = K.body.p.slice(); S.tick(500); assert.deepEqual(K.body.p, p0); const {r, t} = await until(S, K.land(12)); assert.equal(t, 0); assert.equal(r.face, 12); assert.equal(shown(K.body, S.view).num, 12); assert.deepEqual(ev, ['settle']);
  await K.luck(3); await K.face('27'); K.reset(); await K.turn(0); K.wait(true); S.tick(100); assert.ok(K.body.U.heat > .5); K.wait(false); K.throw(); await K.abort(); assert.equal(K.state, 'idle'); S.free();
});

/* 175 起的六个种子是以前偶尔失败的那几次：对手那颗原地滚完，量屏幕上挪了多少。
   一半是测试写错：圈在地上，骰子滚远了，同一个地方在屏幕上本来就会往中间挪几个像素，量屏幕量不准。
   一半是真的：停稳时要把数字转正，贴着圈边转，有个角会探出去 0.05 个骰子。现在改成量地上：每个角都不许出圈，一点余量不留。 */
for (const n of [1, 2, 3, 175, 231, 400, 481, 130, 211]) test('幸运、换字、转身、拎、对手那颗（种子 ' + n + '）', () => frozen(async () => {
  seed(n);
  const S = scene(), K = makeDie(S), R = rival(S); S.tick(1500);
  for (let n = 0; n <= 5; n++) { await until(S, K.luck(n)); assert.equal(K.body.U.lk, n); assert.equal(K.body.U.au > .99, n === 5, '只有满 5 颗是金色'); }
  let v = K.luck(0, {burn: 1}); S.tick(300); assert.ok(K.body.U.burn > .2); await until(S, v); assert.equal(K.body.U.lk, 0); assert.equal(K.body.U.burn, 0);
  await until(S, K.turn(3)); assert.equal(shown(K.body, S.view).num, 3); await until(S, K.turn(0)); assert.equal(shown(K.body, S.view).num, 20);
  await until(S, K.face('27')); assert.equal(K.body.U.hasO, 1); await until(S, K.face(null));
  K.grab(); for (let i = 0; i < 60; i++) { K.spin(6, 2); K.carry({x: 300, y: 500}, 1 / 60); S.tick(1000 / 60); } const a = K.at(); assert.ok(Math.abs(a.x - 300) < 6 && Math.abs(a.y - 500) < 6, JSON.stringify(a)); assert.ok(K.body.U.heat > .17, K.body.U.heat);   // 比放着时（最多 .15）亮；拎着最亮 .4，照网页
  K.throw([0, -1]); assert.equal((await until(S, K.land(20))).r.face, 20); K.glow(true); assert.deepEqual(K.body.U.res.map(q => Math.round(q * 255)), [255, 194, 51]);
  const w0 = R.body.p[0]; R.hop(9); S.tick(80); assert.ok(R.body.p[1] > 1.34 * 1.7); await until(S, R.roll(5)); assert.equal(R.n, 5); assert.equal(shown(R.body, S.view).num, 5); assert.ok(reach(R.body, w0) <= 2.6, '有个角滚出自己那一圈 ' + reach(R.body, w0)); { const a = R.at(); assert.ok(Math.min(a.x - a.r, 390 - a.x - a.r) >= 12); } await until(S, R.roll(24)); assert.equal(R.n, 24); S.free();
}));

test('该你扔了：自己抬一下、往前送一下，再回原处', () => {
  const S = scene(), K = makeDie(S); assert.equal(K.hint(.05), false); S.tick(1500); const p = K.body.p.slice(); assert.equal(K.hint(.4), false, '半路不能突然跳上去'); for (let u = 0; u <= .5; u += .05) assert.equal(K.hint(u), true); assert.ok(K.body.p[1] > p[1] + 1 && K.body.p[2] < p[2] - .8); K.hint(0); assert.deepEqual(K.body.p, p); S.free();
});

test('连建连拆 30 次：贴图、程序、缓冲、钟都不剩', async () => {
  const C = F.canvas(), T = F.clock(), left = [];
  for (let i = 0; i < 30; i++) {
    const S = scene({canvas: C, clock: T}); S.start(); const K = makeDie(S, {luck: 2}), R = rival(S); T.run(30); K.throw(); T.run(30); if (i % 3) { K.land(7); T.run(30); } if (i % 2) { K.free(); R.free(); }
    K.face('25'); S.free(); S.free(); K.free(); assert.equal(S.size.owned, 0); left.push(Object.values(C.live).reduce((a, b) => a + b, 0)); assert.equal(T.pending, 0);
  }
  assert.ok(left.every(n => n === 0), left.join());
  const S = scene({canvas: C}); S.tick(400); let n0; for (let i = 0; i < 30; i++) { const K = makeDie(S); S.tick(900); K.face('25'); S.tick(300); K.free(); if (!i) n0 = S.size.owned; } assert.equal(S.size.owned, n0); S.free();
});

test('镜头：投影和矩阵说的是同一个地方；画布按统一的倍数', () => {
  const S = scene({canvas: F.canvas(), W: 430, H: 932, dpr: 3}), V = S.view; V.dz = 1.3; V.dx = -.7; const m = V.matrix(), p = [2, 3, -20], c = [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]), q = V.proj(...p);
  assert.ok(Math.abs((c[0] / c[2] + 1) / 2 * 430 - q.x) < 1e-3 && Math.abs((1 - c[1] / c[2]) / 2 * 932 - q.y) < 1e-3); assert.ok(S.dpr === require('../../../core/canvas.js').moveScale(430, 932)); const g = V.ground(V.dist(600), 0); assert.ok(Math.abs(V.proj(...g).y - 600) < 1e-6); S.free();
});
test('画得慢：骰子的画布自己一档档降到 2 倍，位置不变；下一格照样画满', () => {
  const scale = require('../../../../../utils/canvas-scale.js'), was = global.wx; global.wx = {getWindowInfo: () => ({pixelRatio: 3})}; scale.forget();
  try {
    let ms = 0, next = null; const clock = {now: () => ms, raf: f => { next = f; return 1; }, caf() { next = null; }}, cv = F.canvas(), S = require('../engine/scene').createScene({canvas: cv, W: 407, H: 888, dpr: 3, look: 'stardust', pal: 'default', clock});
    const at = S.view.proj(0, 0, 0).x; assert.equal(cv.height, 888 * 3); S.start(); for (let i = 0; i < 140; i++) { ms += 28; next(); } assert.equal(cv.height, 888 * 2); assert.equal(S.dpr, 2); assert.equal(S.view.proj(0, 0, 0).x, at); S.free();
  } finally { global.wx = was; scale.forget(); }
});
test('数字图整个小程序只算一次：第二个场景直接用，换了外观才清', () => {
  const G = require('../engine/glyph'), {createScene} = require('../engine/scene'), F = require('./fake'); G.forget();
  let n = 0; const mk = look => { const S = createScene({canvas: F.canvas(), W: 390, H: 844, dpr: 1, look, pal: 'default', clock: F.clock(), reduced: true, canvas2d: null}), sh = S.share; S.share = (k, f) => sh(k, /^g\d\|/.test(k) ? () => { const d = f(); seen.add(d); return d; } : f); return S; }, seen = new Set();
  const run = look => { const S = mk(look); G.atlas(S, S.skin.kind, 20).work(1e9); S.free(); }; run('paper'); n = seen.size; assert.ok(n >= 20); run('paper'); assert.equal(seen.size, n); run('cyber'); assert.ok(seen.size > n); G.forget();
});
