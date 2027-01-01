'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
test('默认多行答题气泡向左避开宠物，保持屏边留白', () => {
  const { web } = require('../../../pages/playrun/components/run-pet/bubble')
  const { LONG } = require('../../../pages/playrun/components/run-pet/demo')
  const { TALL } = require('../../../pages/playrun/components/run-pet/core')
  const { sizeOf } = require('../../../pages/playrun/components/run-pet/pets')
  for (const W of [366, 320, 430]) {
    const s = .92, x = W - 4 - 18 * (1 - s) - 75 * s
    const b = web(LONG, null, { W, H: 814, x, y: 715, s, safe: 34 })
    assert.ok(b.lines.length > 1 && b.left >= 12)
    assert.ok(b.left + b.w <= x - sizeOf('peng').half * TALL * s, JSON.stringify(b))
  }
})

test('360 宽答错大字气泡给实测字宽多留 4.5%', t => {
  const { web, setBig } = require('../../../pages/playrun/components/run-pet/bubble')
  setBig(1.3)
  t.after(() => setBig(1))
  const s = .9, W = 360, x = W - 4 - 18 * (1 - s) - 75 * s
  const b = web('风吹过树梢，树叶在空中轻轻地转了好几个圈。', null, { W, H: 780, x, y: 734, s, safe: 34 })
  assert.ok(b.left - (b.w - b.px - b.pr) * .045 >= 11.99, JSON.stringify(b))
})
