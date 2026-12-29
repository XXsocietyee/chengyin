'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const file = require.resolve('../../../pages/playrun/entry.js')
const local = createRequire(file)

test('冷取掷骰入口：舞台自己取接口、时钟和触感，护照和宠物模式到用时才执行', () => {
  const calls = [
    ['core/run-api', kit => kit.createRunApi, m => m.createRunApi],
    ['core/clock', kit => kit.canvasClock, m => m.canvasClock],
    ['core/haptic', kit => kit.haptic, m => m],
    ['story/icons', kit => kit.icons, m => m.icons],
    ['story/passport-play', kit => kit.playOf, m => m.playOf],
    ['components/run-pet-mode/ink', kit => kit.petKit.ink, m => m],
  ]
  const loaded = () => calls.filter(([id]) => require.cache[local.resolve('./' + id)]).map(([id]) => id)
  assert.deepEqual(loaded(), [])
  const kit = require(file)
  assert.equal(typeof kit.createHost, 'function')
  assert.deepEqual(loaded(), [])
  for (const [id, use, original] of calls) {
    const first = use(kit)
    assert.ok(first)
    assert.ok(loaded().includes(id))
    assert.equal(first, original(local('./' + id)))
    assert.equal(use(kit), first)
  }
  assert.ok(kit.icons({ a: '#ffffff', ink: '#000000', bg: '#ffffff' }).ok)
  assert.ok(kit.petKit.ink.bar('paper', 'default'))
})
