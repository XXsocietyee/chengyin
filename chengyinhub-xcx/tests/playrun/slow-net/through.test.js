'use strict'
const assert = require('node:assert/strict'), test = require('node:test')
const { visit, legs, ms } = require('../story-page/screens.js')
const { OPEN, WALK, END } = require('../story-page/screens-table.js')
for (const style of ['paper', 'cyber', 'stardust', 'survival']) test(style + ' 交接到护照，每次回包三秒，开局、分点、掷骰和恢复各丢一次已入账回执', async t => {
  const rows = [], calls = [], lost = new Set()
  function serve(r) {
    calls.push(r.method + ' ' + r.url.split('/').pop())
    if (/run\/(start|points|roll|heal)$/.test(r.url) && !lost.has(r.url)) {
      lost.add(r.url)
      const fail = r.fail
      r.success = () => setTimeout(() => fail({ errMsg: 'request:fail timeout' }), 3000)
      return
    }
    for (const k of ['success', 'fail', 'successStatusAbnormal']) {
      const reply = r[k]
      if (reply) r[k] = (...a) => setTimeout(() => reply(...a), 3000)
    }
  }
  const w = await visit({ style, enter: true, serve }, rows)
  t.after(() => { w.close() })
  // 原助手为即时回包写的。等到延迟的 nodes 和 state 都能返回再走下一站。
  const stop = w.stop
  w.stop = async () => { await stop(); await ms(6500) }
  await w.until(() => !w.page.data.enterIn.on, '交接', 20000)
  await legs(w, ['open','points','map','gate','mid','end','tale','passport'])
  assert.deepEqual([...rows], ['enter', ...OPEN, ...WALK, ...END])
  assert.equal(lost.size, 4)
  for (const [op, count] of Object.entries({ start: 1, points: 1, roll: 2, heal: 1 })) {
    assert.equal(calls.filter(x => x === 'POST ' + op).length, count, op)
  }
})
