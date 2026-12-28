'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { world, NONE } = require('../../run-open/test/kit/mount.js')
const { RUN, reply } = require('../demo.js')
const { createHand } = require('./hand.js')
const F = require('../engine/fields.js')
const flow = require('../../run-stage/engine/flow.js')
const wire = require('../../run-stage/engine/wire.js')
const { createRunApi } = require('../../../core/run-api.js')

async function open(t, options, props) {
  const w = world(options)
  const m = w.mount(path.resolve(__dirname, '..'), { show: true, run: RUN.hp, ...props })
  t.after(() => {
    try {
      m.detach()
      w.T.run(32000)
      assert.equal(m.c.late, undefined)
      assert.deepEqual(w.left(), NONE)
    } finally { w.end() }
  })
  await w.T.go(32)
  return { w, m, g: m.c._game, heals: () => m.of('act').filter(e => e.type === 'heal') }
}

function move(w, ms) {
  const hand = createHand('平常摇', 5)
  for (let i = 0; i < ms; i += 20) {
    w.acc.forEach(read => read(hand(i / 1000)))
    w.T.run(20)
  }
}

test('已授权，安卓首次启动失败后只重开一次，旧回调无效，摇动才计数', async t => {
  const starts = []
  const { w, m, g, heals } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: false }),
    startAccelerometer: o => starts.push(o),
  } })
  const [old] = w.acc
  starts[0].fail()
  w.T.run(300)
  assert.equal(starts.length, 1)
  assert.equal(m.data.retry, false)
  w.T.run(100)
  assert.deepEqual(starts.map(o => o.interval), ['game', 'game'])
  assert.equal(w.acc.size, 1)
  starts[0].fail()
  old({ x: 2, y: 2 })
  assert.equal(m.c._ears.last, undefined)
  m.call('onBounce')
  assert.equal(g.tapping, false)
  move(w, 6000)
  assert.ok(g.left < 60 && g.left > 0)
  assert.equal(m.data.canTap, false)
  assert.deepEqual(heals(), [])
})

test('隐私确认等待不算首帧超时，拒绝后不自动弹第二次，重试获准再开', async t => {
  const auth = []
  const { w, m, g } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: true }),
    requirePrivacyAuthorize: o => auth.push(o),
  } })
  w.T.run(7000)
  assert.equal(w.acc.size, 0)
  assert.equal(m.data.canTap, false)
  auth[0].fail()
  assert.equal(m.data.canTap, true)
  assert.match(m.data.bub.text, /未获授权/)
  auth[0].success()
  m.hide()
  m.show()
  assert.equal(auth.length, 1)
  assert.equal(w.acc.size, 0)
  m.call('onRetry')
  m.call('onRetry')
  assert.equal(auth.length, 2)
  w.T.run(9000)
  auth[1].success()
  auth[1].success()
  w.T.run(4200)
  assert.equal(m.data.retry, false)
  assert.deepEqual(w.order, ['acc.start', 'acc.on'])
  move(w, 5000)
  assert.ok(g.left < 60)
})

test('退后台和返回撤销待授权，晚到的许可不能再开感应', async t => {
  const auth = []
  const { w, m, heals } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: true }),
    requirePrivacyAuthorize: o => auth.push(o),
  } })
  m.hide()
  auth[0].success()
  m.show()
  assert.equal(auth.length, 1)
  m.call('onRetry')
  m.set({ data: { back: true } })
  auth[1].success()
  auth[1].fail()
  await w.T.go(9000)
  assert.deepEqual(w.order, [])
  assert.deepEqual(heals(), [])
  assert.equal(m.data.on, false)
})

test('首帧超时后回前台重开，静止不加分，断流时可切换，恢复帧不算晃动', async t => {
  const { w, m, g } = await open(t)
  const [old] = w.acc
  w.T.run(4700)
  assert.equal(m.data.canTap, true)
  assert.equal(w.acc.size, 0)
  m.hide()
  m.show()
  m.show()
  assert.equal(w.acc.size, 1)
  assert.equal(m.data.canTap, false)
  old({ x: 5, y: 5 })
  const [read] = w.acc
  for (let i = 0; i < 80; i++) { read({ x: 0, y: 0, z: 1 }); w.T.run(100) }
  assert.equal(m.data.canTap, false)
  w.T.run(4800)
  assert.equal(m.data.canTap, true)
  read({ x: 1, y: 0, z: 0 })
  w.T.run(300)
  assert.equal(m.data.canTap, false)
  assert.equal(g.left, 60)
  move(w, 6000)
  assert.ok(g.left < 60)
})

test('摇到一半断流改点按，晚帧无效，切后台不推进，切回摇动保留进度', async t => {
  const { w, m, g, heals } = await open(t)
  move(w, 4500)
  const [old] = w.acc
  w.T.run(4800)
  const left = g.left
  assert.ok(left > 0 && left < 60)
  m.call('onBounce')
  assert.equal(w.acc.size, 0)
  old({ x: 4, y: 3 })
  m.hide()
  m.call('onBounce')
  w.T.run(10000)
  m.show()
  assert.equal(g.left, left)
  assert.equal(w.acc.size, 0)
  w.T.run(650)
  const remaining = g.left
  assert.ok(remaining < left)
  m.call('onRetry')
  assert.equal(w.acc.size, 1)
  assert.equal(g.left, remaining)
  assert.equal(m.data.canTap, false)
  assert.deepEqual(heals(), [])
})

