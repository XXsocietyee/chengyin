/* 两颗一起掷：真的互相碰、点数各是各的、一起停、不越积越多 */
'use strict';
const test = require('node:test'), {createHash} = require('node:crypto'), {assert, seed, scene, rival, flush, shown, makeDie, F} = require('./help'), {pair, bump} = require('../engine/pair'), {body0, energy, PLAN} = require('../engine/sim');
const live = c => Object.values(c.live).reduce((a, b) => a + b, 0);
const two = (o = {}) => { const canvas = F.canvas(), S = scene({canvas, ...o}), r = rival(S), A = makeDie(S, {luck: 3}), B = makeDie(S, {luck: 3}); pair(S, A, B); for (let i = 0; i < 40; i++) S.tick(16); return {S, r, A, B, canvas}; };
/* 掷一次。o.split：两颗各滚各的（反例用） */
async function go(q, n, other, o = {}) {
  const {S, A, B} = q, log = {near: 9, both: 0, hits: [], t: 0}, un = A.on((k, d) => { if (k === 'hit') { log.hits.push(d.i); if (d.both) log.both++; } }); if (o.split) A.heft = B.heft = null; A.throw(o.v === undefined ? [.3, -1.4] : o.v); let done = null, stop = [0, 0];
  const step = () => { S.tick(16); log.t += 16; const a = A.body.p, b = B.body.p; log.near = Math.min(log.near, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / (A.body.R * (A.body.size + B.body.size))); [A, B].forEach((K, i) => { if (K.state === 'rest' && !stop[i]) stop[i] = log.t; }); };
  while (log.t < (o.wait || 0)) step(); A.land(n, {other}).then(r => { done = r; }); while (!done && log.t < 20000) { step(); await flush(); } un(); log.n = done && done.n; log.face = [A, B].map(K => shown(K.body, S.view).num); log.stop = stop; return log;
}
/* 碰过、没穿过去、一起停、朝人的就是服务器给的两个数 */
const fair = (q, n, other) => { assert.deepEqual(q.face, [n, other]); assert.equal(q.n, n); assert.ok(q.near > .84, '穿过去了 ' + q.near); assert.equal(q.stop[0], q.stop[1], '没有一起停'); assert.ok(q.t < 9000); };

