/* 骰子画布只盖屏幕下面那一段：倍数够不够、有没有切掉、什么时候换回整屏。画面逐点对照在 tests/playrun/canvas-1224/shoot.js */
'use strict';
{ const g = require('../../run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }
const test = require('node:test'), assert = require('node:assert/strict'), { seed } = require('../../run-die/test/help.js'), { rig, canvas } = require('./rig.js'), { shell } = require('./shell.js'), { createServer } = require('../demo.js');
function desk(o) {
  const v = createServer(Object.assign({ kind: 'mid', dice: [18], deeds: [1], stat: { hp: 2, sta: 5, luck: 2 } }, o.case)), cv = canvas(), log = [], x = rig(Object.assign({ kind: (o.case || {}).kind || 'mid', run: v.state(), W: 407, H: 888, most: 3, frame: 32, from: { x: 200, y: 400, w: 20 }, canvas: cv, crop: (top, h) => log.push([top, h]), net: (t, p) => ({ ms: 60, run: v.act(t, p) }) }, o));
  const top = () => (log.length ? log[log.length - 1][0] : 0), k = () => cv.width / x.W;
  /* 每走一帧看一次：骰子的外沿没有出画布，两边都不过 1365 */
  const walk = async (st, max) => { for (let t = 0; t < (max || 12000) && !(st && x.s.flow.st === st); t += 32) { await x.go(32); const a = x.s.die.at(); if (x.s.flow.st !== 'in') assert.ok(a.y - a.r >= top(), `${x.s.flow.st} 切掉了 ${top() - a.y + a.r}`); assert.ok(cv.width <= 1365 && cv.height <= 1365); } return x.s.flow.st; };
  return Object.assign(x, { cv, log, top, k, walk });
}
test('407×888、三倍屏：在手里、飞、停下都有 2.2 倍，画布接到屏幕最底下；赢的时候换回整屏，和以前一样大', async () => {
  seed(3); const x = desk({}); assert.equal(await x.walk('wait'), 'wait'); assert.ok(x.k() >= 2.2, x.k()); assert.equal(x.top() + x.log[x.log.length - 1][1], 888);
  x.s.flow.cast([0.15, -1.3]); await x.walk('sum'); assert.ok(x.k() >= 2.2); assert.equal(x.log.length, 1, '一路上不换');
  await x.walk('show'); await x.go(32); assert.deepEqual([x.top(), x.cv.width, x.cv.height], [0, 625, 1365]); await x.walk('done'); await x.go(600); assert.equal(x.log.length, 2); x.free();
});
test('随手扔五十把：一下都不切掉，超出去的不到一成', async () => {
  seed(11); let out = 0;
  for (let i = 0; i < 50; i++) { const x = desk({ case: { dice: [1 + i % 20] } }); await x.walk('wait'); await x.go(320); x.s.flow.cast([Math.random() * 4 - 2, -Math.random() * 4]); await x.walk('sum'); if (x.log.length > 1) out++; await x.go(64); assert.ok(x.k() >= 2.2, '停稳了要收回来'); x.free(); }
  assert.ok(out < 5, out + ' 把');
});
test('拎到上面去、按返回：换回整屏；再掷回到手里又收回来', async () => {
  seed(5); const x = desk({ case: { dice: [5, 15], deeds: [] } }); await x.walk('wait'); await x.go(320); const p = x.s.die.at(); x.s.hand.down(p); for (let i = 1; i <= 20; i++) { x.s.hand.move({ x: p.x, y: p.y - i * 25 }); await x.walk('', 32); } assert.equal(x.top(), 0);
  x.s.hand.up(false); await x.walk('sum'); await x.go(64); assert.ok(x.k() >= 2.2); await x.walk('ask'); assert.equal(x.top(), 0, '灯还亮着'); x.s.flow.again(); await x.walk('wait'); await x.go(500); assert.ok(x.k() >= 2.2);
  x.s.back({ x: 200, y: 60, w: 20 }); await x.go(32); assert.equal(x.top(), 0); x.free();
});
test('矮屏、两倍屏：不比以前糊，也不超过手机自己的倍数', async () => {
  for (const [W, H, most, least] of [[390, 844, 3, 2.2], [430, 932, 3, 2.08], [375, 667, 2, 1.99], [320, 568, 2, 1.99]]) { seed(2); const x = desk({ W, H, most }); await x.walk('wait'); assert.ok(x.k() >= least && x.k() <= most, `${W}×${H} ${x.k()}`); x.free(); }
});
test('组件：画布的位置跟着换；重新打开从整屏开始', async () => {
  const m = shell({ name: 'mid-20', ask: '' }), c = m.c; await m.until('wait'); await m.go(900); assert.match(c.data.cv, /^top:255px;height:589px$/); const cv = m.cvs[0]; assert.ok(cv.height <= 1365 && cv.width / 390 >= 1.99);
  m.set({ show: false }); await m.go(600); m.set({ show: true }); assert.equal(c.data.cv, ''); m.detach(); m.w.end();
});
