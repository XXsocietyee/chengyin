'use strict'
// dice.keepGl：真机对照闪退用的开关。平时照旧还；页面打开过一次，这个进程里就都记得。
const test = require('node:test'), assert = require('node:assert')
const file = require.resolve('../../../pages/playrun/core/canvas.js')
const fresh = () => { delete require.cache[file]; return require(file) }
const brush = () => { const g = { lost: 0, isContextLost: () => false, getExtension: () => ({ loseContext() { g.lost += 1 } }) }; return g }
const run = (t, dice) => {
  global.getCurrentPages = () => (dice === undefined ? [] : [{ data: { dice } }]); t.after(() => { delete global.getCurrentPages })
  const { loseContext, freeCanvas } = fresh(), g = brush(), c = { width: 300, height: 300 }
  loseContext(g); global.getCurrentPages = () => [{ data: {} }]; loseContext(g); freeCanvas(c)
  return [g.lost, c.width]
}
test('没有页面、没开：画笔照还，大小照改', (t) => { assert.deepEqual(run(t), [2, 1]); assert.deepEqual(run(t, {}), [2, 1]) })
test('1：不还画笔，大小照改，换了页也记得', (t) => assert.deepEqual(run(t, { keepGl: 1 }), [0, 1]))
test('2：连大小也不改', (t) => assert.deepEqual(run(t, { keepGl: 2 }), [0, 300]))
