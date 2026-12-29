'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')
const { methods } = require(path.join(X, 'pages/play/utils/story-continuous.js'))

// 真机：从 2/7 回看第一章，只让开了返回那一行，章名压在 2/7 和背包那行的渐隐下面看不见
test('回看前面的章：掷骰样式把章名让到 2/7 那行下面；圣诞和旧样式照旧', () => {
  const old = global.wx; global.wx = { getWindowInfo: () => ({ windowWidth: 375 }) }
  try {
    const land = (d) => { const p = { data: Object.assign({ sky: true }, d), createSelectorQuery() {}, setData(x) { Object.assign(p.data, x) } }; methods._landAt.call(p, 'chapter-prior-1'); return p.data.landTop }
    assert.equal(land({ modern: true }), 158)
    assert.equal(land({ modern: true, carol: true }), 0)
    assert.equal(land({}), 0)
  } finally { global.wx = old }
  const css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8')
  assert.match(css, /has-cards\.is-proto \.chfull__pad:first-child \{ height:315\.38rpx/, '改了首段留白，_landAt 里的 315.38 要跟着改')
  assert.match(fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), /-\(landTop \|\| chrome\.contentTop\)/)
})
