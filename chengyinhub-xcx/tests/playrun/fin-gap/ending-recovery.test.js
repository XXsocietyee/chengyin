'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const dice = require('../../../pages/play/utils/dice-run.js')
const plain = require('../../../pages/play/utils/dice-plain.js')
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js')
const modal = require('../../../utils/modal.js')
const { component } = require('../story-page/mount.js')
const sample = require('../../../../contract/dice-run/samples.json')['圆满']
const chapter = { id: 1, blocks: [{ type: 'text', content: '尾声' }] }
const ok = { code: 200, data: { story: { chapter } } }
const flush = () => new Promise((resolve) => setImmediate(resolve))

function page(t) {
  const jobs = [], prompts = [], played = [], told = []
  t.mock.method(modal, 'show', (m) => prompts.push(m))
  const send = (url, method) => {
    assert.equal(method, 'GET')
    assert.equal(url, '/api/play/journey/ending')
    return new Promise((resolve, reject) => jobs.push({ resolve, reject }))
  }
  const p = {
    ...dice.methods(send, {}), ...plain.methods(send, {}),
    data: { topicId: 2, dice: { on: true } }, _diceStage: { data: { run: sample } },
    _runSessionScope() { return { topicId: this.data.topicId, routeSessionId: this.sid } },
    _playEndingChapter(ch, after, current) { played.push({ ch, after, current }) },
    _diceTell(name) { told.push(name) }, sid: '1',
  }
  return { p, jobs, prompts, played, told }
}

test('结局预取和讲述共用一次读取。断网重试的重复回调不能跳过或重放', async (t) => {
  const { p, jobs, prompts, played, told } = page(t)
  p._diceEndAsk(); p._diceTale(); p._diceTale()
  assert.equal(jobs.length, 1)
  jobs[0].resolve({ netFail: true })
  await flush()
  assert.equal(prompts.length, 1)
  for (const confirm of [true, true, false]) prompts[0].success({ confirm })
  await flush()
  assert.equal(jobs.length, 2)
  assert.deepEqual(told, [])
  jobs[1].resolve(ok)
  await flush()
  assert.equal(played.length, 1)
  assert.deepEqual(played[0].ch.blocks, chapter.blocks)
  played[0].after(); played[0].after()
  assert.deepEqual(told, ['ending-bottom'])
})

test('慢网无回调时可以重试，超时的旧章节不再上屏', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { p, jobs, prompts, played, told } = page(t)
  p._diceTale()
  t.mock.timers.tick(6000); await flush()
  assert.equal(prompts.length, 0)
  t.mock.timers.tick(15000); await flush()
  assert.equal(prompts.length, 1)
  prompts[0].success({ confirm: true })
  jobs[0].resolve(ok); await flush()
  assert.deepEqual(played, [])
  jobs[1].resolve({ code: 200, data: null }); await flush()
  assert.deepEqual(told, ['ending-bottom'])
})

test('换局不复用旧预取，旧失败不能清掉新请求，离开后章末回调失效', async (t) => {
  const { p, jobs, prompts, played, told } = page(t)
  p._diceTale()
  p.sid = '2'; p._diceTale()
  assert.equal(jobs.length, 2)
  jobs[0].reject(new Error('offline')); await flush()
  assert.equal(prompts.length, 0)
  p._diceEndAsk()
  assert.equal(jobs.length, 2)
  jobs[1].resolve(ok); await flush()
  assert.equal(played.length, 1)
  p._playDisposed = true
  played[0].after()
  assert.deepEqual(told, [])
})

test('异常响应不能当作空章节，旧弹窗不能操作新局', async (t) => {
  const { p, jobs, prompts, played, told } = page(t)
  p._diceTale()
  jobs[0].resolve({ code: 200, data: { chapter: { blocks: '坏数据' } } }); await flush()
  assert.equal(prompts.length, 1)
  p._diceStage.data.run = { ...sample, sessionId: 'new' }
  prompts[0].success({ confirm: true }); prompts[0].success({ cancel: true }); await flush()
  assert.equal(jobs.length, 1)
  assert.deepEqual([played, told], [[], []])
})

