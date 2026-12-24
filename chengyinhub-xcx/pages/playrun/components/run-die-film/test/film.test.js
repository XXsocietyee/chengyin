const test = require('node:test'), {assert, world, flush, DT, makeFilm, restFilm, sheets, seeded} = require('./help'), {check} = require('../engine/art'), {FC} = require('../../run-die/engine/geom');
const go = async (o, q) => { const W = world(o), K = makeFilm(W.S, {random: seeded(5), ...q}), ev = []; K.on((k, d) => ev.push([k, d])); await W.tick(1500); return {W, K, ev, B: K.body}; };

test('松手就滚；等 20 秒一直在动，没有两段一样，也不出界', async () => {
  const {W, K, B, ev} = await go(); K.throw([.3, -1.5]); const P = []; let f0 = 0;
  await W.tick(20000, () => { P.push([...B.p, B.angle, B.drawn.f]); if (B.drawn.id === 'loop') f0++; const a = K.at(); assert.ok(a.x > a.r * .8 && a.x < 390 - a.r * .8); });
  assert.ok(f0 > P.length - 3, '第一帧就该换成 loop'); assert.equal(K.state, 'roll'); { const c = k => ev.filter(e => e[0] === k).length; assert.ok(c('hit') > 18, c('hit')); assert.ok(c('flick') >= 5, '宠物没来拨'); assert.equal(c('throw'), 1); }
  { let last = 2; for (const [k, d] of ev) { if (k === 'throw' || k === 'flick') last = 2; if (k === 'hit' && !d.wall) { assert.ok(d.k < last, '后一下比前一下重'); last = d.k; } } }   // 没人碰它就只会越来越低
  { let up = 0, top = 9, y0 = 0; const hop = []; for (const p of P) { if (p[1] > y0) up = 1; else if (up && p[1] < y0) { hop.push(y0); up = 0; } y0 = p[1]; } top = (hop[0] - K.r) / 4.1; assert.ok(top > 2 && top < 3.5, '抛得不够高 ' + top); }
  let still = 0; for (let i = 1; i < P.length; i++) { still = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]) < .02 ? still + 1 : 0; assert.ok(still < 6); }
  for (let lag = 20; lag < 600; lag++) { let m = 0, c = 0; for (let i = 60; i + lag < P.length; i += 3) { m += Math.hypot(...[0, 1, 2].map(j => P[i][j] - P[i + lag][j])); c++; } assert.ok(m / c > .8, '在重复 ' + lag); }
  const {r} = await W.until(K.land(6)); assert.equal(r.face, 6); W.S.free();
});

test('接缝：loop 转完一圈才接 land 的第 0 帧；位置、角度都连着，停稳时角度是正的', async () => {
  for (let i = 0; i < 40; i++) {
    const {W, K, B} = await go({}, {random: seeded(100 + i)}); K.throw([i % 5 / 5 - .4, -1.4]); await W.tick(i * 70); let done = false, last = null, seam = 0, step = 0, turn = 0; const p = K.land(1 + i % 20); p.then(() => { done = true; });
    while (!done) { await W.tick(DT); const q = {p: B.p.slice(), a: B.angle, d: B.drawn}; if (last) { step = Math.max(step, Math.hypot(...q.p.map((v, j) => v - last.p[j]))); if (!done) turn = Math.max(turn, Math.abs(q.a - last.a)); if (last.d.id === 'loop' && /^land/.test(q.d.id)) { seam++; assert.ok(last.d.f >= 28, '从第 ' + last.d.f + ' 帧跳走'); assert.ok(q.d.f <= 1); } } last = q; }
    assert.equal(seam, 1); assert.ok(step < 1.2, '跳了一下 ' + step); assert.ok(turn < .3, '扭了一下 ' + turn); assert.equal(B.angle, 0); W.S.free();
  }
});

test('替身的 land 第 0 帧就是 loop 第 0 帧；清单合格', () => {
  const m = sheets.manifest('paper', 'red'); assert.deepEqual(check(m, 'paper-red'), []);
  for (let n = 1; n <= 20; n++) { const a = sheets.landing(n, 0), b = sheets.turn(0); assert.ok(Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)) > .9999); }
  m.sets['paper-red'].face[3].index = 3; m.sets['paper-red'].loop.sheets.push('x'); delete m.sets['paper-red'].land[9]; assert.equal(check(m, 'paper-red').length, 3); assert.equal(check(m, 'cyber-red').length, 1);
});

