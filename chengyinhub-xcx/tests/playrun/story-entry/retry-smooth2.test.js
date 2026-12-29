'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { start, X, sleep } = require('../story-gate/kit.js')
const handler = /class="dc-go dc-action"[^>]*catchtap="(\w+)"/.exec(fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8'))[1]

test('已到达超时，保留重试但不空转，晚到的题仍接上', async t => {
  const w = await start(t, { lookClass: 'look--stardust look-dice' })
  const p = w.page, d = p.data, send = w.app.sendRequest, look = p._goLook
  let release, polls = 0, starts = 0
  w.app.sendRequest = r => {
    if (!r.url.endsWith('/advanced/start')) return send(r)
    starts++
    release = () => send(r)
  }
  p._goLook = function (g) { polls++; return look.call(this, g) }
  const event = { currentTarget: { dataset: { nodeid: d.dice.seat.id, ch: d.chapter.id } } }
  p[handler](event)
  assert.equal(d.dice.going.state, 'sent')
  await w.until(() => d.dice.going?.state === 'wait', '慢请求先显示三个点')
  await w.until(() => d.dice.going?.state === 'late', '超时可重试', 10000)
  await sleep(200)
  const before = polls
  await sleep(400)
  assert.equal(polls, before)
  assert.equal(d.dice.going.state, 'late')
  release()
  await w.until(w.can, '迟到的题可以作答')
  assert.equal(d.dice.going, null)
  assert.equal(starts, 1)
})
