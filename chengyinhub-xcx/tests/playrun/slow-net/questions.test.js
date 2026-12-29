'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open, KINDS } = require('../m7-q/kit.js')
for (const style of ['paper', 'cyber', 'stardust', 'survival']) for (const kind of Object.keys(KINDS)) test(style + ' ' + kind + ' 断网重试，回执丢失', async t => {
  const w = await open({ kinds: [kind], dice: true, rolls: [15], look: { style: style.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + style })
  t.after(() => w.close())
  const send = w.app.sendRequest, attempts = []
  let from, dropped = false
  w.app.sendRequest = r => {
    const write = r.method === 'POST' && /\/(action|check|step|judge)$/.test(r.url)
    if (write) attempts.push(typeof r.data === 'string' ? JSON.parse(r.data) : { ...r.data })
    if (write && !from) from = Date.now()
    if (from && Date.now() - from < 30000) return setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000)
    if (write && !dropped) {
      dropped = true
      return send({ ...r, success: () => setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000) })
    }
    setTimeout(() => send(r), 3000)
  }
  await w.opening()
  await w.start(1)
  // 一次错误（剧情为第一项）后断网三十秒，网络恢复时第一份写入已记账但没收到回话。
  const job = w.give(kind, false)
  const step = w.step
  if (kind === 'story') assert.equal(w.kit.told.pick, 0)
  else assert.equal(w.ph, 'judging')
  const timer = setInterval(() => {
    if (!from || Date.now() - from < 30000) return
    if (w.shell?.data.st?.off) w.shell.onRetry()
    if (kind === 'story' && w.kit.told?.pick === 0 && !w.game.data.acting) w.answer(KINDS.story.wrong)
  }, 120)
  try { await job } finally { clearInterval(timer) }
  assert.ok(from && dropped && Date.now() - from >= 30000)
  assert.ok(attempts.length > 1)
  const first = attempts[0]
  for (const a of attempts) {
    if (step) assert.equal(a.seq, first.seq)
    else assert.equal(a.idempotencyKey, first.idempotencyKey)
    assert.deepEqual(a.payload, first.payload)
  }
  assert.equal(w.done.size, 0)
  if (kind === 'story') assert.equal(w.kit.told.prev.length, 1)
  else if (!step) assert.equal(w.srv.sessions[9001].state[kind].attempts, 1)
  await w.give(kind, true)
  await w.go()
  await w.until(() => w.done.has(1) && w.page.data.nodes[0].done, '回到正文')
  assert.deepEqual([...w.done], [1])
  assert.equal(w.srv.sessions[9001].version, step ? 2 : 3)
})
