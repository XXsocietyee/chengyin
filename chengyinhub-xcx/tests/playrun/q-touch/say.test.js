'use strict'
// 真机 1224：框上写了 catchtouchstart，手机上里面的滑动和点按一起没了。长回复要滑得动，滑的时候也不能把它收掉。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const DIR = path.join(__dirname, '../../../pages/playrun/components')

test('七种题和外壳里，会滚的、能点的框都不写 catchtouchstart', () => {
  const bad = []
  fs.readdirSync(DIR).filter((d) => /^q-/.test(d)).forEach((d) => {
    const f = path.join(DIR, d, 'index.wxml'); if (!fs.existsSync(f)) return
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/<[\w-]+[^>]*catch:?touchstart=[^>]*>/g)) if (/scroll-y|scroll-x|(bind|catch):?tap/.test(m[0]) || !/\/>$/.test(m[0])) bad.push(d + ' ' + m[0].slice(0, 80))
  })
  assert.deepEqual(bad, [])
})

test('手在回复上滑：不收回复；手在别处：照旧收', () => {
  let def = null; const was = [global.Component, global.Behavior]; global.Component = (o) => { def = o }; global.Behavior = (o) => o
  const file = require.resolve('../../../pages/playrun/components/q-shell/index.js'); delete require.cache[file]
  try { require(file) } finally { [global.Component, global.Behavior] = was }
  const M = def.methods, n = [], c = { _kid: () => null, _press: () => n.push('press'), _poke: () => n.push('poke'), _clk: { now: () => 0 }, _m: { touch: () => n.push('touch') }, _flush: () => n.push('flush') }
  M.onSay.call(c); M.onTouch.call(c); assert.deepEqual(n, [])          // 先到框，再冒到外层
  M.onTouch.call(c); assert.deepEqual(n, ['press', 'poke', 'touch', 'flush'])
})