test('按钮版切局后不接旧结局，重复完成只打开一次', async (t) => {
  const { p, jobs, played } = page(t)
  let finishes = 0
  p.openFinish = () => { finishes++ }
  p._boundPlayOwner = p._sessionKey = () => ''
  p._plain = { run: sample, told: true }
  p._plainTale(sample)
  p._plain.run = { ...sample, sessionId: 'new' }
  jobs[0].resolve(ok); await flush()
  assert.equal(played.length, 0)
  p._plainTale(p._plain.run)
  jobs[1].resolve(ok); await flush()
  assert.equal(played.length, 1)
  played[0].after(); played[0].after()
  assert.equal(finishes, 1)
})

test('按钮版站点全走完也不能用残缺回执通关，重读只发 GET', async () => {
  const calls = [], actions = []
  const send = async (url, method) => {
    calls.push([url, method])
    return { code: 200, data: { ...sample, end: { final: false } } }
  }
  const p = {
    ...plain.methods(send, {}), data: { allDone: true, dice: {} }, _plain: { run: null },
    _plainShow(rows) { actions.push(rows[0].btns.map((b) => b.op)) },
  }
  await p._plainRead()
  assert.deepEqual(actions, [['read']])
  assert.deepEqual(calls, [[plain.STATE, 'GET']])
  assert.equal(p._plain.run, null)
})

test('断网手动跳过不写已读，返回正文即使没有结局章也可再收下', async (t) => {
  const { p, jobs, prompts, told } = page(t)
  const seen = t.mock.method(require('../../../pages/play/utils/story-continuous.js'), 'markSeen', () => {})
  p._diceTell = dice.methods(null, {})._diceTell
  p._diceStage.tell = (name) => told.push(name)
  p._dice = { tail: () => { p._diceTell('memento'); return true } }
  p._diceTale()
  jobs[0].reject(new Error('offline')); await flush()
  prompts[0].success({ cancel: true }); prompts[0].success({ confirm: true }); await flush()
  assert.equal(jobs.length, 1)
  assert.equal(seen.mock.callCount(), 0)
  assert.equal(p._diceTail(), true)
  assert.deepEqual(told, ['ending-bottom', 'memento'])
})

test('连续两局都在读结局，换局重报一次场景，同局重读不重报', () => {
  const c = component(path.resolve(__dirname, '../../../pages/playrun/components/run-stage/index'), {})
  c._s = { seen: sample }
  c._v = { scene: 'read', step: 'text' }
  c._report()
  c._s.seen = { ...sample, sessionId: 'next' }
  c._report(); c._report()
  assert.deepEqual(c.sent.map(([name]) => name), ['run', 'view', 'run', 'view'])
})

test('收场回调重复不能退回等待，结尾已定不再发起掷骰或确认', () => {
  let s = { ...flow.create({ book: true }), run: { ...sample, echo: [] }, scene: 'duel', kind: 'end', early: true }
  const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
  const done = { type: 'done', part: 'run-duel' }
  go(done); go({ type: 'page', name: 'tale-laid' }); go(done)
  assert.equal(s.tale, 'text')
  for (const name of ['roll', 'accept', 'reroll', 'nudge']) assert.equal(go({ type: 'act', name, payload: { at: 'end' } }).ask, null)
})

test('丢了本地进度重读正文，坏画布退回静态结局，收下只通知一次', () => {
  let s = flow.create({ taleDone: false, book: true })
  const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
  const take = { type: 'act', name: 'memento' }
  go({ type: 'run', run: sample })
  assert.equal(s.scene, 'read')
  assert.deepEqual(go(take).tell, [])
  go({ type: 'page', name: 'ending-bottom' })
  const v = go({ type: 'broken', part: 'story-ending' }).view
  assert.equal(v.still.do, 'memento')
  const press = { type: 'press', on: 'still', do: v.still.do }
  assert.deepEqual(go(press).tell.map((m) => m.type), ['tale-done'])
  assert.deepEqual(go(press).tell, [])
  go({ type: 'page', name: 'back' })
  assert.equal(go({ type: 'page', name: 'memento' }).tell.length, 1)
})

