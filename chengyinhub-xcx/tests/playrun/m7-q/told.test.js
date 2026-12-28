'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { start, sleep } = require('../q-stuck/kit.js')
const { open } = require('./kit.js')
const { options, pick } = require('./told.js')

async function read(t, config) {
  const w = await start({ kinds: ['story'], ...config })
  t.after(() => { if (!w.page._playDisposed) w.close() })
  await w.opening()
  w.clear()
  await w.at(1)
  w.read(1)
  await w.until(() => w.kit.told && w.kit.kit.writable, '正文出现选择')
  assert.equal(w.kit.quiz, 'told')
  assert.equal(w.shell, null)
  assert.equal(options(w).length, w.kit.kit.options.length)
  return w
}
async function first(w) {
  const token = w.kit.told.token
  pick(w, 0)
  await w.until(() => w.kit.told?.token > token, '接着写第二步')
  assert.equal(w.kit.told.prev.length, 1)
}
const end = w => w.until(() => w.done.has(1) && w.paras().some(p => p.kind === 'stopdone'), '走完并写回正文', 6000)
const actions = w => w.srv.sent.filter(x => x[0] === 'action').map(x => x[1])

test('正文选择：断网时选，恢复后只交一次，迟到连点不重交', async t => {
  const w = await read(t), row = options(w)[0]
  w.page.setData({ netOff: true })
  row.tap()
  await sleep(120)
  assert.equal(actions(w).length, 0)
  w.page.setData({ netOff: false })
  await w.until(() => w.kit.told?.token > row.token, '联网后续写', 2000)
  row.tap()
  row.tap()
  await sleep(100)
  assert.equal(actions(w).length, 1)
  assert.equal(w.srv.sessions[9001].version, 2)
})

test('正文选择：已经收到，丢了回执，只重发同一份', async t => {
  const w = await read(t), send = w.app.sendRequest
  let lost = true
  w.app.sendRequest = r => {
    if (lost && /advanced\/action$/.test(r.url)) return send({ ...r, success: () => r.fail({ errMsg: 'request:fail' }) })
    if (lost) return setImmediate(() => r.fail({ errMsg: 'request:fail' }))
    return send(r)
  }
  const row = options(w)[0]
  row.tap()
  await w.until(() => w.game.data.originalRetryable, '可重交原请求', 2000)
  lost = false
  await w.until(() => w.kit.told?.token > row.token, '重交后续写', 2500)
  assert.ok(actions(w).length >= 2)
  assert.equal(new Set(actions(w).map(a => a.idempotencyKey)).size, 1)
  assert.equal(w.srv.sessions[9001].version, 2)
})

test('正文选择：等待到站时原行仍显示结局，不退回入口', async t => {
  const w = await read(t, { present: 'fullscreen', cut: true })
  await first(w)
  const send = w.app.sendRequest
  let arrive
  w.app.sendRequest = r => {
    if (/\/arrive$/.test(r.url)) arrive = () => send(r)
    else return send(r)
  }
  pick(w, 1)
  await w.until(() => arrive, '等待到站回执')
  assert.equal(w.done.size, 0)
  const step = w.srv.sessions[9001].state.story.currentStep
  const row = require('./told.js').inlineRow(w, w.paras().findIndex(p => p.nodeId == 9001))
  assert.ok(row.includes(step.title) && row.includes(step.body.replace(/。/g, '')))
  arrive()
  await end(w)
  assert.deepEqual(w.arrived, [1])
})

test('正文选择：结束后状态慢三十秒，等到放行只到站一次', async t => {
  const w = await read(t)
  await first(w)
  const send = w.app.sendRequest, from = Date.now()
  w.app.sendRequest = r => send({ ...r, success(x) {
    if (x.data?.readyForBase && Date.now() - from < 30000) x = { ...x, data: { ...x.data, readyForBase: false } }
    r.success(x)
  } })
  pick(w, 1)
  await w.until(() => w.kit.kit?.ended, '收到结局')
  assert.equal(w.kit.readyForBase, false)
  await end(w)
  assert.ok(Date.now() - from >= 30000)
  assert.deepEqual(w.arrived, [1])
  assert.equal(actions(w).length, 2)
})

test('正文选择：退出重进，结局顺序不变且各一遍', async t => {
  const w = await read(t)
  await first(w)
  pick(w, 1)
  await end(w)
  const step = w.srv.sessions[9001].state.story.currentStep
  const lines = [step.title, step.body].map(s => s.replace(/。/g, ''))
  const check = page => assert.deepEqual(page.paras().map(p => p.text).filter(x => lines.includes(x)), lines)
  check(w)
  w.close()
  const b = await open({ dice: true, kinds: ['story'], user: w.user, store: w.kept(), done: w.done })
  t.after(() => b.close())
  await b.enter()
  await end(b)
  check(b)
  assert.equal(actions(b).length, 0)
})

test('正文选择：取不到画布，仍能从头到尾点完', async t => {
  const w = await read(t, { dead: true, blind: true })
  await first(w)
  assert.equal(w.shell, null)
  pick(w, 1)
  await end(w)
  assert.deepEqual(w.arrived, [1])
  assert.equal(actions(w).length, 2)
  assert.equal(w.srv.sent.filter(x => x[0] === 'start').length, 1)
})

for (const block of ['前置锁生效', '过期']) test('正文选择：离线暂存后' + block + '，不得提交', async t => {
  const w = await read(t)
  w.page.setData({ netOff: true })
  pick(w, 0)
  assert.equal(w.kit.told.pick, 0)
  if (block === '过期') w.page._passExpiresAt = Date.now() - 1
  else w.page.setData({ nodes: w.page.data.nodes.map(n => ({ ...n, locked: true })) })
  w.page.setData({ netOff: false })
  await sleep(300)
  assert.equal(actions(w).length, 0)
  assert.equal(w.srv.sessions[9001].version, 1)
})

test('正文选择：服务端明确拒绝，恢复可点，不自动重交', async t => {
  const w = await read(t), send = w.app.sendRequest
  let attempts = 0
  w.app.sendRequest = r => {
    if (!/advanced\/action$/.test(r.url)) return send(r)
    attempts++
    setImmediate(() => r.successStatusAbnormal({ code: 400 }, 400))
  }
  pick(w, 0)
  await w.until(() => w.kit.kit.failureSeq > 0, '释放本次选择')
  await sleep(300)
  assert.equal(attempts, 1)
  assert.equal(options(w).length, w.kit.kit.options.length)
  w.app.sendRequest = send
  await first(w)
  assert.equal(actions(w).length, 1)
})
