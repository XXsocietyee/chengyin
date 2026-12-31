/* 骰子画布画到几倍。新手机放得下整屏：从头到尾同一块，一次都不换。内存小的老手机一边最多 1365：平时只盖下面那一段，有没有切掉、什么时候换、换的那一拍有没有马上画。画面逐点对照在 tests/playrun/canvas-1224/shoot.js */
'use strict';
{ const g = require('../../run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }
const test = require('node:test'), assert = require('node:assert/strict'), { seed } = require('../../run-die/test/help.js'), { rig, canvas } = require('./rig.js'), { shell } = require('./shell.js'), { createServer } = require('../demo.js'), scale = require('../../../../../utils/canvas-scale.js');
const OLD = 2800, phone = (dpr, memory) => { global.wx = { getWindowInfo: () => ({ pixelRatio: dpr }), getDeviceInfo: () => ({ memorySize: String(memory || 8192) }), getStorageSync: () => '', setStorageSync() {} }; scale.forget(); };
test.afterEach(() => { delete global.wx; scale.forget(); });
/* late：框要等几格才换好，和手机上 setData 一样；先不给，等到了再给 */
function desk(o) {
  o = Object.assign({ dpr: 3 }, o); phone(o.dpr, o.memory);
  const v = createServer(Object.assign({ kind: 'mid', dice: [18], deeds: [1], stat: { hp: 2, sta: 5, luck: 2 } }, o.case)), cv = canvas(), log = []; let wait = null, x = null, box = 0;
  const flip = () => { const f = wait; wait = null; if (!f) return; const S = x.s.scene, d = S.draw; let n = 0; S.draw = () => { n++; d(); }; f(); S.draw = d; assert.equal(n, 1, '换好的那一拍马上画新的一格'); };
  x = rig(Object.assign({ kind: (o.case || {}).kind || 'mid', run: v.state(), W: 407, H: 888, frame: 32, from: { x: 200, y: 400, w: 20 }, canvas: cv, crop: (top, h, then) => { log.push([top, h]); const w0 = cv.height; wait = () => { box = top; then(); }; assert.equal(cv.height, w0, '框没换好，画布先不动'); }, net: (t, p) => ({ ms: 60, run: v.act(t, p) }) }, o));
  const top = () => box, k = () => cv.width / x.W;
  /* 每走一帧看一次：骰子的外沿没有出画布，两边都不过上限 */
  const walk = async (st, max) => { for (let t = 0; t < (max || 12000) && !(st && x.s.flow.st === st); t += 32) { await x.go(32); const a = x.s.die.at(); if (x.s.flow.st !== 'in') assert.ok(a.y - a.r >= top(), `${x.s.flow.st} 切掉了 ${top() - a.y + a.r}`); flip(); assert.ok(Math.max(cv.width, cv.height) <= (o.memory ? 1365 : 4096)); } return x.s.flow.st; };
  const go = async ms => { for (let t = 0; t < ms; t += 32) { await x.go(32); flip(); } };
  return Object.assign(x, { cv, log, top, k, walk, run: go });
}
test('新手机：进场、拎、掷、赢、重掷、按返回，从头到尾同一块画布，都是屏幕真实的倍数；赢的那一下不比平时糊', async () => {
  for (const [W, H, dpr, k] of [[407, 888, 3, 3], [390, 844, 3, 3], [430, 932, 3, 3], [375, 667, 2, 2], [320, 568, 2, 2]]) {
    seed(5); const x = desk({ W, H, dpr, frame: 16, case: { dice: [5, 15], deeds: [] } }), size = [Math.floor(W * k), Math.floor(H * k)], same = s => assert.deepEqual([x.cv.width, x.cv.height, x.log.length], [...size, 0], `${W}×${H} ${s}`);
    for (const s of ['wait', 'sum', 'show', 'ask']) { if (s === 'sum') x.s.flow.cast([0.15, -1.3]); await x.walk(s); same(s); } x.s.flow.again(); await x.walk('wait'); await x.run(500); x.s.flow.cast([0, -3]); await x.walk('done'); await x.run(600); same('赢了'); x.s.back({ x: 200, y: 60, w: 20 }); await x.run(200); same('返回'); x.free();
  }
});
test('画得慢：较量这一屏自己也会降到 2 倍，骰子还在原处', async () => {
  const x = desk({ frame: 16 }); await x.walk('wait'); await x.run(600); const a = x.s.die.at(); let n = x.clock.now(); for (let i = 0; i < 100; i++) x.s.scene.beat(n += 28); assert.deepEqual([x.cv.height, x.k(), x.log.length], [1776, 2, 0]); assert.deepEqual(x.s.die.at(), a); x.free();
  const src = require('fs').readFileSync(require('path').join(__dirname, '../engine/stage.js'), 'utf8'); assert.match(src, /const loop = .*scene\.beat\(n\)/);
});
test('老手机：在手里、停下都画到 2 倍，画布接到屏幕最底下；飞的时候、赢的时候换成整屏', async () => {
  seed(3); const x = desk({ memory: OLD }); assert.equal(await x.walk('wait'), 'wait'); await x.run(64); assert.ok(x.k() >= 1.99, x.k()); assert.equal(x.top() + x.log[x.log.length - 1][1], 888);
  x.s.flow.cast([0.15, -1.3]); await x.walk('sum'); assert.equal(x.log.length, 2, '一出手就换成整屏，抛得高也不切'); await x.run(64); assert.ok(x.k() >= 1.99); assert.equal(x.log.length, 3, '停稳了收回来');
  await x.walk('show'); await x.run(64); assert.deepEqual([x.top(), x.cv.width, x.cv.height], [0, 625, 1365]); await x.walk('done'); await x.run(600); assert.equal(x.log.length, 4); x.free();
});
test('老手机随手扔五十把：一下都不切掉，每把只换过去、收回来各一次', async () => {
  seed(11); let out = 0;
  for (let i = 0; i < 50; i++) { const x = desk({ memory: OLD, case: { dice: [1 + i % 20] } }); await x.walk('wait'); await x.run(320); x.s.flow.cast([Math.random() * 4 - 2, -Math.random() * 4]); await x.walk('sum'); if (x.log.length !== 2) out++; await x.run(64); assert.ok(x.k() >= 1.99, '停稳了要收回来'); x.free(); }
  assert.equal(out, 0, out + ' 把');
});
test('老手机拎到上面去、按返回：换回整屏；再掷回到手里又收回来', async () => {
  seed(5); const x = desk({ memory: OLD, case: { dice: [5, 15], deeds: [] } }); await x.walk('wait'); await x.run(320); const p = x.s.die.at(); x.s.hand.down(p); for (let i = 1; i <= 20; i++) { x.s.hand.move({ x: p.x, y: p.y - i * 25 }); await x.walk('', 32); } assert.equal(x.top(), 0);
  x.s.hand.up(false); await x.walk('sum'); await x.run(64); assert.ok(x.k() >= 1.99); await x.walk('ask'); await x.run(32); assert.equal(x.top(), 0, '灯还亮着'); x.s.flow.again(); await x.walk('wait'); await x.run(500); assert.ok(x.k() >= 1.99);
  x.s.back({ x: 200, y: 60, w: 20 }); await x.run(64); assert.equal(x.top(), 0); x.free();
});
test('组件：老手机画布的位置跟着换，重新打开从整屏开始；新手机一直是整屏', async () => {
  for (const memory of [OLD, 8192]) {
    phone(3, memory); const m = shell({ name: 'mid-20', ask: '' }), c = m.c, W = global.wx; if (W.getDeviceInfo === undefined) W.getDeviceInfo = () => ({ memorySize: String(memory) }); scale.forget(); await m.until('wait'); await m.go(900);
    if (memory === OLD) { assert.match(c.data.cv, /^top:255px;height:589px$/); assert.ok(m.cvs[0].height <= 1365 && m.cvs[0].width / 390 >= 1.99); } else assert.deepEqual([c.data.cv, m.cvs[0].width / 390 >= 1.99], ['', true]);
    m.set({ show: false }); await m.go(600); m.set({ show: true }); assert.equal(c.data.cv, ''); m.detach(); m.w.end();
  }
});

test('开场直接建短缓冲，保持像素密度，出手恢复全屏', async () => {
  for (const [W,H] of [[320,568],[390,844],[407,904],[430,932]]) {
    seed(7);
    const x = desk({ W, H, frame: 16, from: null, case: { kind: 'first', dice: [15] } });
    try {
      assert.ok(x.cv.height < H * 3);
      assert.equal(await x.walk('wait'), 'wait');
      await x.run(400);
      assert.equal(x.cv.width, W * 3);
      assert.equal(x.cv.height, (H - x.top()) * 3);
      assert.ok(x.top() > 0);
      x.s.flow.cast([0.15, -1.3]);
      await x.walk('show');
      assert.deepEqual([x.top(), x.cv.height], [0, H * 3]);
    } finally { x.free(); }
  }
});