test('缺失结尾回执时只让重读，恢复后新局不继承已读进度，重复旧应答作废', () => {
  let s = flow.create({ taleDone: true, book: true })
  const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
  const id = go({ type: 'begin' }).ask.id
  const reply = { type: 'answer', id, res: { ok: true, run: sample } }
  go(reply)
  go({ type: 'run', run: { ...sample, sessionId: 'next', ending: null } })
  assert.equal(s.notice.do, 'reread')
  const ask = go({ type: 'press', on: 'notice', do: 'reread' }).ask
  assert.equal(ask.op, 'state')
  go({ type: 'answer', id: ask.id, res: { ok: true, run: { ...sample, sessionId: 'next' } } })
  go(reply)
  assert.equal(s.run.sessionId, 'next')
  assert.equal(s.scene, 'read')
})

test('手写画布查询失联时显示原文，迟到的画布不能盖回去', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const c = component(path.resolve(__dirname, '../../../pages/playrun/components/story-ending/index'))
  let respond
  c._live = true; c._flow = {}; c._screen = { dpr: 1 }; c._ink = { w: 80, h: 40 }
  c.createSelectorQuery = () => ({ select() { return this }, fields() { return this }, exec(cb) { respond = cb } })
  c._paintAll()
  t.mock.timers.tick(1000)
  assert.equal(c.data.plain, true)
  respond([{ node: { getContext: () => assert.fail('已过期') } }])
  assert.equal(c._cv, null)
})

test('画布上下文抛错也显示文字，不重复触发章末动作', () => {
  const c = component(path.resolve(__dirname, '../../../pages/playrun/components/story-ending/index'))
  c._screen = { dpr: 1 }; c._ink = { w: 80, h: 40 }
  const node = { getContext() { throw new Error('unavailable') } }
  c.createSelectorQuery = () => ({ select() { return this }, fields() { return this }, exec(cb) { cb([{ node }]) } })
  c._paintAll()
  assert.equal(c.data.plain, true)
  assert.deepEqual(c.sent, [])
  c.gone()
})

test('按钮版初次接手残缺结局，重读前不打开完成页', () => {
  const p = { ...plain.methods(), _plainRead: tRead, data: { allDone: true } }
  let reads = 0
  function tRead() { reads++ }
  p._plainGo({ ...sample, ending: null })
  assert.equal(reads, 1)
  assert.equal(p._plain.run, null)
})

test('先收下、后到卡片，站点快照落后一拍也走图。无坐标直接交接，失败只重读', () => {
  const order = require('../../../pages/play/utils/play-order.js').methods
  for (const hasMap of [true, false]) {
    let s = flow.create({ book: true, map: true, taleDone: true })
    const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
    const tell = (e) => go(e).tell.map((m) => m.type)
    const press = { type: 'act', name: 'memento' }
    go({ type: 'run', run: { ...sample, card: null } })
    assert.deepEqual(tell(press), ['tale-done'])
    assert.deepEqual(tell(press), [])
    let next
    const play = { nodes: [] }
    const p = {
      ...dice.methods(null, {}), ...order,
      data: { dice: { page: { passport: { play } } }, nodes: [{ done: true, lat: hasMap ? 0.01 : 0, lng: 0.01 }] },
      _diceBook() { play.nodes = this.data.nodes.map(({ done, lat, lng }) => ({ done, latitude: lat, longitude: lng })) },
      _diceTell(name) { next = go({ type: 'page', name }) },
    }
    p._dicePage().after()
    if (hasMap) {
      assert.equal(s.scene, 'map')
      assert.equal(next.ask, null)
      for (const step of ['wait', 'up', 'up']) go({ type: 'act', name: 'map', payload: { step } })
      assert.equal(s.step, 'go')
      assert.deepEqual(tell(press), [])
      const done = { type: 'done', part: 'run-map' }
      assert.deepEqual(tell(done), ['map-done'])
      assert.deepEqual(tell(done), [])
      p._dicePage().after('map')
    }
    assert.equal(s.scene, 'passport')
    assert.equal(next.ask.op, 'state')
    go({ type: 'answer', id: next.ask.id, res: { ok: false, why: 'net' } })
    assert.equal(s.notice.do, 'reread')
    const read = go({ type: 'press', on: 'notice', do: 'reread' }).ask
    assert.equal(read.op, 'state')
    go({ type: 'answer', id: read.id, res: { ok: true, run: sample } })
    assert.equal(s.notice, null)
    assert.deepEqual(tell(press), [])
  }
})

