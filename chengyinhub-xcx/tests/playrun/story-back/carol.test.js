'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open } = require('../m7-q/kit.js')

async function branch(t) {
  const w = await open({ topic: 9920001, placed: true, kinds: ['story'], done: new Set([1, 2]),
    body(d) { d.nodes.forEach(n => { n.latitude = 1; n.longitude = 1 }) } })
  t.after(() => w.close())
  await w.enter()
  const p = w.page, d = p.data
  await w.at(3)
  if (d.chapterGate.show) p.continueChapterGate()
  await w.until(() => !d.chapterGate.show, '第二章')
  assert.ok(d.carol && !d.sky && d.chapterPrior.length && !p._isStoryGame(d.nextNode))
  const tap = () => p.openKitStart({ type: 'tap', currentTarget: { dataset: { nodeid: 9003, origin: 'story' } } })
  const enter = async () => {
    await tap()
    assert.ok(d.sheet.show && d.sheet.node.nodeId === 9003, '应打开同一张到站卡')
    await p.carolGo()
    await w.until(() => w.ph === 'play', '分支可作答')
  }
  return { w, p, d, enter }
}

test('颂歌带坐标的分支未答就返回，预取后重开仍走站卡', async t => {
  const { w, p, d, enter } = await branch(t)
  await enter()
  const id = w.kit.kit.sessionId
  p.onCardSystemBack()
  await w.until(() => !d.advancedPlay.show && !d.quiz.show, '收题')
  p._prefetchKit(9003)
  await enter()
  assert.equal(w.kit.kit.sessionId, id)
  assert.equal(d.doneCount, 2)
  assert.ok(!w.srv.sent.some(([op]) => op === 'action'))
  w.answer({ index: 0 })
  await w.until(() => w.kit.kit?.stepId === 's2', '重开后能提交')
  assert.equal(w.srv.sent.filter(([op]) => op === 'action').length, 1)
})

test('颂歌 WebView 分支整屏盖住正文时，保留原列表和滚动位置', async t => {
  const { w, p, d, enter } = await branch(t)
  const rows = d.chapterParas, set = p.setData
  let top = 12000
  p.setData = function (...args) {
    set.apply(this, args)
    if (d.quiz.lock && d.playKit.quiz && d.playKit.show || d.chapterParas !== rows) top = 0
  }
  await enter()
  w.shell.onClose()
  await w.until(() => !d.advancedPlay.show && !d.quiz.show, '收题')
  assert.equal(top, 12000)
  assert.equal(d.chapter.id, 702)
})
