'use strict';
const { deal, face, quiet, table, CASES, LOOKS, PALS, test, assert } = require('./drawn.js'), left = c => Object.values(c.live).reduce((a, b) => a + b, 0);
/* 四种坏法 */
const BREAK = {
  lost: x => { x.cv.lost = true; }, error: x => { x.s.scene.add({ z: 9, draw() { throw new Error('着色器'); } }); },
  slow: async x => { for (let i = 0; i < 80 && x.f.pick.kind === 'gl'; i++) await x.go(48); }, none: () => {}
};
test('半路换 60 次：点数不变，只问一次，只报一次，旧画布不留东西', async () => {
  const why = ['lost', 'error', 'slow'];
  for (let i = 0; i < 60; i++) {
    const n = 1 + i % 20, w = why[i % 3], x = deal(table([n], 0), { by: 'gl', look: LOOKS[i % 4], pal: PALS[i % 5], ms: [100, 900, 2500][i % 3], frame: w === 'slow' ? 48 : 16 }), tag = `${w} ${n} 第 ${i} 次`; await x.until('wait'); assert.equal(!!x.s.scene.gl, true);
    x.s.flow.cast([0.3, -1.2]); await x.go(80 + i * 23); const st = x.s.flow.st; await BREAK[w](x); await x.go(120); assert.equal(x.f.pick.why, w, tag); assert.equal(x.s.scene.film, true, `${tag} 在 ${st}`); assert.equal(x.flat, false, tag); assert.equal(left(x.cv), 0, tag);
    if (/net|roll/.test(x.s.flow.st)) await x.until('sum'); await x.go(300); await quiet(x); const total = x.v.raw.mid.total, seen = face(x.s.die.body); assert.ok(seen === n || seen === total && total < 20, `${tag} 看到 ${seen}`); assert.equal(x.s.flow.cur.n, n, tag);
    await x.until(['ask', 'done']); if (x.s.flow.st === 'ask') { x.s.flow.accept(); await x.until('done'); } assert.equal(x.done.length, 1, tag); assert.equal(x.done[0][1].n, n, tag); assert.equal(x.done[0][1].total, total); assert.equal(x.sent.filter(q => q[1] === 'roll').length, 1, tag); x.free();
  }
});
test('一开始就没有 WebGL：换上放图的，十九种局都走完；落定到能点下一步 ≤ 4 秒', async t => {
  const rows = []; for (const k of Object.keys(CASES)) {
    const x = deal(CASES[k], { by: 'gl', gl: false, look: LOOKS[rows.length % 4], frame: 16 }); await x.until('wait'); await x.go(100); assert.equal(x.f.pick.why, 'none'); assert.equal(x.s.scene.film, true, k); assert.equal(x.flat, false); x.s.flow.cast([0.2, -1.2]); await x.until(['ask', 'done']); const ms = x.clock.now() - x.s.flow.landed; rows.push(`${k} ${Math.round(ms)}`); assert.ok(ms <= 4000, k + ms);
    if (x.s.flow.st === 'ask') { await x.go(32); x.s.flow.again(); await x.until('wait'); assert.equal(x.s.die.body.luck, x.v.raw.stat.luck, '幸运那一面不灭'); x.s.flow.cast([0, -1]); await x.until(['ask', 'done']); if (x.s.flow.st === 'ask') { x.s.flow.accept(); await x.until('done'); } } assert.equal(x.done.length, 1); x.free(); assert.equal(x.clock.size, 0);
  } t.diagnostic(rows.join('，'));
});
test('图一直没来、全下不来：照样走完，数也对', async () => {
  for (const imgs of [() => ({ never: true }), () => ({ fail: true }), n => ({ fail: /^land/.test(n) }), n => ({ fail: /ground/.test(n) })]) for (const n of [4, 20]) { const x = deal(table([n], 2), { by: 'film', imgs }); await x.until('wait'); x.s.flow.cast([0, -1]); await x.until('sum'); await x.go(100); assert.equal(String(face(x.s.die.body)), String(n)); await x.until(['ask', 'done']); x.free(); }
});
test('拎着的时候换：还拎着，松手能扔；换配色也不丢', async () => {
  const x = deal(table([13], 5), { by: 'gl', frame: 16 }); await x.until('wait'); const c = x.s.die.at(); x.s.hand.down(c); x.s.hand.move({ x: c.x + 60, y: c.y - 90 }); await x.go(300); const a = x.s.die.at(); BREAK.lost(x); await x.go(400); assert.equal(x.s.scene.film, true); assert.equal(x.s.flow.held, true); const b = x.s.die.at(); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 12); x.s.dress('cyber', 'red', x.f.canvas()); await x.go(100); assert.equal(x.s.scene.film, true); x.s.hand.up(false); await x.until('done'); assert.equal(x.done[0][1].n, 13); x.free();
});
