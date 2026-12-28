'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { world, NONE } = require('../../run-open/test/kit/mount.js')
const { RUN, reply } = require('../demo.js')
const F = require('../engine/fields.js')
const { createHand } = require('./hand.js')
const flow = require('../../run-stage/engine/flow.js')
const wire = require('../../run-stage/engine/wire.js')
const { createRunApi } = require('../../../core/run-api.js')

const dir = path.join(__dirname, '..')
const acts = (m, type) => m.of('act').filter((a) => a.type === type).map((a) => a.payload)
const gains = (m) => m.of('feel').filter((f) => f.name === 'gain').length
const mount = (w, run, data = {}) => w.mount(dir, { show: true, run, data })
function shake(w, m) {
  const hand = createHand('用力摇', 4)
  for (let t = 0; t < 60000 && !acts(m, 'heal').length; t += 20) {
    w.acc.forEach((f) => f(hand(t / 1000)))
    w.T.run(20)
  }
  assert.equal(acts(m, 'heal').length, 1)
}

test('新球 60 进度一场 1 点，旧配置和空 ball 仍摇满 60，沿用合并序号', () => {
  for (const ball of [null, undefined, { hits: 3, n: 4 }, RUN.hp.healTo.ball]) {
    const j = F.job({ ...RUN.all, healTo: { ...RUN.old.healTo, ball } }, 'sta')
    assert.equal(j.need, 60)
    assert.deepEqual(j.parts.map((p) => p.n), ball ? [1] : [2, 3])
    assert.deepEqual(F.pay(j, false), ball ? { what: 'sta', seq: 2, ball: 1 } : { what: 'all', seq: 3 })
  }
})

for (const run of [RUN.hp, RUN.oldAll]) test((run === RUN.hp ? '新球' : '旧球') + '：等回执不先加点，失败和成功重复回调各处理一次', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, run); await w.T.go(32)
  shake(w, m); w.T.run(800)
  const [payload] = acts(m, 'heal')
  assert.deepEqual(m.data.rows.map((r) => r.n), run.zero.map(() => 0))
  assert.equal(gains(m), 0); assert.equal(w.left().sensors, 0)
  m.call('fail'); m.call('fail'); m.call('onRetry')
  assert.equal(acts(m, 'refresh').length, 1)
  w.T.run(2100); assert.deepEqual(acts(m, 'heal'), [payload, payload])
  const r = reply(run, payload)
  assert.deepEqual(reply(r, payload), r)
  m.set({ run: r }); m.set({ run: r }); m.call('fail'); m.call('onRetry')
  assert.equal(gains(m), 1)
  assert.deepEqual(m.data.rows.map((row) => row.n), run === RUN.hp ? [1] : [2, 3])
  w.T.run(3000); m.set({ run }); m.set({ show: true }); await w.T.go(12000)
  assert.deepEqual(m.of('done'), [{ what: payload.what, stat: r.stat }])
  assert.equal(acts(m, 'heal').length, 2); assert.deepEqual(w.left(), NONE)
})

test('返回动画没结束就重进：旧帧、旧监听和旧失败不生效，迟到成功不重交', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, RUN.hp); await w.T.go(32)
  const old = m.c._game, listener = [...w.acc][0]
  shake(w, m)
  const [p] = acts(m, 'heal')
  m.set({ data: { back: true } }); m.set({ data: { back: true } })
  assert.deepEqual(acts(m, 'keep'), [])
  m.set({ data: {} }); await w.T.go(64)
  assert.notEqual(m.c._game, old); assert.equal(m.c._game.phase, 'play')
  listener({ x: 9, y: 8 }); old.fail(); old.tick(80); m.call('fail')
  assert.equal(acts(m, 'refresh').length, 0)
  const r = reply(RUN.hp, p)
  m.set({ run: r }); m.set({ run: r }); await w.T.go(20000)
  assert.deepEqual(acts(m, 'heal'), [p]); assert.equal(m.of('done').length, 1)
  assert.equal(gains(m), 1); assert.deepEqual(w.left(), NONE)
})

