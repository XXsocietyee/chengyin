/* 手里那颗画小了，能按的地方不许跟着小；字、箭头、图标不压着它 */
'use strict';
{ const g = require('../../run-die/engine/glyph.js'), blank = { id: null, sub() {}, free() {} }; g.atlas = () => ({ tex: blank, left: 0, work() {} }); g.single = () => blank; }
const test = require('node:test'), assert = require('node:assert/strict'), { seed } = require('../../run-die/test/help.js'), { rig } = require('./rig.js'), { createServer } = require('../demo.js');
const desk = (kind, o) => { const v = createServer({ kind, dice: [18], deeds: [1], stat: { hp: 2, sta: 5, luck: 2 } }); return rig(Object.assign({ kind, run: v.state(), W: 407, H: 888, frame: 32, from: { x: 200, y: 400, w: 20 }, net: (t, p) => ({ ms: 60, run: v.act(t, p) }) }, o)); };
/* 以前：圆心在骰子正中（没画小时的正中），半径 96。写死，不从产品里取 */
const OLD = 96, CY = 624.5;

test('以前按得到的每一处现在都按得到：三次掷骰、四套外观、没有立体的那种', async () => {
  for (const [kind, look, gl] of [['first', 'stardust'], ['mid', 'paper'], ['end', 'survival'], ['mid', 'cyber'], ['mid', 'stardust', false]]) {
    seed(4); const x = desk(kind, { look, gl }); await x.until('wait'); await x.go(320); const k = x.s.die.at(), old = CY; const rest = async () => { for (let t = 0; t < 4000 && !(x.s.die.state !== 'back' && x.s.flow.st === 'wait' && Math.abs(x.s.die.at().y - k.y) < .5); t += 32) await x.go(32); };   // 等它放回地上、示范也走完
    assert.ok(k.r < 72, kind + ' 没画小'); assert.ok(Math.abs(k.x - 203.5) < 1);
    for (let a = 0; a < 360; a += 15) for (const r of [0, 50, OLD - 2]) { const p = { x: 203.5 + Math.cos(a * Math.PI / 180) * r, y: old + Math.sin(a * Math.PI / 180) * r }; assert.equal(x.s.hand.down(p), true, `${kind} ${look} 按 ${p.x.toFixed()}，${p.y.toFixed()}`); assert.ok(x.s.flow.held); x.s.hand.up(true); await rest(); }
    x.free();
  }
});
test('划一下还是同样的力气，摇的时候跟手', async () => {
  seed(6); const x = desk('mid'); await x.until('wait'); await x.go(320); x.s.hand.down({ x: 203, y: 530 }); let far = 0; for (let i = 1; i <= 12; i++) { x.s.hand.move({ x: 203 + Math.sin(i) * 60, y: 530 - i * 14 }); await x.go(32); }
  await x.go(320); const k = x.s.die.at(); assert.ok(Math.hypot(k.x - (203 + Math.sin(12) * 60), k.y - 362) < 40, `手在 362，骰子在 ${k.x}，${k.y}`); x.s.hand.up(false); assert.equal(x.s.flow.st, 'net'); x.free();
});
test('轮到你掷：箭头在宠物脚下和骰子头顶正中，两头空的一样多；骰子不压下面那排图标', async () => {
  for (const [W, H] of [[407, 888], [390, 844], [430, 932], [375, 667], [320, 568]]) {
    seed(2); const x = desk('mid', { W, H }); await x.until('wait'); await x.go(384); const k = x.s.die.at(), foot = x.pet.box().bottom, m = /height:(\d+)px;.*translate\((-?\d+)px,(-?\d+)px\)(?: scale\(([\d.]+)\))?/.exec(x.view.arrowStyle), z = +(m[4] || 1), y = +m[3] + 31, a = y - m[1] * z - 23 * z - foot, b = k.y - k.r - (y + 26 * z);
    if (!/opacity:0/.test(x.view.arrowStyle)) assert.ok(a >= 4 && b >= 4 && Math.abs(a - b) < 6, `${W}×${H} 上 ${a} 下 ${b}`);
    assert.ok(k.y + k.r * 1.2 < H - 34 - 64 - 44, `${W}×${H} 压到图标`); x.free();
  }
});

test('从骰子下面往上划也能拎起来；只点一下、往下划、往旁边划都不算', async () => {
  for (const [kind, look] of [['first', 'stardust'], ['mid', 'paper']]) {
    seed(4); const x = desk(kind, { look }); await x.until('wait'); await x.go(320);
    const p = { x: 203.5, y: CY + OLD + 60 }, go = (dx, dy) => { assert.equal(x.s.hand.down(p), false); for (let i = 1; i < 7; i++) x.s.hand.move({ x: p.x + dx * i, y: p.y + dy * i }); };
    go(0, 0); assert.ok(!x.s.flow.held); x.s.hand.up(false); go(0, 12); assert.ok(!x.s.flow.held); x.s.hand.up(false); go(12, 0); assert.ok(!x.s.flow.held); x.s.hand.up(false);
    x.s.hand.move({ x: p.x, y: p.y - 80 }); assert.ok(!x.s.flow.held, '松手以后不该还记着');
    go(0, -14); assert.ok(x.s.flow.held, `${kind} ${look} 往上划没拎起来`); x.s.hand.up(true); x.free();
  }
});
