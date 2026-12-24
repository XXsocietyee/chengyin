/* 最后一次翻棱放慢（L1-020）：看得出它要停在哪一面，一共不许多出 0.3 秒，手机忙时一样停得下来 */
const test = require('node:test'), {assert, frozen, seed, scene, flush, makeDie} = require('./help'), {createRoll, EDGE} = require('../engine/roll'), {facing, ang} = require('../engine/geom');
/* 掷一把，每帧 dt 毫秒。回：几毫秒停、贴着翻棱那一下转多快、物理自己走了几毫秒 */
async function roll(i, dt, late) {
  seed(i); const S = scene(), K = makeDie(S), rows = []; let done = false, t = 0, face = -1, turn = 0, sim = 0, last = K.body.q; K.throw([[.1, -.5], [.3, -2.4], [1.5, -1.4], null][i % 4]);
  const step = () => { const q0 = K.body.q; S.tick(dt); t += dt; const f = facing(K.body.q, [0, 1, 0])[0]; if (f !== face) { face = f; turn = t; } rows.push([t, ang(q0, K.body.q) / dt * 1000]); };
  while (t < (late || 0)) step(); const p = K.land(1 + i % 20).then(r => { done = true; return r; }), t0 = t; while (!done && t < 60000) { step(); await flush(); } const r = await p; S.free();
  const w = rows.filter(q => q[0] > turn - 160 && q[0] <= turn + 60).map(q => q[1]).sort((a, b) => a - b); return {t, turn, face: r.face, n: 1 + i % 20, w: w[w.length >> 1]};
}
const off = async f => { const was = EDGE.most; EDGE.most = 0; try { return await f(); } finally { EDGE.most = was; } };
test('翻棱那一下慢下来，总时长多出不到 0.3 秒，停的还是那一面', () => frozen(async () => {
  let slow = 0, fast = 0, add = []; for (let i = 0; i < 120; i++) { const a = await off(() => roll(i, 1000 / 60)), b = await roll(i, 1000 / 60); assert.equal(b.face, b.n); assert.ok(b.t - a.t <= 300, `第 ${i} 把多了 ${b.t - a.t}`); assert.ok(b.t >= a.t - 17); add.push(b.t - a.t); if (a.w > 1.8) { fast++; if (b.w < a.w * .75) slow++; } }
  console.log('多出毫秒', Math.min(...add).toFixed(0), Math.max(...add).toFixed(0), `翻得快的 ${fast} 把里 ${slow} 把慢下来`); assert.ok(fast >= 15 && slow >= fast * .8, `${slow}/${fast}`);
}));
test('手机忙：一帧 50 毫秒、表走得慢，照样停，多出不到 0.3 秒', async () => {
  const was = Date.now; let f = 0; Date.now = () => (f += 1.9); try { for (let i = 0; i < 12; i++) for (const late of [0, 5000]) { const a = await off(() => roll(i, 50, late)); const b = await roll(i, 50, late); assert.equal(b.face, b.n); assert.ok(b.t < late + 4200, `${late} ${b.t}`); if (!late) assert.ok(b.t - a.t <= 350, `${i} ${b.t - a.t}`); } } finally { Date.now = was; }
});
