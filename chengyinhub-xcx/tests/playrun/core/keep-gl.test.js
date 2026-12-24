'use strict'
// dice.keepGl：真机对照闪退用的开关。平时照旧还画笔；页面打开过一次，这个进程里就都不还。
const test = require('node:test'), assert = require('node:assert')
const file = require.resolve('../../../pages/playrun/core/canvas.js')
const fresh = () => { delete require.cache[file]; return require(file) }
const brush = () => { const g = { lost: 0, isContextLost: () => false, getExtension: () => ({ loseContext() { g.lost += 1 } }) }; return g }
const at = (t, dice) => { global.getCurrentPages = () => (dice === undefined ? [] : [{ data: { dice } }]); t.after(() => { delete global.getCurrentPages }) }

test('没有页面、没开这个开关：照旧还', (t) => { const { loseContext } = fresh(), g = brush(); loseContext(g); at(t, {}); loseContext(g); assert.equal(g.lost, 2) })
test('开了就不还，换了页也记得', (t) => { at(t, { keepGl: true }); const { loseContext } = fresh(), g = brush(); loseContext(g); global.getCurrentPages = () => [{ data: {} }]; loseContext(g); assert.equal(g.lost, 0) })
