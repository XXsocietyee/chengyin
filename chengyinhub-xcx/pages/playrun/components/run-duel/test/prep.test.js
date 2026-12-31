'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { shell } = require('./shell')

test('未掷骰不编输赢，不解大字；出手后同一上下文才分帧备好', async () => {
  const m = shell({ name: 'first-win' })
  try {
    await m.until('wait')
    await m.go(1300)
    const cv = m.c._cv, before = cv.live.Program
    assert.equal(m.c._pics, null)
    m.c._s.flow.cast([0.15, -1.3])
    await m.go(550)
    assert.equal(m.c._cv, cv)
    assert.ok(cv.live.Program > before)
    assert.ok(m.c._pics)
  } finally { m.detach(); m.w.end() }
})