test('坏读数等重试，后台不提交；重进重新判断设备，旧存档不能直接补', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, RUN.sta); await w.T.go(32)
  w.acc.forEach((f) => { f({}); f({ x: NaN, y: 0 }) })
  w.T.run(5400)
  assert.match(m.data.bub.text.replace(/\n/g, ''), /感觉不到摇/)
  assert.equal(m.data.rows[0].n, 0); assert.equal(gains(m), 0)
  w.T.run(2100)
  assert.equal(m.data.retry, true); assert.equal(m.c._game.left, 60)
  assert.deepEqual(acts(m, 'heal'), [])
  m.hide(); m.call('fail'); m.call('onRetry'); w.T.run(50000)
  assert.equal(m.of('act').length, 0); assert.equal(gains(m), 0)
  m.show(); m.set({ data: { back: true } })
  assert.deepEqual(acts(m, 'keep'), [])
  m.detach(); assert.deepEqual(w.left(), NONE)
  const kept = { at: F.keyOf(F.job(RUN.sta)), left: 0, ball: 2, wait: 0 }
  const q = mount(w, RUN.sta, { kept }); await w.T.go(4400)
  assert.equal(q.c._game.left, 60); assert.equal(q.of('act').length, 0)
  w.T.run(3000)
  assert.deepEqual(acts(q, 'heal'), []); assert.equal(w.left().sensors, 0)
  assert.equal(q.data.retry, true); q.call('onRetry'); await w.T.go(32)
  assert.equal(q.c._game.left, 60); assert.equal(q.of('act').length, 0)
  shake(w, q)
  const p = { what: 'sta', seq: 0, ball: 1 }
  assert.equal(q.c._game.left, 0); assert.deepEqual(acts(q, 'heal'), [p])
  const r = reply(RUN.sta, p); q.set({ run: reply(r, p) }); w.T.run(3000)
  assert.equal(q.of('done')[0].stat.sta, 1); assert.deepEqual(w.left(), NONE)
})

// 实际总控接 act、传 data.back / kept、接 answer；只有请求出口用本地回执。
test('总控保留在途 heal，退场丢弃新提交，迟到回执只更新一次，重进不再弹球', async (t) => {
  const w = world(); t.after(() => w.end())
  const run = { ...RUN.hp, road: { now: 1 } }
  let stage = flow.next(flow.create(), { type: 'run', run })
  const go = (event) => { stage = flow.next(stage.state, event) }
  const ball = () => stage.view.parts.find((p) => p.name === 'run-ball')
  const m = mount(w, run, ball().data); await w.T.go(32)
  m.c.on = (name, d) => { if (name === 'act') go({ type: 'act', name: d.type, payload: d.payload }) }
  shake(w, m)
  const { ask } = stage, requests = []
  assert.equal(ask.op, 'heal')
  let complete
  const api = createRunApi({ topicId: 'test', sessionId: run.sessionId, send(url, method, data) {
    requests.push({ url, method, data })
    return new Promise((resolve) => { complete = () => resolve({ code: 200, data: reply(run, data) }) })
  } })
  const result = wire.run(api, ask)
  assert.deepEqual(requests, [{ url: '/api/play/check/run/heal', method: 'POST',
    data: { topicId: 'test', sessionId: run.sessionId, what: 'hp', seq: 0, ball: 1 } }])
  go({ type: 'page', name: 'back' }); assert.equal(ball().data.back, true)
  m.set({ data: ball().data }); assert.deepEqual(acts(m, 'keep'), [])
  go({ type: 'act', name: 'heal', payload: { ...ask.args, ball: 2 } })
  assert.deepEqual(stage.state.queue, [])
  go({ type: 'tick', key: stage.view.timers.find((x) => x.do === 'leave').key })
  m.detach(); assert.equal(stage.view.scene, 'story'); assert.equal(stage.state.flight.id, ask.id)
  complete()
  const event = { type: 'answer', id: ask.id, res: await result }
  go(event); go(event); go({ type: 'page', name: 'heal' })
  assert.equal(stage.state.run.stat.hp, 1); assert.equal(stage.state.run.heals.hp, 1)
  assert.equal(ball(), undefined); assert.equal(stage.ask, null)
  assert.equal(requests.length, 1); assert.equal(gains(m), 0); assert.equal(m.of('done').length, 0)
  api.free(); assert.deepEqual(w.left(), NONE)
})

