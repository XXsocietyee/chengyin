'use strict'
// 落地：收掉以前 0.4 秒天和地已经全是掷骰屏的；底下没开就不透；镜头早停，总长不变
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { CALM, ground, soon } = require(path.join(__dirname, '../../subpackagePass/enter/land.js')), run = require(path.join(__dirname, '../../subpackagePass/enter/run.js'))
test('收掉以前 0.4 秒，自己的天和地一点不剩；开始透以前一点不少', () => {
  for (const look of Object.keys(run.KITS)) { const { MS } = run.kit(look); for (const long of [200, 220, 380, 440]) {
    assert.equal(ground(MS - CALM, MS, long), 0, look); assert.equal(ground(MS - CALM - long, MS, long), 1, look)
    let was = 1; for (let t = MS - 1000; t <= MS; t += 16) { const g = ground(t, MS, long); assert.ok(g <= was); was = g }
    assert.equal(ground(MS, MS, long, () => 0), 1, '底下没开也透了'); assert.equal(ground(MS, MS, long, () => 600), 0)
  } }
})
test('镜头提前停：两头接得上，只往前', () => {
  const f = (t) => soon(t, 3800, 4830, 4560); assert.equal(f(3700), 3700); assert.equal(f(4560), 4830); let was = 0
  for (let t = 3600; t < 5000; t += 4) { assert.ok(f(t) > was); assert.ok(f(t) - was < 9 || !was, '窜了一下'); was = f(t) }
})