test('收下时重读回执残缺，原局恢复后接着走一次，换局不代收', () => {
  for (const same of [true, false]) {
    let s = flow.create({ book: true, taleDone: true })
    const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
    go({ type: 'run', run: sample })
    go({ type: 'run', run: { ...sample, ending: null } })
    assert.deepEqual(go({ type: 'act', name: 'memento' }).tell, [])
    const read = go({ type: 'press', on: 'notice', do: 'reread' }).ask
    const run = same ? sample : { ...sample, sessionId: 'next' }
    const reply = { type: 'answer', id: read.id, res: { ok: true, run } }
    assert.deepEqual(go(reply).tell.map((m) => m.type), same ? ['tale-done'] : [])
    assert.deepEqual(go(reply).tell, [])
  }
})

test('章名就位后只通知一次，迟到的测量不能揭开下一局', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const { p, jobs, told } = page(t)
  const callbacks = []
  Object.assign(p.data, { sky: true, chapter: { ending: true }, chapterGate: {} })
  Object.assign(p, {
    _diceTell: dice.methods()._diceTell, setData(x, cb) { cb() },
    _diceSet(x) { Object.assign(this.data.dice, x) },
    createSelectorQuery() { return { select() { return this }, boundingClientRect() { return this }, exec(cb) { callbacks.push(cb) } } },
  })
  p.data.dice.h = 800
  p._diceStage.tell = (name) => told.push(name)
  const show = () => p._diceTale({ shown: () => p._diceTell('tale-laid') })
  show()
  jobs[0].resolve(ok); await flush()
  assert.deepEqual(told, [])
  p.sid = '2'; show()
  jobs[1].resolve(ok); await flush()
  callbacks[0]([{ top: 100 }])
  assert.deepEqual(told, [])
  t.mock.timers.tick(1300)
  callbacks[1]([{ top: 100 }])
  assert.deepEqual(told, ['tale-laid'])
  assert.equal(p.data.dice.hush, false)
})

test('路线图挂载与超时不逐帧轮询，重复布钟、切后台不多发', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const c = component(path.resolve(__dirname, '../../../pages/playrun/components/run-stage/index'), {})
  const calls = [], clock = t.mock.method(global, 'setTimeout')
  t.mock.method(console, 'warn', () => {})
  c._go = (e) => calls.push(e)
  c._s = { run: sample, visit: 1 }
  c._v = { parts: [{ name: 'run-map', data: {} }], timers: [{ key: 'over', ms: 15000 }] }
  c._bells = {}
  c._ring(); c._ring()
  for (let i = 0; i < 62; i++) t.mock.timers.tick(16)
  assert.equal(clock.mock.callCount(), 2)
  assert.deepEqual(calls, [])
  t.mock.timers.tick(8000 - 62 * 16)
  assert.deepEqual(calls, [{ type: 'broken', part: 'run-map' }])
  c._quiet()
  t.mock.timers.tick(15000)
  assert.equal(calls.length, 1)
  c._v.parts = []
  c._ring(); t.mock.timers.tick(15000)
  assert.deepEqual(calls[1], { type: 'tick', key: 'over' })
})

for (const [wait, warm, expectTimeout] of [
  [false, false, true],
  [false, true, false],
  [true, false, false],
  [true, true, false],
]) {
  test(`挂载超时 wait=${wait} warm=${warm}`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const c = component(path.resolve(__dirname, '../../../pages/playrun/components/run-stage/index'), {})
    const calls = []
    c._go = (event) => calls.push(event)
    c._s = { run: { phase: 'DONE' }, visit: 1 }
    c._bells = {}
    const part = { name: 'run-passport', data: {} }
    c._v = { parts: [part], timers: [] }
    c._ring()
    t.mock.timers.tick(1000)
    part.data = { wait, warm }
    c._ring()
    t.mock.timers.tick(13999)
    assert.deepEqual(calls, [])
    t.mock.timers.tick(1)
    const expected = expectTimeout ? [{ type: 'broken', part: part.name }] : []
    assert.deepEqual(calls, expected)
    c._quiet()
    c._ring()
    t.mock.timers.tick(15000)
    assert.deepEqual(calls, expected.concat(expected))
    c._quiet()
  })
}