test('图还没来：站着能继续玩，到了就接着滚，点数到了直接出结果', async () => {
  const {W, K, B} = await go({net: () => ({late: 60000})}); assert.equal(B.drawn.id[0], '*'); K.throw([.4, -1.4]); await W.tick(900, () => assert.ok(!/loop|land/.test(B.drawn.id)));
  const a = await W.until(K.land(13)); assert.ok(a.t < 200); assert.equal(a.r.face, 13); await W.tick(200); assert.equal(W.face(B), 13); W.S.free();
  const b = await go({net: n => /loop/.test(n) ? {late: 2300} : {}}); b.K.throw([.4, -1.4]); await b.W.tick(700); assert.ok(b.B.drawn.id !== 'loop'); await b.W.tick(900); assert.equal(b.B.drawn.id, 'loop'); assert.equal((await b.W.until(b.K.land(2))).r.face, 2); b.W.S.free();
});

test('下载失败、一直不回、图不全：都有结果，都不卡', async () => {
  const bad = sheets.manifest('stardust', 'default'); bad.sets['stardust-default'].face[7].index = 7;   // 7 和 8 指着同一格
  for (const [o, most] of [[{net: () => ({fail: true})}, 200], [{net: () => ({never: true})}, 200], [{net: n => ({fail: /^land/.test(n)})}, 800], [{net: n => ({never: /^land/.test(n)})}, 2600], [{net: n => ({fail: /^face/.test(n)})}, 3200], [{none: true}, 200], [{manifest: bad}, 3200], [{manifest: {}}, 200]]) {
    const {W, K, B, ev} = await go(o); for (const n of [7, 8, 20]) { K.reset(); K.throw([.2, -1]); await W.tick(1300); const {r, t} = await W.until(K.land(n)); assert.deepEqual(r, {n, face: n}); assert.ok(t <= most, t + ' > ' + most); await W.tick(250); assert.equal(W.face(B), n); }
    assert.equal(ev.filter(e => e[0] === 'settle').length, 3); W.S.free();
  }
});

test('同时在用的大图不超过三张，地面一直留着；连掷、重掷、变色、两颗一起也一样；收掉以后一张不剩', async () => {
  const {W, K} = await go({net: () => ({late: 180})}, {luck: 3}), F = W.S.view.dist(W.S.view.Y(.4)) - 5, R = restFilm(W.S, {n: 16, d: F, x: 3, scale: 1.34});
  for (let i = 0; i < 12; i++) { K.throw(); await W.tick(i * 90); await W.until(K.land(1 + i)); K.glow(i % 2 === 0); R.glow(i % 2 === 1); K.face('2' + i % 9); await W.tick(300); await W.until(R.roll(i + 9)); K.reset(); if (i === 6) K.luck(0, {burn: true}); }
  assert.equal(W.S.art.peak, 3); assert.ok(W.S.art.ground.img); W.S.free(); assert.equal(W.S.art.inUse, 0); assert.ok(W.asked.length > 12);
});

test('减弱动态：不滚，直接到结果，settle 照发', async () => {
  const {W, K, B, ev} = await go({reduced: true}); K.throw([1, -2]); const p = B.p.slice(); await W.tick(500); assert.deepEqual(B.p, p); const {r, t} = await W.until(K.land(12)); assert.equal(t, 0); assert.equal(r.face, 12); await W.tick(60); assert.equal(W.face(B), 12); assert.deepEqual(ev, [['settle', {n: 12}]]);
  await K.luck(3); await K.face('27'); K.reset(); assert.equal(K.hint(0), true); K.wait(true); await K.turn(2); K.throw(); await K.abort(); assert.equal(K.state, 'idle'); W.S.free();
});

