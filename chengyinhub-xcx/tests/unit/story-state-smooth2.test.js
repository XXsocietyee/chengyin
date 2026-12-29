'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { methods } = require('../../pages/play/utils/dice-run.js')
const { STATE } = require('../../pages/play/utils/dice-plain.js')

function route(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 50000 })
  const requests = [], updates = []
  const p = {
    ...methods(url => new Promise(resolve => { assert.equal(url, STATE); requests.push(resolve) })),
    data: { topicId: 1, dice: { on: true } }, _routeState: { sessionId: '7', version: 2 },
    _taleCame() {},
    _diceStage: { tell(type) {
      assert.equal(type, 'stopped')
      updates.push(p._diceSend(STATE, 'GET', { topicId: 1 }))
    } }
  }
  const nodes = () => p._diceBoot({ topicId: 1, diceRun: { enabled: true }, routeState: p._routeState })
  p._diceArrived()
  t.mock.timers.tick(120)
  assert.equal(requests.length, 1)
  return { p, requests, updates, nodes, tick: () => t.mock.timers.tick(120) }
}

const ok = { code: 200, data: { sessionId: 7, phase: 'STORY' } }
test('到站读状态期间章节返回同版，不重复读；同版新操作仍刷新', async t => {
  const { p, requests, updates, nodes, tick } = route(t)
  nodes()
  tick()
  assert.equal(requests.length, 1)
  requests[0](ok)
  assert.equal((await updates[0]).data.sessionId, 7)
  nodes()
  tick()
  assert.equal(requests.length, 1)
  p._diceStopped()
  tick()
  assert.equal(requests.length, 2)
})

test('到站的读失败，章节要求的刷新仍送出', async t => {
  const { requests, updates, nodes, tick } = route(t)
  nodes()
  requests[0]({ netFail: true })
  await updates[0]
  tick()
  assert.equal(requests.length, 2)
})

for (const change of [{ version: 3 }, { sessionId: '8' }]) test('换版或换局不合并，旧响应不得覆盖 ' + JSON.stringify(change), async t => {
  const { p, requests, updates, nodes, tick } = route(t)
  Object.assign(p._routeState, change)
  nodes()
  tick()
  assert.equal(requests.length, 2)
  requests[1]({ code: 200, data: { phase: 'STORY', sessionId: +p._routeState.sessionId } })
  await updates[1]
  requests[0](ok)
  await updates[0]
  nodes()
  tick()
  assert.equal(requests.length, 2)
})
