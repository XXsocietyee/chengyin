'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const reading = require('../../../pages/playrun/story/reading.js')
const store = H.installGlobals()
const config = H.loadPageConfig()

function story(t, first) {
  store.clear()
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 50000 })
  const p = H.makePage(config, { topicId: 1 })
  p._playOwner = p._playMember()
  p._boundPlayOwner = () => p._playOwner
  Object.assign(p.data, { chapterFull: true, chapter: { id: 1 }, chapterParas: [], reducedMotion: false, dice: { on: true, look: 'paper' } })
  p._sky = true
  p._look = { style: 'PAPER' }
  p._textFx = item => ({ fx: 'type', chars: [...item.text].map((ch, i) => ({ ch, i, w: 30 })) })
  reading.into(p)
  p.createIntersectionObserver = () => ({
    relativeToViewport() { return this },
    observe(sel, fn) { p.seen = i => fn({ id: 'chapter-block-' + i, intersectionRatio: 1 }) },
    disconnect() { p.seen = null }
  })
  // 模拟列表漏报位置，保留页面真实的观察器、隐藏、恢复和出字兜底。
  p.createSelectorQuery = () => ({ select() { return this }, boundingClientRect() { return this }, exec() {} })
  p._settleStory = () => {}
  p._skyBind = () => {}
  p.loadData = () => {}
  p._shownChapterId = ''
  for (const i of [0, 1]) {
    const item = { i, text: '段' + i, kind: 'text', routeAfter: first && i === 0 }
    p.data.chapterParas.push({ ...item, ...p._textFx(item, i) })
  }
  p.measureChapter = config.measureChapter
  p.measureChapter()
  t.mock.timers.tick(125)
  assert.ok(p._inkT && p.seen)
  t.after(() => { p._playDisposed = true; p._readingOff(); p._skyUnwatch() })
  return p
}

test('章首切后台，停止两只出字计时器，回来再显示正文', t => {
  const p = story(t, true)
  assert.ok(p._firstT)
  p.onHide()
  assert.ok(!p.seen && !p._inkT && !p._firstT)
  t.mock.timers.tick(8000)
  assert.ok(p.data.chapterParas.every(row => !row.in))
  p.onShow()
  t.mock.timers.tick(120) // measureChapter 先回调，才开始算章首出字时间
  t.mock.timers.tick(580)
  assert.equal(p.data.chapterParas[0].in, true)
  t.mock.timers.tick(3500)
  assert.equal(p.data.chapterParas[1].in, true)
})

test('露出的字写完，屏外还有字也不空转；滑进来后依然能兜底', t => {
  const p = story(t, false)
  p.seen(0)
  t.mock.timers.tick(4100)
  assert.deepEqual(p.data.chapterParas.map(row => row.in), [true, false])
  assert.ok(!p._inkT)
  p.seen(1)
  t.mock.timers.tick(4100)
  assert.ok(p.data.chapterParas.every(row => row.in && !row.chars))
  assert.ok(!p._inkT)
})

test('章节门停留时不每隔 60 毫秒查一次，点继续仍显示第一段', t => {
  const p = story(t, true)
  p.setData({ 'chapterGate.show': true })
  t.mock.timers.tick(2000)
  assert.ok(!p._firstT && !p._inkT)
  assert.ok(!p.data.chapterParas[0].in)
  const wxml = require('node:fs').readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
  const tap = /bind:continue="(continueChapterGate)"/.exec(wxml)[1]
  p[tap]()
  assert.equal(p.data.chapterGate.show, false)
  t.mock.timers.tick(120)
  t.mock.timers.tick(580)
  assert.equal(p.data.chapterParas[0].in, true)
})