test('接口和 makeDie 一样：拎、甩、收回、快进、幸运、转身、换字、亮、事件', async () => {
  const {W, K, B, ev} = await go(), real = require('./help').D.makeDie(require('./help').createScene({canvas: null, W: 390, H: 844, look: 'stardust', pal: 'default', clock: W.clock}));
  Object.keys(real).forEach(k => assert.ok(k in K, '少了 ' + k)); assert.ok(Math.abs(K.at().x - real.at().x) < 1 && Math.abs(K.at().r - real.at().r) < 1 && K.r === real.r);
  const p = B.p.slice(); assert.equal(K.hint(0), true); K.hint(.05); K.hint(.5); assert.ok(B.p[1] > p[1] + 1); K.hint(0); assert.deepEqual(B.p, p);
  K.grab(); for (let i = 0; i < 70; i++) { K.spin(6, 2); K.carry({x: 300, y: 500}, 1 / 60); await W.tick(DT); } assert.ok(Math.abs(K.at().x - 300) < 6 && Math.abs(K.at().y - 500) < 6); assert.equal(B.drawn.id, 'loop');
  K.throw([0, -1]); await W.tick(8000); assert.ok((await W.until(K.abort())).t < 800); assert.equal(K.state, 'idle'); assert.ok(Math.abs(K.pos.x - K.home.x) < 1e-6); await W.tick(200); assert.equal(W.face(B), 20);
  K.throw(); await W.tick(100); K.skip(); assert.equal(K.state, 'roll'); let q = await W.until(K.land(17)); assert.equal(q.t, 0); assert.equal(q.r.face, 17); K.reset(); K.throw(); const l = K.land(9); assert.equal(K.land(9), l); assert.equal(K.abort(), l); await W.tick(700); K.skip(); assert.equal((await W.until(l)).r.face, 9); await W.tick(120); assert.equal(W.face(B), 9);
  await assert.rejects(world().S && makeFilm(world().S, {}).land(21)); ev.length = 0; K.reset(); K.throw(); await W.until(K.land(4)); assert.deepEqual(ev.find(e => e[0] === 'slow')[1].near.slice(-1), [4]); assert.equal(ev[0][0], 'throw'); assert.equal(ev.find(e => e[0] === 'hit')[1].i, 0); assert.equal(ev.filter(e => e[0] === 'settle').length, 1);
  const near = ev.find(e => e[0] === 'slow')[1].near, f = n => FC.find(c => c.num === n); assert.equal(f(near[0]).v.filter(i => f(4).v.includes(i)).length, 2);
  K.glow(true); await W.tick(400); assert.match(B.drawn.cv.from.name, /face-ok/); K.glow(false); await W.tick(400); assert.match(B.drawn.cv.from.name, /face-no/); K.glow('crit'); await W.tick(400); assert.ok(!/crit/.test(B.drawn.cv.from.name), '没有另外的 face-crit'); K.luck(5); K.glow('luck'); await W.tick(700); assert.match(B.drawn.cv.from.name, /face-luck/); assert.equal(W.face(B), 4); K.luck(0, {ms: 0}); K.glow(null); await W.until(K.face('27')); await W.tick(DT); assert.equal(B.drawn.text, '27'); await W.until(K.face(null)); await W.tick(DT); assert.equal(B.drawn.text, null);
  for (let n = 1; n <= 5; n++) { await W.until(K.luck(n)); await W.until(K.turn(n)); await W.tick(200); assert.match(B.drawn.cv.from.name, /wait/); assert.equal(W.face(B), n === 5 ? 'cap' : n); } await W.until(K.luck(0, {burn: true})); await W.until(K.turn(0)); await W.tick(200); assert.equal(W.face(B), 20); K.free(); W.S.free();
});

test('对手那颗：蹦、换数、超过 20 的数、熄灭；玩家那颗不压上去', async () => {
  const {W, K} = await go(), V = W.S.view, F = V.dist(V.Y(.4)) - 5, R = restFilm(W.S, {n: 16, d: F, x: V.W * F / V.f * .25, scale: 1.34}); await W.tick(200); assert.equal(W.face(R.body), 16); R.hop(9); await W.tick(80); assert.ok(R.body.p[1] > R.body.R * .9);
  assert.equal((await W.until(R.roll(5))).r, 5); await W.tick(200); assert.equal(W.face(R.body), 5); await W.until(R.roll(24)); await W.tick(200); assert.equal(R.n, 24); assert.equal(R.body.drawn.text, '24'); R.glow('off'); R.heat(1);
  for (let i = 0; i < 40; i++) { K.reset(); K.throw([.5, -2]); await W.until(K.land(1 + i % 20)); const a = K.at(), b = R.at(); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r - 2, '压到了'); } W.S.free();
});

test('掷出 1：往旁边歪住不扶，光暗下去；减弱动态直接歪着；拿起来、收拾、再掷都正回来，不留灰', async () => {
  const {W, K, B} = await go(); K.throw(); await W.until(K.land(1)); await W.tick(300); let most = 0; K.tip(); await W.tick(2000, () => { most = Math.max(most, B.angle); }); assert.ok(most > .4, '没晃过头'); assert.ok(Math.abs(B.angle - .36) < .01); assert.equal(W.face(B), 1);
  K.reset(); assert.equal(B.angle, 0); K.tip(); await W.tick(500); K.throw([0, -1]); assert.ok(B.angle > 0); await W.until(K.land(9)); assert.equal(B.angle, 0); await W.tick(300); assert.equal(B.angle, 0); K.tip(); await W.tick(500); K.grab(); const a = B.angle; await W.tick(300); assert.ok(Math.abs(B.angle - a) < 1e-9, '拿起来了还在歪'); await W.until(K.abort()); assert.equal(B.angle, 0); W.S.free();
  const c = await go({reduced: true}); c.K.throw(); await c.W.until(c.K.land(1)); c.K.tip(); await c.W.tick(DT); assert.ok(Math.abs(c.B.angle - .36) < .001); c.W.S.free();
});

