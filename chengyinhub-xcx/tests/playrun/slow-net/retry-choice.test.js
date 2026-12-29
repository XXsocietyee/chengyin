'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, KINDS, sleep } = require('../m7-q/kit.js')

test('自动重发还在路上时点再交一次，不把旧答案排到下一版', async t => {
  const w = await open({ kinds: ['choice'], dice: true, rolls: [15] })
  t.after(() => w.close())
  await w.opening()
  await w.start(1)
  const send = w.app.sendRequest, writes = []
  let release
  w.app.sendRequest = r => {
    if (/\/receipt$/.test(r.url)) return setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 1000)
    if (!/\/action$/.test(r.url)) return send(r)
    writes.push(typeof r.data === 'string' ? JSON.parse(r.data) : { ...r.data })
    if (writes.length === 1) return setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 1000)
    if (writes.length === 2) return send({ ...r, success: res => { release = () => r.success(res) } })
    send(r)
  }
  w.answer(KINDS.choice.wrong)
  await w.until(() => release && w.shell.data.st.off && !w.shell.data.go, '等待重发回执时露出再交一次')
  assert.equal(w.game.data.acting, true)
  w.shell.onRetry()
  assert.equal(w.ph, 'judging')
  release()
  await w.until(() => w.ph === 'play', '错题可以重答')
  await sleep(500)
  assert.deepEqual(writes.map(a => a.idempotencyKey), [writes[0].idempotencyKey, writes[0].idempotencyKey])
  assert.equal(w.srv.sessions[9001].state.choice.attempts, 1)
  await w.give('choice', true)
  await w.go()
  await w.until(() => w.done.has(1), '答对后能回正文')
  assert.equal(w.srv.sessions[9001].version, 3)
})
