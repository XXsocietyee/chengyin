'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start } = require('../story-gate/kit.js')
const fs = require('node:fs')
const xml = fs.readFileSync(require.resolve('../../../pages/play/dice-card.wxml'), 'utf8')
const handler = /class="dc-go dc-action"[^>]*catchtap="(\w+)"/.exec(xml)[1]
for (const style of ['paper', 'cyber', 'stardust', 'survival']) test(style + ' 到站断网三十秒，重试连点，已到达但回执丢了', async t => {
  const w = await start(t, { bare: true, look: { style: style.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + style })
  const p = w.page, state = () => p.data.dice.going?.state
  const tap = () => p[handler]({ currentTarget: { dataset: { nodeid: 9001, ch: p.data.chapter.id } } })
  const send = w.app.sendRequest
  let lost = false
  const from = Date.now()
  w.app.sendRequest = r => {
    if (Date.now() - from < 30000) return setTimeout(() => r.fail({ errMsg: 'request:fail' }), 3000)
    if (!lost && r.url.endsWith('/arrive')) {
      lost = true
      return send({ ...r, success: () => r.fail({ errMsg: 'request:fail timeout' }) })
    }
    send(r)
  }
  w.lag = 3000
  tap()
  assert.equal(state(), 'sent')
  await w.until(() => state() === 'wait', '等待提示')
  await w.until(() => state() === 'late', '原地重试')
  assert.equal(w.done.size, 0)
  await w.until(() => Date.now() - from >= 30000, '模拟断网三十秒')
  tap(); tap()
  await w.until(() => lost && w.done.size === 1, '第一站入账', 6000)
  await w.until(() => w.count() === 1 || state() === 'late', '读回执或原地重试', 6000)
  if (!w.count()) tap()
  await w.until(() => w.count() === 1, '同一站恢复', 6000)
  assert.equal(w.keys.size, 1)
  assert.deepEqual([...w.done], [1])
  assert.equal(new Set(w.posts.map(r => r.routeActionId)).size, 1)
})
