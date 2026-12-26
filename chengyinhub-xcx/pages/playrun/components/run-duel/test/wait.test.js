/* 等服务器的 26 秒里，画面上那颗到底在干什么：真的骰子、真的流程，配假钟和宠物替身。四种画法都走一遍 */
'use strict';
const { deal, table, LOOKS, test, assert } = require('./drawn.js');
const KINDS = { 立体: { by: 'gl' }, 放图: { by: 'film' }, 图没下来: { by: 'film', imgs: () => ({ never: true }) }, 平面: { by: 'gl', gl: false, film: undefined } }, BIG = 26000;
const first = { kind: 'first', dice: [13] }, end = { kind: 'end', dice: [13], sideDone: true };
/* 掷出去，等 ms 毫秒才回；每一格量一次 */
async function wait(c, o, ms) {
  const x = deal(c, Object.assign({ ms }, o)), P = []; await x.until('wait'); await x.go(600); const home = x.s.die.at(); x.pet.log.length = 0; x.s.flow.cast([0.3, -1.3]); const t0 = x.clock.now();
  while (x.s.flow.st === 'net') { await x.go(32); const p = x.s.die.pos, a = x.s.die.at(); P.push({ t: x.clock.now() - t0, w: turned(x), x: p.x, y: p.y, z: p.z, sx: a.x, sy: a.y, r: a.r, pd: x.s.pet.here.d, pet: x.pet.box(), foe: x.s.rival.at() }); }
  return { x, P, home };
}
/* 这一格转没转：陀螺立在原地也算在动 */
const turned = x => { const b = x.s.die.body, q = b.q ? b.q.slice() : [b.drawn ? b.drawn.f || 0 : 0, b.angle || 0], o = x.q0 || q; x.q0 = q; return Math.max(...q.map((v, i) => Math.abs(v - o[i]))) > 0.002; };
const step = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), n0 = x => x.done[0][1].n;
for (const [name, o] of Object.entries(KINDS)) test(`${name}：等 26 秒一直在滚，不停、不在原地、不出屏、不碰到宠物，结果一到停在对的那一面`, async t => {
  const rows = []; for (const [i, c] of [table([13], 3), first, end].entries()) for (const [W, H] of i ? [[390, 844]] : [[320, 568], [390, 844], [390, 867]]) {
    const { x, P } = await wait(c, Object.assign({ look: LOOKS[i], W, H }, o), BIG), tag = `${name} ${c.kind} ${W}`, Q = P.filter(p => p.t > 1000); assert.ok(P[P.length - 1].t >= BIG - 100, tag);
    let still = 0, most = 0; for (let k = 1; k < Q.length; k++) { still = step(Q[k], Q[k - 1]) < 0.02 && !Q[k].w ? still + 32 : 0; most = Math.max(most, still); } assert.ok(most <= 160, `${tag} 停了 ${most} 毫秒`);
    let near = 9; for (let k = 0; k + 125 < Q.length; k += 60) { const w = Q.slice(k, k + 125), sp = f => Math.max(...w.map(f)) - Math.min(...w.map(f)); near = Math.min(near, Math.hypot(sp(p => p.x), sp(p => p.z))); } assert.ok(near > 1.5, `${tag} 有 4 秒几乎在原地 ${near}`);
    const L = Math.min(...Q.map(p => p.sx - p.r)), R = Math.max(...Q.map(p => p.sx + p.r)), T = Math.min(...Q.map(p => p.sy - p.r)), B = Math.max(...Q.map(p => p.sy + p.r)); assert.ok(L >= -1 && R <= W + 1 && T >= 0 && B <= H, `${tag} 出屏 ${[L, R, T, B].map(Math.round)}`);
    const gap = Math.min(...Q.map(p => -p.z)), far = Math.max(...Q.map(p => -p.z)), pd = Math.min(...Q.map(p => p.pd + p.z)); assert.ok(pd > 2.05, `${tag} 碰到宠物了 ${pd}`);   /* 宠物会走近来拨，但一直在骰子后面，隔着一个身位 */ rows.push(`${tag} 左右 ${Math.round(L)}～${Math.round(R)} 远近 ${gap.toFixed(1)}～${far.toFixed(1)} 离宠物最近 ${pd.toFixed(1)}`);
    assert.equal(x.sent.length, 1, tag); assert.equal(x.s.flow.st, 'roll', tag); const a = x.s.die.pos, b = P[P.length - 1]; assert.ok(step(a, b) < 1, tag + ' 接上的时候跳了'); await x.until(['ask', 'done']); assert.equal(x.s.flow.cur.n, 13); x.free();
  } t.diagnostic(rows.join('；'));
});
test('手机忙的时候：宠物走过来拨，骰子还在往后滚，也一直隔着一个身位', async () => {
  const was = [Date.now, Math.random]; let f = 0, s = 1, near = 9; Date.now = () => (f += 1.9); Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // 每问一次钟就过去 1.9 毫秒；种子写死
  try { for (let k = 1; k <= 24; k++) { s = k * 104729; const { x, P } = await wait(end, { look: LOOKS[2], W: 390, H: 844, by: 'gl' }, BIG); near = Math.min(near, ...P.filter(p => p.t > 1000).map(p => p.pd + p.z)); x.free(); } } finally { [Date.now, Math.random] = was; }
  assert.ok(near > 2.05, '碰到宠物了 ' + near);
});
test('8、20、29 秒到：落定用的时间和 2 秒到的差不多', async t => {
  const was = [Date.now, Math.random], rows = []; let s = 7919; Date.now = () => 0; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // 停表、种子写死：挑哪条路不看机器快慢
  try { for (const o of [KINDS.立体, KINDS.放图]) { const ms = []; for (const w of [2000, 8000, 20000, 29000]) { const { x, P } = await wait(table([7], 2), Object.assign({ look: 'paper' }, o), w), t0 = x.clock.now(); await x.until('sum'); ms.push(x.clock.now() - t0); assert.equal(x.sent.length, 1); assert.equal(x.s.flow.cur.n, 7); assert.ok(P.length); x.free(); } rows.push(ms.join(' ')); assert.ok(Math.max(...ms) < 3600, ms.join()); } } finally { [Date.now, Math.random] = was; } t.diagnostic(rows.join('；'));
});
test('宠物一直盯着；三四秒换一样，不说话；滚过 3 秒，碰地带它缩的那一下放轻', async () => {
  const { x, P } = await wait(table([13], 3), { look: 'stardust', by: 'gl' }, BIG), L = x.pet.log, acts = L.filter(q => q[0] === 'act' && q[1] !== 'idle'), hops = L.filter(q => q[0] === 'raise').length; assert.ok(P.length);
  { const n = k => acts.filter(q => q[1] === k).length; assert.ok(n('poke') >= 7 && n('poke') <= 14, '拨了 ' + n('poke')); assert.ok(n('sniff') >= 2 && n('sniff') <= 7, '小动作 ' + acts.map(q => q[1])); } assert.ok(hops > 0); assert.ok(new Set(acts.map(q => q[1])).size >= 2); assert.equal(x.view.bubOn, false); assert.equal(x.view.guide, false); assert.equal(L.filter(q => q[0] === 'say').length, 0); assert.ok(L.some(q => q[0] === 'pose' && /^walk/.test(q[1])), '没盯着'); assert.deepEqual(x.feel.filter(q => q[0] > x.sent[0][0]).map(q => q[1]), [], '等的时候手机在震'); x.free();
});
test('减弱动态：掷出去不滚，停在手里、一个像素都不动，只有明暗慢慢变；结果一到就在', async () => {
  for (const [name, o] of Object.entries(KINDS)) for (const c of [table([13], 3), first]) {
    const x = deal(c, Object.assign({ ms: 9200, reduced: true, look: 'stardust' }, o)); await x.until('wait'); await x.go(600); const a = x.s.die.at(), num = x.view.flatA; x.s.flow.cast([0, -1]); const heat = [], dim = [];
    while (x.s.flow.st === 'net') { await x.go(32); if (x.s.flow.st !== 'net') break; const b = x.s.die.at(); assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.r - b.r) < 0.01, `${name} 动了 ${JSON.stringify([a, b])}`); if (x.s.die.flat) { dim.push(+(/opacity:([\d.]+)/.exec(x.view.flatA) || [0, 1])[1]); assert.equal(x.view.flatA.split('|')[1], num.split('|')[1]); } else if (x.s.die.body.U) heat.push(x.s.die.body.U.heat); }
    const v = dim.length ? dim : heat; if (v.length) { const w = v.slice(40); assert.ok(Math.max(...w) - Math.min(...w) > 0.1, name + ' 没有呼吸'); for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1]) < 0.03, name + ' 闪了'); }
    await x.until(['ask', 'done']); assert.equal(x.sent.length, 1); assert.equal(x.s.flow.cur.n, 13); x.free();
  }
});
test('等的时候切后台 10 秒、画布没了：接着滚，不多发', async () => {
  const x = deal(table([13], 3), { by: 'gl', ms: 15000, look: 'cyber' }); await x.until('wait'); x.s.flow.cast([0, -1]); await x.go(3000); x.s.stop(); await x.go(10000); assert.equal(x.clock.size, 0); x.s.start(); await x.go(300); assert.equal(x.s.flow.st, 'net'); assert.equal(x.s.die.state, 'roll'); x.cv.lost = true; await x.go(200); assert.equal(x.s.flow.st, 'net'); assert.equal(x.s.scene.film, true); await x.until('done'); assert.equal(x.sent.length, 1); assert.equal(n0(x), 13); x.free();
  const y = deal(table([13], 3), { by: 'gl', ms: 60000 }); await y.until('wait'); y.s.flow.cast([0, -1]); await y.go(20000); y.s.stop(); await y.go(20000); y.s.start(); await y.go(14000); assert.equal(y.s.flow.st, 'net', '后台那一段也算进去了'); await y.go(1500); assert.notEqual(y.s.flow.st, 'net'); y.free();
});
test('认了：骰子、宠物都不挪，按钮当场收掉，只明暗慢慢变', async () => {
  const x = deal(table([6], 3), { by: 'gl' }); await x.until('wait'); x.s.flow.cast([0, -1]); await x.until('ask'); await x.go(6000); const net = x.sent.length; x.s.flow.accept(); await x.go(16); assert.equal(x.view.ask, 0); x.s.flow.accept(); assert.equal(x.sent.length, net + 1); await x.until('done'); x.free();
  const c = table([6], 3), y = deal(c, { by: 'gl', net: (t, p) => ({ ms: t === 'accept' ? 26000 : 200, run: y.v.act(t, p) }) }); await y.until('wait'); y.s.flow.cast([0, -1]); await y.until('ask'); await y.go(6000); y.s.flow.accept(); await y.go(1500); const a = y.s.die.at(), b = y.pet.at(), heat = []; for (let t = 0; t < 24000; t += 32) { await y.go(32); assert.deepEqual(y.s.die.at(), a); assert.deepEqual(y.pet.at(), b); heat.push(y.s.die.body.U.heat); }
  assert.equal(y.s.flow.st, 'net'); assert.ok(Math.max(...heat) - Math.min(...heat) > 0.1); assert.equal(y.view.bubOn, true); await y.until('done'); await y.go(100); assert.equal(y.view.bubOn, false); assert.equal(y.sent.filter(q => q[1] === 'accept').length, 1); y.free();
});
