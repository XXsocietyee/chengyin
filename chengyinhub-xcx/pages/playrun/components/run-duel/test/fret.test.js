/* 滚的时候宠物倒脚越来越快（L1-035）；快停时慌了，喊一声往前冲三步，碰不到骰子（L1-038） */
'use strict';
const { deal, table, LOOKS, test, assert } = require('./drawn.js'), { seed } = require('../../run-die/test/help.js');
/* 掷一把，每格记下宠物站哪、哪只脚、骰子在哪 */
async function play(n, o, v) {
  const x = deal(table([n], 0), Object.assign({ by: 'gl', ms: 200, frame: 16 }, o)), P = []; await x.until('wait'); await x.go(700); x.pet.log.length = 0; x.s.flow.cast(v || [0.1, -1]); const t0 = x.clock.now(), slow = []; const on = x.s.die.on((k, d) => { if (k === 'slow') slow.push(x.clock.now()); });
  while (/^(net|roll)$/.test(x.s.flow.st)) { await x.go(16); const p = x.s.die.pos, h = x.s.pet.here; P.push({ t: x.clock.now() - t0, st: x.s.flow.st, d: h.d, x: h.x, gap: Math.hypot(h.d + p.z, h.x - p.x), n: x.sets.length, say: x.s.ui.bub.on ? x.s.ui.bub.text : '' }); } on();
  return { x, P, slow: slow.length ? slow[0] - t0 : 0, feet: x.pet.log.filter(q => q[0] === 'pose' && /^walk/.test(q[1]) && (q[2] === 5 || q[2] === 13)) };
}
test('滚的时候两只脚轮着换，一步比一步急；停下就不倒了', async () => {
  for (const look of LOOKS) { seed(5); const { x, P, slow, feet } = await play(18, { look }); assert.ok(feet.length >= 4, look + ' 只倒了 ' + feet.length); const step = feet.filter((q, i) => !i || q[2] !== feet[i - 1][2]); assert.ok(step.length >= 4, '脚没轮着换 ' + step.length); assert.ok(slow > 0);
    const flip = []; let dir = 0; for (let i = 1; i < P.length; i++) { const v = Math.sign(+(P[i].x - P[i - 1].x).toFixed(4)); if (v && P[i].t < slow) { if (dir && v !== dir) flip.push(P[i].t); dir = v; } } const gap = flip.slice(1).map((t, i) => t - flip[i]); assert.ok(gap.length >= 2 && gap[gap.length - 1] < gap[0], look + ' ' + gap); x.free(); }
});
test('等久了不倒脚；减弱动态一步都不动', async () => {
  seed(5); const { x, P } = await play(18, { ms: 9000 }), w = P.filter(p => p.t > 3600 && p.t < 8800 && p.st === 'net'); assert.ok(w.length > 100); let turn = 0; for (let i = 2; i < w.length; i++) if ((w[i].x - w[i - 1].x) * (w[i - 1].x - w[i - 2].x) < -1e-6) turn++; assert.ok(turn <= 6, '还在来回 ' + turn); x.free();
  const r = await play(18, { reduced: true }); assert.equal(r.feet.length, 0); r.x.free();
});
test('有的数够、有的不够：喊「别停那儿！」，冲三步；怎么掷都碰不到骰子', async () => {
  let cried = 0, near = 99, most = 0; for (const [W, H] of [[320, 568], [390, 844], [430, 932]]) for (let i = 0; i < 16; i++) {
    seed(i + 1); const { x, P, slow } = await play(12 + i % 4, { W, H, look: LOOKS[i % 4] }, [[0.1, -0.5], [0.4, -2.4], [1.5, -1.4], [-1.4, -1.6]][i % 4]), a = P.find(p => p.say); near = Math.min(near, ...P.filter(p => p.t >= slow).map(p => p.gap)); if (!a) { x.free(); continue; } cried++; { const w = P.filter(p => p.t >= a.t); most = Math.max(most, w[w.length - 2].n - w[0].n); }
    assert.equal(a.say, '别停那儿！'); assert.ok(a.t >= slow - 17); const d0 = P.filter(p => p.t <= slow).pop().d, d1 = Math.min(...P.filter(p => p.t > slow).map(p => p.d)); assert.ok(d0 - d1 > 1.2, `只冲了 ${d0 - d1}`); assert.ok(x.pet.log.filter(q => q[0] === 'pose' && q[1] === 'walkf' && (q[2] === 5 || q[2] === 13)).length >= 3); x.free();
  }
  assert.ok(cried >= 8, '只慌了 ' + cried); assert.ok(near > 2.05 + 0.8, '碰到骰子了 ' + near); assert.ok(most <= 6, '喊的时候 setData ' + most); console.log('慌了', cried, '次，离骰子最近', near.toFixed(2), '喊的时候 setData 最多', most);
});