for (const reduced of [false, true]) test('零进度存档不能触发补交，重新摇满才可重试，减弱动态=' + reduced, async (t) => {
  const w = world(); t.after(() => w.end())
  const kept = { at: F.keyOf(F.job(RUN.hp)), left: 0, ball: 1, wait: 0 }
  const m = w.mount(dir, { show: true, run: RUN.hp, data: { kept }, reduced })
  await w.T.go(32)
  w.acc.forEach((f) => f({ x: 0, y: 0, z: 1 }))
  m.call('onRetry'); m.call('noop'); w.T.run(60000)
  assert.equal(m.c._game.left, 60); assert.equal(m.of('act').length, 0)
  assert.equal(gains(m), 0); assert.equal(m.data.rows[0].n, 0)
  shake(w, m); const [p] = acts(m, 'heal')
  m.call('fail'); m.call('fail'); w.T.run(2100)
  assert.deepEqual(acts(m, 'heal'), [p, p])
  m.set({ data: { back: true } }); await w.T.go(10000)
  assert.deepEqual(acts(m, 'keep'), []); assert.equal(gains(m), 0)
  assert.equal(acts(m, 'heal').length, 2); assert.deepEqual(w.left(), NONE)
})

test('换局时取消旧场的重交；迟到的传感器失败不影响新局', async (t) => {
  const starts = [], w = world({ wx: { startAccelerometer(o) { starts.push(o) } } }); t.after(() => w.end())
  const m = mount(w, RUN.hp); await w.T.go(32)
  shake(w, m); m.call('fail')
  m.set({ run: { ...RUN.sta, sessionId: 'next' } }); await w.T.go(32)
  starts[0].fail(); starts[0].fail()
  w.acc.forEach((f) => f({ x: 0, y: 0, z: 1 })); w.T.run(16000)
  assert.equal(m.c._game.left, 60); assert.equal(acts(m, 'heal').length, 1)
  m.detach(); starts[1].fail(); w.T.run(9000)
  assert.equal(m.of('done').length, 0); assert.deepEqual(w.left(), NONE)
})

test('挂载中途切后台不留计时器，重开监听收不到首帧时不被旧读数干扰', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, RUN.hp)
  m.hide(); assert.deepEqual(w.left(), NONE); await w.T.go(9000)
  assert.equal(m.of('act').length, 0); assert.deepEqual(w.left(), NONE)
  m.show(); await w.T.go(32)
  const [old] = w.acc
  old({ x: 0, y: 0, z: 1 }); w.T.run(8000)
  assert.equal(m.c._game.left, 60); assert.equal(m.of('act').length, 0)
  m.hide(); m.show(); m.show(); old({ x: 5, y: 3 })
  w.T.run(4400); assert.equal(m.c._game.numb, false)
  w.T.run(3000); assert.equal(m.data.retry, true); assert.deepEqual(acts(m, 'heal'), [])
  m.call('onRetry'); await w.T.go(32)
  const hand = createHand('用力摇', 4)
  for (let t = 0; t < 7400; t += 20) { w.acc.forEach((f) => f(hand(t / 1000))); w.T.run(20) }
  m.hide(); m.show(); w.T.run(6000)
  const left = m.c._game.left
  assert.ok(left > 0 && left < 60); assert.equal(m.data.retry, true); assert.equal(m.of('act').length, 0)
  m.call('onRetry'); await w.T.go(32); assert.equal(m.c._game.left, left)
  shake(w, m); assert.equal(m.c._game.left, 0)
  assert.deepEqual(acts(m, 'heal'), [{ what: 'hp', seq: 0, ball: 1 }])
  m.detach(); assert.deepEqual(w.left(), NONE)
})

test('后台收到成功回执，回前台只结算一次，不再启动感应', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, RUN.hp); await w.T.go(32)
  shake(w, m); w.T.run(800); m.hide()
  const r = reply(RUN.hp, acts(m, 'heal')[0])
  m.set({ run: r }); m.call('fail'); m.set({ run: RUN.hp }); w.T.run(30000)
  assert.equal(gains(m), 0); assert.equal(w.left().sensors, 0)
  m.show(); m.show(); w.T.run(5000)
  assert.equal(gains(m), 1); assert.equal(m.of('done').length, 1)
  assert.equal(acts(m, 'heal').length, 1); assert.equal(w.order.length, 2)
  assert.deepEqual(w.left(), NONE)
})

test('两项归零，返回故事丢了 what 也接着补原来的体力；清空局状态后旧回调失效', async (t) => {
  const w = world(); t.after(() => w.end())
  const m = mount(w, RUN.all, { kept: { at: '9000001:sta:2', left: 7 } })
  await w.T.go(32)
  assert.equal(m.c._game.left, 7); assert.equal(m.data.rows[0].k, 'sta')
  shake(w, m); m.call('fail')
  assert.deepEqual(acts(m, 'heal'), [{ what: 'sta', seq: 2, ball: 1 }])
  m.set({ run: null }); w.T.run(60000)
  assert.equal(acts(m, 'heal').length, 1); assert.deepEqual(w.left(), NONE)
})
