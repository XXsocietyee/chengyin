/* 接成以后的落点：20 个面各 50 次，朝人的面等于服务器给的数。分四份各跑各的：part 0～3，每份五个面。
   点数晚 0、0.3、2、7.9 秒到都有；另外重掷、减弱动态各跑一遍。朝人的面是从十二个角反算的，不看引擎自己报的。 */
'use strict';
/* 这里只查落点，不看画面：不画数字（每台戏要画二十个，占掉一半时间），一格走 32 毫秒 */
{ const g = require('../../run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }
const test = require('node:test'), assert = require('node:assert/strict'), { shown, seed } = require('../../run-die/test/help.js'), { rig } = require('./rig.js'), { createServer } = require('../demo.js');
module.exports = part => {
  const faces = [1, 2, 3, 4, 5].map(i => part * 5 + i), [W, H] = [[390, 844], [320, 568], [430, 932], [390, 844]][part], look = ['stardust', 'paper', 'survival', 'cyber'][part];
  const table = (dice, luck) => { const v = createServer({ kind: 'mid', dice, stat: { hp: 2, sta: 5, luck }, deeds: [] }); return v; };
  const see = (x, n, tag) => { const s = shown(x.s.die.body, x.s.scene.view), c = x.s.die.at(), r = x.s.rival.at(); assert.equal(s.num, n, tag); assert.ok(Math.abs(s.flat) < 0.02, tag + ' 没贴平'); assert.ok(c.x - c.r >= 12 && c.x + c.r <= W - 12 && c.y + c.r < H, tag + ' 出画'); assert.ok(Math.hypot(c.x - r.x, c.y - r.y) >= c.r + r.r, tag + ' 压到对手'); };
  test(`接成以后 20 面各 50 次（${part + 1}/4）`, async () => {
    seed(part + 11);
    for (const n of faces) for (let i = 0; i < 50; i++) {
      const ms = i < 24 ? 0 : i < 38 ? 300 : i < 47 ? 2000 : 7900, v = table([n], i % 6), x = rig({ kind: 'mid', run: v.state(), W, H, look, frame: 32, net: (t, p) => ({ ms, run: v.act(t, p) }) });
      await x.go(400, 100); x.s.flow.hold(false); await x.until('wait'); x.s.flow.cast(i % 3 ? [Math.random() * 3 - 1.5, -Math.random() * 3] : undefined); await x.until('sum'); see(x, n, `${n} 晚 ${ms} 第 ${i} 次`); assert.equal(x.sent.length, 1); x.free();
    }
  });
  test(`重掷、减弱动态：朝人的面也对（${part + 1}/4）`, async () => {
    seed(part + 31);
    for (const n of faces) for (const reduced of [false, true]) for (const ms of [0, 2000, 7900]) {
      const v = table([7, n], 2), x = rig({ kind: 'mid', run: v.state(), W, H, look, reduced, frame: 32, net: (t, p) => ({ ms: t === 'roll' ? 0 : ms, run: v.act(t, p) }) });
      await x.until('wait'); x.s.flow.cast([0, -1]); await x.until('sum'); see(x, 7, '第一把'); await x.until('ask'); x.s.flow.again(); await x.until('wait'); x.s.flow.cast([0.3, -1.2]); await x.until('sum'); see(x, n, `重掷 ${n} 减弱 ${reduced} 晚 ${ms}`); assert.deepEqual(x.sent.map(q => q[1]), ['roll', 'reroll']); x.free();
    }
  });
};
