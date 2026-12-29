'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { visit, legs } = require('../story-page/screens.js')
const { OPEN, WALK, END } = require('../story-page/screens-table.js')

for (const fault of ['断网', '超时']) test('开局、分点、中途掷、恢复、末骰分别' + fault, async t => {
  const rows = [], attempts = new Map(), accepted = []
  const w = await visit({ style: 'paper', enter: true }, rows)
  // 掉线的那一下在请求发出前拦截，合同桩只收到真正送达的重试。
  const send = w.app.sendRequest
  w.app.sendRequest = r => {
    if (r.method !== 'POST' || !/\/run\/(start|points|roll|heal)$/.test(r.url)) return send(r)
    const q = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
    const op = q.at || r.url.split('/').pop()
    const first = !attempts.has(op)
    if (first) attempts.set(op, { ...q })
    else assert.deepEqual(q, attempts.get(op))
    if (first && fault === '断网') {
      return setImmediate(() => r.fail({ errMsg: 'request:fail ERR_INTERNET_DISCONNECTED' }))
    }
    const success = r.success
    r.success = result => {
      if (result.code === 200) accepted.push(op)
      if (first && fault === '超时') return setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000)
      success(result)
    }
    return send(r)
  }
  const button = require('node:fs').readFileSync(require.resolve('../../../pages/playrun/components/run-stage/index.wxml'), 'utf8')
  const press = button.match(/data-on="notice" data-do="{{notice.do}}" bindtap="(\w+)"/)[1]
  const retry = setInterval(() => {
    const c = w.stage.c, note = c?.data.notice
    if (note?.btn && !c.data.netOff && note.do === 'retry') {
      c[press]({ currentTarget: { dataset: { on: 'notice', do: note.do } } })
    } else if (note?.why === 'net' && !c.data.netOff) {
      const points = c.kids['run-points'], duel = c.kids['run-duel'], ball = c.kids['run-ball']
      if (points?.data.ready && !points.data.sent) points.onGo()
      else if (duel && !duel.data.ask) duel.onCast()
      else if (ball?.data.retry) ball.data.canTap ? ball.onBounce() : ball.onRetry()
    }
  }, 100)
  t.after(() => { clearInterval(retry); w.close() })
  await w.until(() => !w.page.data.enterIn.on, '票夹到正文')
  await legs(w, ['open', 'points', 'map', 'gate', 'mid', 'end', 'tale', 'passport'])
  assert.deepEqual([...rows], ['enter', ...OPEN, ...WALK, ...END])
  assert.deepEqual(accepted, ['start', 'points', 'mid', 'heal', 'end'])
})
