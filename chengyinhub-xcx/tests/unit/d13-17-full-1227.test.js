'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { createEnv } = require('../playrun/pet/lib/host')
const W = require('../playrun/pet/lib/wxml')
const root = path.resolve(__dirname, '../..')
const dir = 'pages/playkit/components/'

function open(t, type, props, setup) {
  const env = createEnv({ root })
  if (setup) setup(env.wx)
  const comp = env.make(dir + 'playkit-' + type + '/index', { show: true, ...props })
  const c = comp.self, stage = c.selectComponent('#cy-play-stage')
  stage.selectOwnerComponent = () => c
  stage.setData({ reducedMotion: true })
  t.after(() => {
    comp.destroy()
    assert.deepEqual(env.clock.errors, [])
    assert.deepEqual(env.calls, [])
  })
  return { c, comp, stage, clock: env.clock, events: name => comp.events.filter(e => e.n === name) }
}

function result(comp, stage, verdict) {
  assert.equal(stage.data.verdict, verdict)
  assert.equal(stage.data.resultAction, '继续')
  assert.equal(stage.__i.find(n => n.at.catchtap === 'onResultTap').length, 1)
  assert.doesNotMatch(comp.text(), /继续/)
}

for (const type of ['steps', 'walk']) {
  test('D13 ' + type + ' 只用回传步数，半程更新三格，防连点，达标后交给台面', t => {
    const { c, comp, stage, events } = open(t, type, { steps: 500, goal: 1000, goalLocked: true })
    const meter = comp.find(n => n.tag === 'include')[0]
    const template = W.parse(fs.readFileSync(path.join(root, dir, 'playkit-' + type, meter.at.src), 'utf8'))
    const read = () => W.expand(template, c.data).map(W.text).join('')
    assert.match(read(), /目标1,000还差500距离≈350米/)
    const tap = () => type === 'walk' ? c.onCta() : c.onRefresh()
    tap()
    tap()
    assert.equal(events(type === 'walk' ? 'sync' : 'refresh').length, 1)
    assert.equal(stage.data.verdict, '')
    comp.props({ steps: 1100 })
    assert.equal(c.data.lcd.percent, 100)
    assert.match(read(), /还差0距离≈770米/)
    if (type === 'walk') {
      tap()
      tap()
      assert.equal(events('claim').length, 1)
    }
    result(comp, stage, 'win')
  })
}

test('D13 内嵌仍为圆环，只有未锁定的目标能按格调整', t => {
  const inline = open(t, 'steps', { inline: true, goal: 500 })
  assert.equal(inline.c.data.full, false)
  assert.equal(inline.comp.find(n => n.at.class?.includes('sp__ring')).length, 1)
  const { c, comp, events } = open(t, 'walk', { goal: 1000 })
  const step = () => c.onStep({ currentTarget: { dataset: { d: 1 } } })
  step()
  assert.equal(events('goalchange')[0].d.goal, 1500)
  comp.props({ goalLocked: true })
  step()
  assert.equal(events('goalchange').length, 1)
  assert.equal(c.data.lcd.goal, '1,000')
})

test('D14 自动读罗盘，回前台重新计时，过期帧不算，站点回执才展示成功', async t => {
  let frame
  const { comp, clock, events, stage } = open(t, 'compass', { target: 0, holdSeconds: 1 }, wx => {
    wx.startCompass = opts => opts.success()
    wx.stopCompass = () => {}
    wx.onCompassChange = fn => { frame = fn }
    wx.offCompassChange = () => { frame = null }
  })
  await clock.tick(40)
  assert.doesNotMatch(comp.text(), /开始/)
  const old = frame
  old({ direction: 0 })
  comp.page('hide')
  assert.equal(frame, null)
  // 测试宿主按标签序号复用子实例，补上微信在 stageKey 改变时执行的重挂。
  assert.equal(comp.self.data.stageKeys[0], 1)
  stage.__i.destroy()
  comp.kids.delete('cy-play-stage#1')
  comp.render()
  comp.page('show')
  old({ direction: 0 })
  assert.equal(events('submit').length, 0)
  for (let i = 0; i < 15 && frame; i++) {
    frame({ direction: 0 })
    await clock.tick(100)
  }
  assert.equal(events('submit').length, 1)
  assert.equal(stage.data.resultAction, '')
  const live = comp.self.selectComponent('#cy-play-stage')
  assert.equal(live.data.resultAction, '')
  assert.equal(events('verdict').length, 0)
  comp.props({ done: true })
  comp.props({ done: true })
  comp.page('hide')
  comp.page('show')
  result(comp, live, 'win')
  assert.equal(events('verdict').length, 1)
})

