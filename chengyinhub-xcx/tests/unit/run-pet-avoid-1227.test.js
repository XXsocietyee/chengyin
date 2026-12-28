'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')

let petComponent
global.Behavior = b => b
global.Component = c => { petComponent = c }
require('../../pages/playrun/components/run-pet/index.js')

// 分开推进视图更新和测量回调，故意让旧回调晚到。
function mount() {
  const ticks = [], requests = [], writes = []
  const data = { chapterFull: true, dice: { on: true, scene: 'story' }, advancedPlay: {}, playKit: {}, quiz: {} }
  const page = { data, createSelectorQuery() {
    const selectors = []
    return {
      selectAll(s) { selectors.push(s); return this },
      boundingClientRect() {},
      exec(done) { requests.push({ selectors, done }) }
    }
  } }
  global.getCurrentPages = () => [page]
  global.wx = { nextTick: f => ticks.push(f), getWindowInfo: () => ({ windowWidth: 390, windowHeight: 800 }) }
  const pet = Object.assign(Object.create(petComponent.methods), {
    _on: true, _core: { stop() {}, act() {}, pause() {} },
    data: { ...petComponent.data, show: true, mode: 'corner', storyCard: true },
    setData(p) { if ('clearance' in p) writes.push(p.clearance); Object.assign(this.data, p) }
  })
  const flush = () => { while (ticks.length) ticks.shift()() }
  return { page, pet, data, ticks, requests, writes, flush }
}

const rect = top => ({ left: 30, right: 360, top, bottom: top + 44, width: 330, height: 44 })
const arrival = [[rect(660)], [], [], []]
function choices(d) {
  d.advancedPlay = { show: true, inline: true, node: { nodeId: 1 } }
  d.playKit = { show: false, quiz: 'told', told: { node: '1' }, kit: { type: 'branch', present: 'inline' } }
}

test('正文到站和内嵌选择都避让，气泡随动，目标滚走复位', () => {
  const { pet, data, requests, flush, writes } = mount()
  pet.avoid()
  pet.avoid()
  flush()
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].selectors, ['.dc-go', '.tp__option', '.chfull__choice-o', '#diceNext'])
  requests.shift().done(arrival)
  assert.deepEqual(writes, ['transform:translateY(-150px)'])
  choices(data)
  pet.data.line = true
  pet.data.bubbleHigh = 220
  pet.avoid()
  flush()
  requests.shift().done([[], [rect(490), rect(590)], [], []])
  assert.equal(writes.at(-1), 'transform:translateY(-517px)')
  pet.avoid()
  flush()
  requests.shift().done([])
  assert.equal(writes.at(-1), '')
  assert.equal(pet.data.tucked, false)
})

const blocked = [
  x => { x.data.advancedPlay.show = true },
  x => { x.data.playKit = { quiz: 'wait', show: false } },
  x => { x.data.playKit = { quiz: 'on', show: false } },
  x => { x.data.playKit.show = true },
  x => { x.data.quiz.show = true },
  x => { x.data.quiz.lock = true },
  x => { x.data.quiz.veil = true },
  x => { x.data.diceReview = {} },
  x => { x.data.dice.veil = true },
  x => { x.data.storyMap = true },
  x => { choices(x.data); x.data.playKit.quiz = 'on' },
  x => { choices(x.data); x.data.advancedPlay.node.nodeId++ },
  x => { x.data.dice.scene = 'quiz' },
  x => { x.data.dice.scene = 'map' },
  x => { x.data.chapterFull = false },
  x => { x.data.carol = true },
  x => { x.page._themeHidden = true },
  x => { x.page._playDisposed = true },
  x => { x.pet.data.show = false },
  x => { x.pet.data.ball = true },
  x => { x.pet.data.mode = 'quiz' },
  x => { x.pet.stop() },
  x => { petComponent.pageLifetimes.hide.call(x.pet) },
  x => { petComponent.lifetimes.detached.call(x.pet) }
]
for (const phase of ['排队前', '测量前', '回写前']) test(phase + '核对正文、开题和组件状态', () => {
  for (const block of blocked) {
    const x = mount()
    if (phase === '排队前') block(x)
    x.pet.avoid()
    if (phase === '排队前') assert.equal(x.ticks.length, 0, String(block))
    if (phase === '测量前') block(x)
    x.flush()
    if (phase === '回写前') {
      block(x)
      x.requests.shift().done(arrival)
    }
    assert.equal(x.requests.length, 0, String(block))
    assert.equal(x.writes.length, 0, String(block))
  }
})

for (const pause of ['停下', '隐藏']) for (const sent of [false, true]) {
  test(pause + '再恢复，废弃' + (sent ? '在途测量' : '已排队测量'), () => {
    const x = mount()
    x.pet.avoid()
    if (sent) x.flush()
    const old = sent ? x.requests.shift().done : x.ticks.shift()
    if (pause === '停下') {
      x.pet.stop()
      x.pet.act('idle')
    } else {
      petComponent.pageLifetimes.hide.call(x.pet)
      petComponent.pageLifetimes.show.call(x.pet)
    }
    old(arrival)
    assert.equal(x.requests.length, 0)
    assert.equal(x.writes.length, 0)
    x.flush()
    assert.equal(x.requests.length, 1)
    x.requests.shift().done(arrival)
    assert.equal(x.writes.length, 1)
  })
}

test('回到正文重新避让，开题前的回调不能覆盖新位置', () => {
  const x = mount()
  x.pet.avoid()
  x.flush()
  x.data.playKit = { quiz: 'wait' }
  x.pet.avoid()
  x.data.playKit = {}
  x.pet.avoid()
  x.requests.shift().done(arrival)
  assert.equal(x.writes.length, 0)
  x.flush()
  x.requests.shift().done(arrival)
  assert.equal(x.writes.length, 1)
})

test('页面切换后不查旧页面，也不把旧页面尺寸交给新页面', () => {
  for (const sent of [false, true]) {
    const x = mount()
    x.pet.avoid()
    if (sent) x.flush()
    const next = mount()
    x.flush()
    if (sent) x.requests.shift().done(arrival)
    assert.equal(x.requests.length + next.requests.length + x.writes.length, 0)
  }
})

test('普通正文仍避让，同一帧的新请求使旧尺寸失效', () => {
  const x = mount()
  x.data.dice = { on: false }
  x.pet.avoid()
  x.flush()
  x.pet.avoid()
  x.requests.shift().done(arrival)
  assert.equal(x.writes.length, 0)
  x.flush()
  x.requests.shift().done(arrival)
  assert.equal(x.writes.length, 1)
})
