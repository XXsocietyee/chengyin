'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone } = require('../feel/phone')
const { bare } = require('../m5-0/load')

function host(t, name) {
  const p = phone(16)
  t.after(p.free)
  const query = []
  const path = name === 'run-passport' ? 'subpackagePass/run-passport' : 'pages/playrun/components/' + name
  const c = {
    ...bare(path).methods, _on: true, _up: true, _s: 1, data: {},
    setData(d, cb) { Object.assign(this.data, d); if (cb) cb() },
    createSelectorQuery() { return { select() { return this }, fields() { return this }, exec(cb) { query.push(cb) } } }
  }
  return { p, c, query }
}

test('拼星关闭重开，两次同名选择器中旧回调不能再取画笔', t => {
  const { c, query } = host(t, 'run-feel')
  const out = c._out(), box = { x: 0, y: 0, w: 100, h: 100 }
  out.open(box, () => assert.fail('旧画笔接管新事件'))
  out.close()
  let painted = false
  out.open(box, () => { painted = true })
  query[0]([{ node: { getContext() { assert.fail('旧节点被取用') } } }])
  query[1]([{ node: wx.createOffscreenCanvas({}) }])
  assert.ok(painted)
  c._on = false
  c._drop()
})

test('故事回声换行时作废查询，不画旧行也不堵导出队列', async t => {
  const { c, query } = host(t, 'story-echo')
  const result = c._shot({ w: 100, h: 100, k: 1 }, () => assert.fail('画在新一轮的画布上'))
  c._turn = 2
  c._free()
  query[0]([{ node: { getContext() { assert.fail('用了过期查询') } } }])
  assert.ok(!await result)
})

test('回声连画两张，第二张接住同一节点，末张释放两拍后才撤', async t => {
  const { p, c, query } = host(t, 'story-echo')
  const cv = wx.createOffscreenCanvas({})
  for (let i = 0; i < 2; i++) {
    const result = c._shot({ w: 100, h: 100, k: 1 }, () => {})
    query.shift()([{ node: cv }])
    await p.go(60)
    assert.ok(await result)
    assert.ok(c.data.primed)
    c._free()
    assert.equal(cv.width, 0)
    await p.go(16)
    assert.ok(c.data.primed)
  }
  await p.go(32)
  assert.equal(c.data.primed, false)
})

test('骰子先释放再通知地图，空节点至少两帧后才拆', async t => {
  const { c, p } = host(t, 'run-duel')
  const cv = c._cv = wx.createOffscreenCanvas({})
  cv.width = 100
  c._s = { bare() {} }
  c._clock = { free() {} }
  const marks = []
  c.setData = (d, cb) => { if (d.cvs) marks.push(['拆', p.now(), cv.width]); if (cb) cb() }
  c.fireAct = type => marks.push([type, p.now(), cv.width])
  c._strip()
  await p.go(120)
  assert.equal(marks.length, 2)
  assert.deepEqual(marks[0], ['die-canvas-freed', 0, 1])
  assert.equal(marks[1][2], 1)
  assert.equal(marks[1][0], '拆')
  assert.ok(marks[1][1] - marks[0][1] >= 32)
})

test('护照场景失败时先空出原槽，再开平页的两块二维画布', async t => {
  const { c, p, query } = host(t, 'run-passport')
  const cv = wx.createOffscreenCanvas({})
  const job = c._job = { glCanvas: cv, clock: { free() {} }, simple: true }
  c.data.scene = true
  c._scene = async () => false
  await c._mount(job)
  assert.equal(cv.width, 1)
  assert.ok(c.data.scene)
  await p.go(35)
  assert.ok(c.data.switching)
  assert.equal(query.length, 0)
  await p.go(60)
  assert.equal(query.length, 2)
  assert.ok(!c.data.scene && !c.data.switching)
})

test('天空静态底换页后，迟到的导出结果不再读取', async t => {
  const p = phone(16)
  t.after(p.free)
  const { createBackdrop } = require('../../../pages/playrun/story/backdrop')
  const page = { _look: { dice: true }, _chapterWeather: () => '', data: {} }
  const world = { handles: () => true, create: () => ({}), backdrop() {}, draw() {}, free() {} }
  let shot
  wx.canvasToTempFilePath = o => { shot = o }
  const sky = createBackdrop({ world, page })
  sky.sync()
  await p.go(5)
  sky.free()
  assert.equal(shot.canvas.width, 0)
  shot.success({ get tempFilePath() { assert.fail('换页以后还在处理截图') } })
})

test('骰子丢失画笔，重挂前先空一拍，离开后旧查询不能接管', async t => {
  const { p, c, query } = host(t, 'run-duel')
  c._cv = wx.createOffscreenCanvas({})
  c._lost = 0
  c._timers = []
  c._clock = { use() {}, free() {} }
  c._s = { revive() { assert.fail('旧查询又恢复了绘制') }, free() {} }
  const events = []
  c.setData = (x, cb) => { if (x.cvs) events.push([p.now(), x.cvs.length]); if (cb) cb() }
  c._remount()
  await p.go(120)
  assert.equal(events[0][1], 0)
  assert.ok(events[0][0] >= 32 && events[1][0] > events[0][0])
  c._free()
  query[0]([{ node: { set width(w) { assert.fail('离开后还在改原生节点') } } }])
})

test('结算骰子在导出时退出，立即归还离屏画布，重复回执不再改尺寸', async t => {
  const { p, c } = host(t, 'run-trio')
  const spec = bare('pages/playrun/components/run-trio')
  let pending
  wx.canvasToTempFilePath = o => { pending = o }
  c.data = { show: true, look: 'paper', pal: 'default', data: { dice: [{ kind: 'start', n: 12, total: 12, need: 10, ok: true }] } }
  c._live = true
  c.triggerEvent = () => assert.fail('退出后才完工')
  c._sync()
  assert.ok(pending && pending.canvas.width > 1)
  c._live = false
  spec.life.detached.forEach(fn => fn.call(c))
  assert.equal(pending.canvas.width, 1)
  Object.defineProperty(pending.canvas, 'width', { set() { assert.fail('退出后还写入离屏画布') } })
  pending.success({ tempFilePath: 'late' })
  pending.fail()
  await p.go(100)
})