for (const [look, reduced] of [['stardust', false], ['paper', true], ['survival', false], ['cyber', true]]) {
  test(look + ' 无感应，点按只推球，撞满走总控原协议，迟到 300 毫秒的重复回执只结算一次', async t => {
    const run = reduced ? RUN.sta : RUN.hp
    const { w, m, g, heals } = await open(t, { noSensor: 'gone', W: reduced ? 320 : 390, H: reduced ? 568 : 844 }, { run, look, reduced })
    const job = F.job(run)
    assert.equal(m.data.canTap, true)
    assert.equal(g.left, 60)
    const started = g.now
    for (let i = 0; i < 30; i++) m.call('onBounce')
    assert.equal(g.left, 60)
    assert.equal(g.sim.live, true)
    assert.deepEqual(heals(), [])
    for (let i = 0; i < 300 && !heals().length; i++) {
      w.T.run(180)
      m.call('onBounce')
      m.call('onBounce')
      if (g.left || g.now < job.wait) assert.deepEqual(heals(), [])
    }
    assert.equal(g.left, 0)
    assert.ok(g.now >= job.wait && g.now > started)
    assert.equal(m.data.canTap, false)
    assert.deepEqual(heals(), [{ type: 'heal', payload: { what: job.what, seq: job.seq, ball: 1 } }])
    const stage = flow.next(flow.create(), { type: 'run', run: { ...run, road: { now: 1 } } })
    const [action] = m.of('act')
    const { ask } = flow.next(stage.state, { type: 'act', name: action.type, payload: action.payload })
    assert.equal(ask.op, 'heal')
    let sent = 0
    const api = createRunApi({ sessionId: run.sessionId, topicId: run.sessionId, send(url, method, data) {
      sent++
      assert.equal(method, 'POST')
      assert.equal(url, '/api/play/check/run/heal')
      assert.equal(data.ball, 1)
      assert.equal(data.seq, job.seq)
      assert.equal(data.what, job.what)
      return new Promise(resolve => setTimeout(() => resolve({ code: 200, data: reply(run, data) }), 300))
    } })
    const response = wire.run(api, ask)
    await w.T.go(256)
    assert.equal(sent, 1)
    assert.equal(m.data.rows[0].n, 0)
    assert.deepEqual(m.of('done'), [])
    for (let i = 0; i < 20; i++) { m.call('onBounce'); m.call('onRetry') }
    await w.T.go(64)
    const res = await response
    api.free()
    assert.equal(heals().length, 1)
    assert.equal(res.run.stat[job.what], 1)
    m.set({ run: res.run })
    m.set({ run: res.run })
    w.T.run(3000)
    assert.equal(m.of('feel').filter(e => e.name === 'gain').length, 1)
    assert.equal(m.of('done').length, 1)
    assert.equal(sent, 1)
    assert.deepEqual(w.left(), NONE)
  })
}

test('持续启动失败只补开一次，按钮重试也不自动补点，撤销后不再重开', async t => {
  let starts = 0
  const { w, m, g, heals } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: false }),
    startAccelerometer(o) { starts++; o.fail() },
  } })
  w.T.run(6000)
  assert.equal(starts, 2)
  assert.equal(m.data.canTap, true)
  assert.equal(g.left, 60)
  m.call('onRetry')
  m.call('onRetry')
  m.set({ data: { back: true } })
  await w.T.go(3000)
  assert.equal(starts, 3)
  assert.deepEqual(heals(), [])
  assert.deepEqual(w.left(), NONE)
})

test('授权页不回调可改点按，迟到的同意不抢球，不重复开启', async t => {
  let consent
  const { w, m, g } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: true }),
    requirePrivacyAuthorize: o => { consent = o },
  } })
  w.T.run(31000)
  assert.equal(m.data.canTap, true)
  m.call('onBounce')
  consent.success()
  assert.equal(w.acc.size, 0)
  w.T.run(1100)
  assert.ok(g.left < 60 && g.left > 0)
})

test('画布不可用仍显示余数，旧合同只在撞完后交原序号，退出不再提交', async t => {
  const run = RUN.oldAll
  const { w, m, g, heals } = await open(t, { noCanvas: true }, { run, reduced: true })
  await w.T.go(1600)
  assert.equal(m.data.left, 60)
  assert.equal(g.numb, true)
  for (let i = 0; i < 300 && g.left; i++) {
    assert.equal(m.data.left, g.left)
    assert.deepEqual(heals(), [])
    m.call('onBounce')
    w.T.run(220)
  }
  assert.equal(g.left, 0)
  assert.deepEqual(heals(), [{ type: 'heal', payload: F.pay(F.job(run)) }])
  assert.equal(heals()[0].payload.ball, undefined)
  m.set({ data: { back: true } })
  await w.T.go(18000)
  assert.equal(heals().length, 1)
  assert.deepEqual(m.of('done'), [])
})

test('前台重新核对授权，授权已撤销且没有授权接口不再监听，旧读数不计', async t => {
  let revoked = false
  const { w, m, g, heals } = await open(t, { wx: {
    getPrivacySetting: o => o.success({ needAuthorization: revoked }),
  } })
  const [old] = w.acc
  move(w, 4200)
  m.hide()
  const left = g.left
  revoked = true
  m.show()
  old({ x: 4, y: 2 })
  w.T.run(5000)
  assert.equal(w.acc.size, 0)
  assert.equal(m.data.canTap, true)
  assert.equal(g.left, left)
  assert.deepEqual(heals(), [])
  revoked = false
  m.call('onRetry')
  assert.equal(w.acc.size, 1)
  assert.equal(m.data.canTap, false)
  assert.equal(g.left, left)
})
