/* 放图时输赢的光：时刻和立体的一毫秒不差，每帧笔数 */
'use strict';
const test = require('node:test'), { assert, F, KIT, LOOKS, NEED, CASES, stage, make, flush, run } = require('./help.js');
test('震动、宠物、骰子、镜头、演完：和立体的一毫秒不差；递线索的 onHand 也一样', async () => {
  for (const kind of Object.keys(NEED)) for (const c of Object.keys(CASES)) for (const next of [0, 1500]) {
    const a = await stage(make(kind, c)), b = await stage(make(kind, c)), ha = [], hb = [], x = a.play({ next, onHand: () => ha.push(a.now()) }), y = b.plain({ next, onHand: () => hb.push(b.now()) }), ea = await run(a, x), eb = await run(b, y), id = `${kind} ${c} ${next}`;
    assert.equal(ea, eb, id); assert.deepEqual(a.feel, b.feel, id); assert.deepEqual(a.pet.s.log, b.pet.s.log, id); assert.deepEqual(a.lens, b.lens, id); assert.deepEqual(x.marks, y.marks, id); assert.deepEqual(x.state, y.state, id); assert.deepEqual(ha, hb, id); assert.equal(ha.length, next ? 1 : 0); assert.deepEqual([a.pet.s.x, a.pet.s.d], [b.pet.s.x, b.pet.s.d]); x.free(); y.free();
  }
});
test('每帧画图和填色不超过 60 次，连骰子一起数；不建渐变、不用 filter 和 shadowBlur', async t => {
  const top = {}; for (const look of LOOKS) for (const kind of look === 'stardust' ? ['mid', 'end'] : ['end']) for (const c of Object.keys(CASES)) { const s = await stage(make(kind, c, { look })), w = s.play(); s.go(3000, n => { const k = look + ' ' + c; top[k] = Math.max(top[k] || 0, n); }); w.leave(); s.go(400); }
  const s = await stage({ kind: 'end', need: 30, n: 20, total: 20, ok: true, crit: true, look: 'survival' }), w = s.play(); s.go(3000, n => { top['30 格'] = Math.max(top['30 格'] || 0, n); }); w.free(); t.diagnostic(JSON.stringify(top)); Object.entries(top).forEach(([k, n]) => assert.ok(n <= 60, k + ' ' + n));
});