test('没有那种颜色的图：拿平常那一格染一层，数还是那个数', async () => { const m = sheets.manifest('stardust', 'default'); delete m.sets['stardust-default']['face-ok']; const {W, K, B} = await go({manifest: m}); K.throw(); await W.until(K.land(20)); K.glow('crit'); await W.tick(400); assert.match(B.drawn.id, /^~crit/); assert.equal(B.drawn.num, '20'); W.S.free(); });

test('收掉以后：没回的不再回，画布不再画', async () => { const {W, K} = await go(); K.throw(); let r = 0; K.land(3).then(() => { r = 1; }); K.free(); K.free(); await W.tick(4000); assert.equal(r, 0); W.S.start(); W.S.free(); W.S.free(); assert.equal(W.clock.pending, 0); await flush(); });

test('出图那边的清单二十套都合格；缺了该有的才算错', () => {
  const m = JSON.parse(JSON.stringify(require('../../../../../../tools/run-die-film/manifest.json'))), k = Object.keys(m.sets); assert.equal(k.length, 20); k.forEach(q => assert.deepEqual(check(m, q), [], q));
  const s = m.sets['paper-yellow']; assert.equal(s['face-luck2'][3], undefined); delete s['face-luck2'][2]; delete s['face-wait'][5]; delete s.ground.index.crit; s.ground.land.pop(); delete m.fill; assert.equal(check(m, 'paper-yellow').length, 5);
});

test('先地面后骰子，同一个位置同样大小；滚的时候影子浓淡照清单；落地以后代码不再抬、不再转，图里那一跳只会减不会加', async () => {
  const {W, K, B} = await go(), G = W.S.art.set.ground; K.throw([.4, -1.4]); { let hit = 0; const off = K.on(k => { if (k === 'hit') hit = 1; }); while (!hit) await W.tick(DT); off(); } K.land(17); let rolled = 0, landed = 0;
  for (let i = 0; i < 400 && K.state === 'roll'; i++) {
    await W.tick(DT); if (!B.filming || B.blending) continue; const f = B.drawn.f, land = /^land/.test(B.drawn.id), big = W.draws.filter(d => d.a.length === 8); assert.equal(big.length, 2); const [a, b] = big; assert.equal(a.im.name, 'ground.webp'); assert.equal(b.im.name, land ? 'land-17.webp' : 'loop.webp');
    assert.deepEqual(a.a.slice(4, 5).concat(a.a.slice(6)), b.a.slice(4, 5).concat(b.a.slice(6))); assert.deepEqual(a.a.slice(0, 2), [G.index.roll * 256, 0]); assert.ok(a.alpha >= G[land ? 'land' : 'loop'][f] - 1e-9 && a.alpha <= 1); assert.equal(B.p[1], K.r); assert.equal(B.angle, 0); land ? landed++ : rolled++;
  }
  assert.ok(rolled > 10 && landed > 20); assert.equal(B.drawn.num, '17');
  let t = 0; while (B.blending) { await W.tick(DT); t += DT; } assert.ok(t > 200 && t < 300, '淡到静止图 ' + t);
  const ground = () => { const d = W.draws.filter(q => q.im.name === 'ground.webp'); return Object.keys(G.index).find(k => G.index[k] === d[d.length - 1].a[0] / 256); };
  await W.tick(DT); assert.equal(ground(), 'face'); K.glow(true); await W.tick(500); assert.equal(ground(), 'face-ok'); K.glow(false); await W.tick(500); assert.equal(ground(), 'face-no'); K.reset(); K.turn(0, {ms: 100}); await W.tick(600); assert.equal(ground(), 'wait');
  K.throw(); await W.until(K.land(20)); K.glow('crit'); await W.tick(500); assert.equal(ground(), 'crit'); assert.match(B.drawn.cv.from.name, /face-ok/); assert.equal(W.face(B), 20);
  K.reset(); K.luck(3, {ms: 0}); K.throw(); await W.until(K.land(2)); K.glow('luck'); await W.tick(500); assert.equal(ground(), 'luck'); assert.match(B.drawn.cv.from.name, /face-luck/); assert.equal(W.face(B), 2); W.S.free();
});