test('D15 按住和有效音量同时满足才累计，松开回退，达标不再开麦', async t => {
  const listeners = {}
  let starts = 0
  const rec = { start() { starts++; listeners.Start() }, stop() {} }
  for (const name of ['Start', 'Stop', 'Error', 'FrameRecorded']) {
    rec['on' + name] = cb => { listeners[name] = cb }
    rec['off' + name] = () => { delete listeners[name] }
  }
  const { comp, c, clock, stage, events } = open(t, 'shout', { seconds: 1 }, wx => {
    wx.getRecorderManager = () => rec
  })
  const frame = n => listeners.FrameRecorded({ frameBuffer: Int16Array.of(n).buffer })
  c.onHoldDown()
  frame(1)
  const e = { currentTarget: { dataset: { stageKey: c.data.stageKeys[0] } } }
  c.onSample(e)
  c.onCalibrated(e)
  c.onRun(e)
  for (let i = 0; i < 5; i++) { frame(32000); await clock.tick(100) }
  const left = Number(c.data.left)
  c.onHoldUp()
  frame(32000)
  assert.ok(Number(c.data.left) > left)
  assert.equal(events('submit').length, 0)
  c.onHoldDown()
  for (let i = 0; i < 16 && listeners.FrameRecorded; i++) { frame(32000); await clock.tick(100) }
  c.onHoldDown()
  assert.equal(starts, 1)
  assert.equal(events('submit').length, 1)
  assert.ok(events('submit')[0].d.heldMs >= 1000)
  result(comp, stage, 'win')
})

for (const success of [true, false]) {
  test('D16 取消不掷，松手只掷一次，结算后只有台面能继续 ' + success, t => {
    const { c, comp, stage, events } = open(t, 'journey-check', {})
    c.onHoldStart()
    c.onHoldCancel()
    assert.equal(events('action').length, 0)
    c.onHoldStart()
    c.onHoldEnd()
    c.onRoll()
    assert.deepEqual(events('action').map(e => e.d.action), ['roll'])
    const receipt = { success, total: success ? 2 : 1, dc: 2, dice: [1], hp: null, luck: null }
    comp.props({ receipt: { ...receipt, pending: true } })
    assert.equal(stage.data.verdict, '')
    comp.props({ receipt: { ...receipt, settled: true } })
    result(comp, stage, success ? 'win' : 'fail')
  })
}

test('D17 开表后才可输入，键盘完成与确认只交一次，回执前不判', t => {
  const target = t.name.slice(0, 2)
  const { comp, c, stage, events } = open(t, 'typein', { target, seconds: 8 })
  const enter = value => c.onInput({ detail: { value } })
  c.onStart()
  c.onStart()
  enter(target)
  assert.equal(events('start').length, 1)
  assert.equal(c.data.typed, '')
  comp.props({ startConfirmed: true })
  enter(target.slice(0, 1))
  c.onConfirm()
  assert.equal(events('submit').length, 0)
  enter(target)
  assert.equal(events('submit').length, 0)
  c.onConfirm({ detail: { value: target.toLowerCase() } })
  c.onConfirm()
  c.onVerdict({ detail: { timedOut: true } })
  assert.equal(events('submit').length, 1)
  assert.equal(events('submit')[0].d.text, target.toLowerCase())
  assert.equal(stage.data.verdict, '')
  comp.props({ passed: true, attempts: 1 })
  result(comp, stage, 'win')
})

test('D17 超时只交一次，回执后由台面重试，再开局才清掉上轮输入', t => {
  const target = t.name.slice(0, 2)
  const { comp, c, stage, events } = open(t, 'typein', { target, seconds: 8 })
  c.onStart()
  comp.props({ startConfirmed: true })
  c.onInput({ detail: { value: target[0] } })
  stage.fail(true)
  c.onConfirm({ detail: { value: target } })
  assert.equal(events('submit').length, 1)
  assert.equal(stage.data.verdict, '')
  comp.props({ attempts: 1, passed: false, startConfirmed: false })
  assert.equal(stage.data.verdict, 'fail')
  assert.equal(stage.data.resultAction, '再试一次')
  assert.equal(c.data.typed, target[0])
  stage.onResultTap()
  stage.onResultTap()
  assert.equal(stage.data.verdict, '')
  c.onStart()
  assert.equal(events('start').length, 2)
  assert.equal(c.data.typed, '')
})
