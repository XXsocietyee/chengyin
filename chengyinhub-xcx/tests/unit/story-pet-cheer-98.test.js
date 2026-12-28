'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createPet } = require('../../pages/playrun/components/run-pet/core.js')
const { guide } = require('../../pages/play/utils/dice-pet.js')
let component
global.Behavior = b => b
global.Component = c => { component = c }
require('../../pages/playrun/components/run-pet/index.js')
delete global.Component
delete global.Behavior

function rig(t, { inline = false, map = true, tucked = false } = {}) {
  let now = 0, buttons = [], queries = 0
  const W = 305, H = 678, jobs = new Map(), ticks = []
  const later = (fn, ms) => { jobs.set(fn, now + ms); return fn }
  const page = {
    data: { chapterFull: true, nextNode: { nodeId: 4 }, advancedPlay: { inline }, playKit: { kit: inline },
      dice: { scene: 'story', cards: { 4: { goMap: map, pin: map } } } },
    createSelectorQuery() {
      const rows = []
      return {
        selectAll(sel) { rows.push(sel === '.dc-go' ? buttons : []); return this },
        boundingClientRect() {},
        exec(cb) { queries++; cb(rows) }
      }
    }
  }
  global.getCurrentPages = () => [page]
  global.wx = { getWindowInfo: () => ({ windowWidth: W, windowHeight: H }), nextTick: f => ticks.push(f) }
  t.after(() => { delete global.getCurrentPages; delete global.wx })
  const pet = { ...component.methods, _on: true, data: { ...component.data, mode: 'corner', storyCard: true },
    setData(p) { Object.assign(this.data, p) },
    _clk: { now: () => 0, wait: ms => new Promise(resolve => later(() => resolve(true), ms)) } }
  const core = pet._core = createPet({ base: () => now, W, H, mode: 'corner', storyCard: true, data: { tucked },
    onView: p => pet._show(p), emit() {} })
  const g = guide({ now: () => now, later, drop: k => jobs.delete(k), pet: (k, a) => pet[k](...a), line: k => k })
  g.show(false)
  g.done()
  async function step(at) {
    now = at
    for (const [fn, due] of jobs) if (due <= now) { jobs.delete(fn); fn() }
    await Promise.resolve()
    // 只跳过画布绘制，照常走组件的动作、气泡、异步测量。
    pet._last = core.step().key
    pet._frame()
    while (ticks.length) ticks.shift()()
    return pet.data.clearance
  }
  return { pet, core, step, dice: page.data.dice, queries: () => queries, button(top) {
    buttons = [{ top, bottom: top + 44, left: 175, right: 285, width: 110, height: 44 }]
  } }
}

test('回到故事，下一站按钮晚于欢呼首帧，收高后按实际位置避让', async t => {
  const r = rig(t)
  assert.equal(await r.step(349), '')
  const before = await r.step(350)
  assert.equal(r.core.actor.want, 'cheer')
  assert.ok(r.pet.data.line)
  assert.ok(Number(/translateY\((-?\d+)px\)/.exec(before)?.[1]) <= -210)
  r.button(478)
  assert.equal(await r.step(910), 'transform:translateY(-210px)')
  const n = r.queries()
  assert.equal(await r.step(2100), 'transform:translateY(-210px)')
  assert.equal(r.queries(), n)
  assert.equal(await r.step(3150), 'transform:translateY(-210px)')
  assert.equal(r.core.actor.want, 'idle')
})

test('上张卡仍在收高时，按钮尽管能量到，也要为它上移留空', async t => {
  const r = rig(t)
  r.dice.cards[3] = { done: true, fold: true }
  r.button(630)
  assert.equal(await r.step(350), 'transform:translateY(-246px)')
  r.button(510)
  assert.equal(await r.step(910), 'transform:translateY(-178px)')
})

test('查看位置在待机上缘外，跳起时提前避开，滚走复原', async t => {
  const r = rig(t)
  r.button(460)
  assert.equal(await r.step(0), '')
  assert.equal(await r.step(350), 'transform:translateY(-228px)')
  r.button(120)
  r.pet.avoid()
  assert.equal(await r.step(500), '')
  r.button(460)
  r.pet.avoid()
  assert.equal(await r.step(1000), 'transform:translateY(-228px)')
  assert.equal(await r.step(3150), 'transform:translateY(-228px)') // 叠化时上一帧还在
  assert.equal(await r.step(3290), '')
})

test('题面已解锁但成品图仍在回落，查看位置已避开', async t => {
  const r = rig(t)
  Object.assign(r.dice, { scene: 'quiz', lock: false })
  r.button(460)
  assert.equal(await r.step(350), 'transform:translateY(-228px)')
  r.dice.scene = 'story'
  assert.equal(await r.step(910), 'transform:translateY(-228px)')
})

test('答题仍锁定时不按回到故事处理', async t => {
  const r = rig(t)
  Object.assign(r.dice, { scene: 'quiz', lock: true })
  r.button(460)
  assert.equal(await r.step(350), '')
})

test('回落中离场，迟到的收高回调不再量按钮', async t => {
  const r = rig(t)
  await r.step(350)
  const n = r.queries()
  component.pageLifetimes.hide.call(r.pet)
  await r.step(910)
  assert.equal(r.queries(), n)
})

for (const options of [{ inline: true }, { tucked: true }, { map: false }]) {
  test('答题、收起或没有地图时不预留地图位置 ' + JSON.stringify(options), async t => {
    const r = rig(t, options)
    assert.equal(await r.step(0), '')
    assert.equal(await r.step(350), '')
    assert.equal(await r.step(910), '')
  })
}