test('四十把：两颗都朝着自己的点数停，一起停，没有穿过去；几乎每把都真的碰过', async () => {
  let hit = 0; for (let i = 0; i < 40; i++) { seed(i + 3); const q = two(), n = 1 + i % 20, m = 1 + i * 7 % 20, r = await go(q, n, m, {wait: [0, 250, 700, 2600][i % 4], v: i % 5 ? [Math.sin(i) * 1.2, -.3 - i % 7 * .35] : null}); fair(r, n, m); if (r.both) hit++; q.S.free(); }
  assert.ok(hit >= 36, '只碰了 ' + hit);
});
test('慢手机：一帧只够算一小段，照样两颗都停对、不报错', async () => {
  const was = Date.now; let t = 0; Date.now = () => (t += 50); try { for (let i = 0; i < 12; i++) { seed(i + 50); const q = two(), n = 1 + i, m = 20 - i; fair(await go(q, n, m, {wait: i % 3 * 1300}), n, m); q.S.free(); } } finally { Date.now = was; }
});
test('怎么都停不好的两颗：试满就用手上那把，不会一直算下去', async () => {
  const sim = require('../engine/sim'), f = require.resolve('../engine/pair'), kept = require.cache[f], {run} = sim; delete require.cache[f]; sim.run = (S, n) => { run(S, n); S.over = false; };
  const P = require(f); sim.run = run; require.cache[f] = kept;
  seed(4); const S = scene({canvas: F.canvas()}), r = rival(S), A = makeDie(S, {luck: 3}), B = makeDie(S, {luck: 3}); P.pair(S, A, B); for (let i = 0; i < 40; i++) S.tick(16);
  const q = await go({S, r, A, B}, 12, 5); assert.equal(q.n, 12); assert.deepEqual(q.face, [12, 5]); S.free();
});
test('反例：各滚各的，上面那条查得出来', async () => {
  let red = 0; for (let i = 0; i < 6; i++) { seed(i + 3); const q = two(), r = await go(q, 5, 9, {split: true}); assert.equal(r.both, 0); try { fair(r, 5, 9); } catch (e) { red++; } q.S.free(); } assert.ok(red > 0);
});
test('停稳以后：留下的在前，另一颗退到旁边，两颗和对手那颗在画面上谁也不压谁，都没出屏；留下的亮，另一颗暗', async () => {
  for (const [W, H] of [[320, 568], [390, 844], [430, 932]]) for (const reduced of [false, true]) {
    const q = two({W, H, reduced}); await go(q, 15, 6); for (let i = 0; i < 40; i++) q.S.tick(16); const a = q.A.at(), b = q.B.at(), v = q.r.at(), tag = W + (reduced ? ' 减弱' : '');
    assert.ok(q.A.pos.z > q.B.pos.z, tag); for (const [x, y] of [[a, b], [a, v], [b, v]]) assert.ok(Math.hypot(x.x - y.x, x.y - y.y) >= x.r + y.r, tag + ' 压着了'); for (const c of [a, b]) assert.ok(c.x - c.r >= 8 && c.x + c.r <= W - 8, tag + ' 出屏');
    assert.ok(q.A.body.U.lit > .9 && q.B.body.U.lit < .5 && q.B.body.U.lit > .2, tag); assert.deepEqual([q.A.body.num, q.B.body.num], [15, 6]); q.S.free();
  }
});
test('停稳往两边让的时候：不从对方身子里穿过去，让完朝人的还是那两个数', async () => {
  let cross = 0; for (let i = 0; i < 40; i++) { seed(i + 1); const q = two(), n = 1 + i % 20, m = 1 + i * 7 % 20; await go(q, n, m, {v: [Math.sin(i), -1.4]}); if (q.A.body.p[0] < q.B.body.p[0]) cross++; let near = 9; for (let k = 0; k < 40; k++) { q.S.tick(16); near = Math.min(near, Math.hypot(...q.A.body.p.map((v, j) => v - q.B.body.p[j])) / 2 / q.A.body.R); } assert.ok(near > .84, i + ' 穿过去了 ' + near); assert.deepEqual([q.A, q.B].map(K => shown(K.body, q.S.view).num), [n, m], '第 ' + i); q.S.free(); }
  assert.ok(cross > 0, '没碰上要换边的');
});
test('连掷二十次：显卡上的东西一个不涨，换数字的那两张小图除外；全收掉一个不剩', async () => {
  const one = scene({canvas: F.canvas()}), k = makeDie(one, {luck: 3}); one.tick(16); const q = two(), at = live(q.canvas); q.r.free(); const base = live(q.canvas); one.free(); assert.equal(q.canvas.live.Buffer, k ? 7 : 0, '网格共用一份');
  for (let i = 0; i < 20; i++) { await go(q, 1 + i, 20 - i); q.A.face(String(i)); q.S.tick(400); q.A.reset(); q.A.face(null, {ms: 0}); q.A.turn(3, {ms: 60}); for (let j = 0; j < 30; j++) q.S.tick(16); assert.ok(live(q.canvas) <= base + 2, `第 ${i + 1} 次 ${live(q.canvas)}，起先 ${base}`); }
  q.S.free(); assert.equal(live(q.canvas), 0); assert.ok(at > 0); assert.equal(q.S.size.layers, 0);
});
test('一帧要算的：两颗不到一颗的三倍', async () => {
  const cost = async f => { const z = []; for (let i = 0; i < 8; i++) { seed(9 + i); const t = process.hrtime.bigint(), n = await f(); z.push(Number(process.hrtime.bigint() - t) / 1e6 / n); } return z.sort((a, b) => a - b)[3]; };
  const one = await cost(async () => { const S = scene({canvas: F.canvas()}); rival(S); const A = makeDie(S, {luck: 3}); for (let i = 0; i < 40; i++) S.tick(16); let t = 0, ok = false; A.throw([.3, -1.4]); while (t < 600) { S.tick(16); t += 16; } A.land(7).then(() => { ok = true; }); while (!ok) { S.tick(16); t += 16; await flush(); } S.free(); return t / 16; });
  const b = await cost(async () => { const q = two(), r = await go(q, 7, 3, {wait: 600}); q.S.free(); return r.t / 16; }); console.log(`一颗 ${one.toFixed(2)} 毫秒一帧，两颗 ${b.toFixed(2)}`); assert.ok(b < one * 3 + .5, `${one} ${b}`);
});
test('碰一下：动量不变，能量不多出来；分开着走的不管', () => {
  const o = {...PLAN, R: 2.05, walls: []}, mk = (p, v, w) => body0({...o, p, v, w, q: [0, 0, 0, 1]}); for (let i = 0; i < 50; i++) { const r = k => Math.sin(i * 12.9 + k * 78.2) * 10, A = mk([0, 9, 0], [r(1) - 12, r(2), r(3)], [r(4), r(5), r(6)]), B = mk([-3.4, 9.5, .8], [r(7) + 12, r(8), r(9)], [r(10), r(11), r(12)]), E = () => energy(A.x, A.o) + energy(B.x, B.o), P = () => [3, 4, 5].map(k => A.x[k] + B.x[k]), e = E(), p = P(); assert.ok(bump(A, B, 3.8) > 0); P().forEach((v, k) => assert.ok(Math.abs(v - p[k]) < 1e-9)); assert.ok(E() <= e + 1e-9, i + ' 多了 ' + (E() - e)); }
  const A = mk([0, 9, 0], [5, 0, 0], [0, 0, 0]), B = mk([-3, 9, 0], [-5, 0, 0], [0, 0, 0]); assert.equal(bump(A, B, 3.8), 0); assert.equal(A.x[3], 5);
});
test('掷出 1 那一下：磕歪、贴着地、光暗下去，朝人的还是 1；再转回来就正了', async () => {
  for (const reduced of [false, true]) { const S = scene({canvas: F.canvas(), reduced}), A = makeDie(S, {}); let ok = false; A.land(1).then(() => { ok = true; }); for (let i = 0; i < 400 && !ok; i++) { S.tick(16); await flush(); } const lit = A.body.U.lit, q = A.body.q.slice(); A.tip(); for (let i = 0; i < 60; i++) S.tick(16); const s = shown(A.body, S.view); assert.equal(s.num, 1); assert.ok(Math.abs(s.flat) < .02, '离了地 ' + s.flat); assert.notDeepEqual(A.body.q, q); assert.ok(A.body.U.lit < .4 && lit > .4 || reduced); A.reset(); A.turn(0); for (let i = 0; i < 40; i++) S.tick(16); assert.ok(Math.abs(shown(A.body, S.view).flat) < .02); S.free(); }
});
test('纸本的数字压过再解，和压之前一个点不差', () => {
  const {fill, width} = require('../engine/digits'), h = createHash('sha256'); for (let n = 0; n < 32; n++) { h.update(Buffer.from(fill(String(n), 128, 160, {size: 122, sx: .9, by: 116, fat: 5}).buffer)); h.update(width(String(n)).toFixed(3)); } assert.equal(h.digest('hex'), '401923305c7b2fec22cfd66fa77e912f12607d87f72b02b3dc41554869b0c5fb');
});

test('纸本数字描边：快的写法和逐点填的写法一个数不差', () => {
  const { fill, width } = require('../engine/digits'), h = createHash('sha256');
  for (const size of [116, 122, 146]) for (const fat of [0, 1, 3, 5]) for (let n = 0; n < 32; n++) h.update(Buffer.from(fill(String(n), 128, 160, {size, sx: Math.min(1, 104 / (width(String(n)) * size)), by: 80 + 12.4 + size * .36, fat}).buffer));
  assert.equal(h.digest('hex'), '0b152a2bec8411ea6b019a967871169f25a116fc56bf70e04088b50830e99aa7');
});
