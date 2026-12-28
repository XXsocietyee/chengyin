'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const store = H.installGlobals()
const config = H.loadPageConfig()
const resume = require('../../../pages/play/utils/story-resume.js')
const quiz = require('../../../pages/playrun/story/quiz.js')
const reading = require('../../../pages/playrun/story/reading.js')
const way = require('../../../pages/playrun/story/way.js')
const flip = require('../../../pages/play/utils/chapter-flip-data.js')

function start(t, dice = true) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  store.clear()
  const p = H.makePage(config, { topicId: 1 })
  t.after(() => { p._playDisposed = true })
  const nodes = [1, 1, 2, 2, 2, 3].map((chapterId, i) => ({
    chapterId, nodeId: i + 1, name: '站' + (i + 1), sortId: i + 1, vm: 0, done: i < 4,
    lat: 1 + i / 100, lng: 1, hasAdvanced: true
  }))
  const chapterCards = [1, 2, 3].map(id => ({
    id, title: '章' + id, blocks: [{ type: 'text', content: '段' + id },
      ...nodes.filter(n => n.chapterId === id).map(n => ({ type: 'node', nodeId: n.nodeId, locationRequired: false }))]
  }))
  p._look = { style: 'PAPER', palette: 'DEFAULT', dice }
  p._routeState = { routeMode: 'LINEAR', sessionId: '1', status: 'ACTIVE', currentNodeId: 5,
    recommendedNodeId: 5, nodeStates: { 5: 'PLAYABLE', 6: 'DISCOVERED_LOCKED' } }
  Object.assign(p.data, { nodes, chapterCards, chapter: p._chapterFromCard(chapterCards[1]), order: 'read', lookOn: true })
  p.data.dice.on = dice
  p._bootDone(nodes)
  p.rebuild()
  p.openChapterFull()
  assert.equal(p.data.chapter.id, 2)
  assert.deepEqual(resume.read(p._runSessionScope()).gates || [], [])
  assert.deepEqual(resume.read(p._runSessionScope()).ends || [], [])
  Object.assign(p, quiz.methods({ passed: k => k.passed, opts: () => [], mineMap: () => ({}), lookOf: () => 'paper', resume }),
    { _landGo: reading._landGo, _landHold: reading._landHold, _settleStory() {}, _quizSpot() {}, _quizMark() {} })
  if (dice) {
    Object.assign(p, way.methods({ resume, land: p._landCurrent }))
    p._dice = { paint() {}, resumeAt() {}, touched: () => 0 }
  }
  const kit = { type: 'match', passed: true, sessionId: '11' }
  p.data.advancedPlay = { show: true, node: nodes[4] }
  p.data.playKit = { quiz: 'on', kit, readyForBase: true }
  p._quizNow = { nodeId: '5', kit, type: kit.type, hints: [], up: true }
  p._fakeGame.continueBase = () => p.onAdvancedReady({ detail: { nodeId: 5 } })
  p._flowHoldKit = fn => fn()
  p._withLookTransition = fn => fn()
  p.loadData = () => {}
  return p
}

function refresh(p, done = true, tail = false) {
  if (done) p.data.nodes[4].done = true
  Object.assign(p._routeState, { currentNodeId: 6, recommendedNodeId: 6, nodeStates: { 5: 'COMPLETED', 6: 'PLAYABLE' } })
  p.data.chapterCards = p.data.chapterCards.map(c => ({ ...c }))
  if (tail) p.data.chapterCards[1].blocks = p.data.chapterCards[1].blocks.concat({ type: 'text', content: '收尾' })
  p.rebuild()
}

function held(p) {
  assert.equal(p.data.chapter.id, 2)
  assert.equal(p._lastActiveChapterId, 2)
  assert.equal(p.data.chapterGate.show, false)
  assert.equal(p.data.routeFly.show, false)
  const s = resume.read(p._runSessionScope())
  assert.deepEqual(s.ends || [], [])
  assert.ok(!s.fx?.['dissolve:2'])
}

function finish(p, ride = false) {
  assert.equal(p.data.chapter.id, 3)
  const end = p.data.chapterGate
  assert.ok(end.show && end.endOnly)
  assert.equal(end.endInfo.title, '章2')
  assert.equal(end.endInfo.rows.find(x => x.k === '站').v, '3/3')
  p.continueChapterGate()
  assert.equal(p.data.routeFly.show, ride)
  if (ride) {
    assert.equal(p.data.routeFly.card.go, '开始第三章')
    p.onRouteFlyGo()
  }
  assert.equal(p.data.chapterGate.show, false)
  assert.equal(p.data.chRide, false)
  assert.equal(p.data.chapterGameAnchor, 'chapter-cur')
  assert.equal(p.data.chapter.name, '章3')
  assert.ok(p.data.chapterParas.some(x => x.text === '段3'))
  assert.equal(p.data.nextNode.nodeId, 6)
  assert.deepEqual(resume.read(p._runSessionScope()).ends, ['3'])
  assert.deepEqual(resume.read(p._runSessionScope()).gates || [], [])
}

test('新局：先到进度、再揭晓和继续，徽章收完只换一次，骑行后落在新章名', async t => {
  const p = start(t)
  p.data.reducedMotion = false
  p._quizSent = '5'
  p._quizJob = {}
  const reply = p._quizTook({ code: 200 })
  refresh(p)
  assert.equal(p.data.doneCount, 5)
  assert.equal(p.data.nextNode.nodeId, 6)
  held(p)
  p._quizHear('read', { text: '' })
  assert.ok(p._landWait)
  refresh(p)
  held(p)
  p._quizHear('done', { text: '' })
  await reply
  assert.equal(p._landWait, null)
  assert.equal(p._quizNow, null)
  held(p)
  p.data.nodes[4].medalName = '章印'
  p.onComplete(5, { medalRank: 1 })
  p._quizLand(5)
  p._resumeChapter()
  assert.ok(p.data.badgeNextHeld)
  refresh(p)
  t.mock.timers.tick(2199)
  held(p)
  t.mock.timers.tick(1)
  assert.ok(p._legHold)
  assert.equal(p.data.routeFly.show, false)
  const then = p._chapterEndThen
  finish(p, true)
  then()
  p._resumeChapter()
  p.rebuild()
  assert.equal(p.data.routeFly.show, false)
  assert.equal(p.data.chapterGate.show, false)
})

test('继续早于回执和章节卡：等真实完成，重拉后不多停一次', async t => {
  const p = start(t)
  p._quizSent = '5'
  p._quizJob = {}
  p._quizHear('done', { text: '' })
  held(p)
  await p._quizTook({ code: 200 })
  p.onComplete(5, {})
  p._quizLand(5)
  p._resumeChapter()
  held(p)
  refresh(p)
  finish(p)
})

test('普通题：收题仍有勋章和徽章，最后关闭的那一层放行', t => {
  const p = start(t, false)
  refresh(p)
  p.data.medal = { show: true }
  p.data.rewardDrop = { show: true }
  p._quizDrop()
  p.closeMedal()
  held(p)
  p.closeRewardDrop()
  finish(p)
  p.closeRewardDrop()
  assert.equal(p.data.chapterGate.show, false)
})

test('收尾未读时先铺收尾，再点继续才换章', t => {
  const p = start(t)
  refresh(p, true, true)
  held(p)
  p._quizDrop()
  assert.equal(p.data.chapter.id, 2)
  assert.ok(p.data.chapterParas.some(x => x.text === '收尾'))
  p.continueChapterStory()
  finish(p)
})

for (const which of ['卸载', '换局', '回看']) test(which + '后旧回调不能推进', t => {
  const p = start(t)
  refresh(p)
  if (which === '卸载') p._playDisposed = true
  if (which === '换局') p._runSessionScope = () => ({ routeSessionId: '2' })
  if (which === '回看') p._chapterReadCursor = { id: 2 }
  p._quizDrop()
  held(p)
})

test('章末图只取刚完成的章或主题场景，缺图留空，统计不补未完成站', () => {
  const prev = { id: 2 }, cards = [prev, { id: 3, cover: 'next.jpg' }]
  const nodes = [true, true, false].map(done => ({ chapterId: 2, done }))
  const card = opt => flip.buildGateFlip({ cards, nodes, chapterId: 3, ...opt }).endInfo
  assert.equal(card().stats[0].v, '2/3')
  assert.equal(card().cover, '')
  const scenes = require('../../../pages/playrun/components/scene-pic/scene.js')
  const theme = { scenes, look: { style: 'PAPER', palette: 'DEFAULT' } }
  prev.atmospherePreset = 'BLUE'
  assert.equal(card(theme).cover, scenes.url('paper', 'blue', 'story'))
  prev.blocks = [{ type: 'image', url: 'chapter.jpg' }]
  assert.equal(card(theme).cover, 'chapter.jpg')
  assert.equal(card({ ...theme, carol: true }).cover, '')
  prev.cover = 'cover.jpg'
  assert.equal(card(theme).cover, 'cover.jpg')
})

test('无章图或加载失败都移除图片和渐变，保留章名与读数', () => {
  const path = require('node:path'), fs = require('node:fs')
  const dir = path.resolve(__dirname, '../../../pages/playkit/components/chapter-flip')
  const { page, pick } = require('../../lib/wxml-nodes.js')
  const render = page(fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), dir)
  const before = global.Component
  let def
  global.Component = d => { def = d }
  try { require(path.join(dir, 'index.js')) } finally { global.Component = before }
  const data = { ...def.data, endCard: { title: '章2', cover: 'cover.jpg' }, endStats: [{ k: '站', v: '3/3' }] }
  assert.equal(pick(render(data), 'cf__cover').length, 1)
  def.methods.onEndCoverErr.call({ _stage: 'end', data, setData(patch) { data.endCard.cover = patch['endCard.cover'] } })
  const nodes = render(data)
  for (const cls of ['cf__cover', 'cf__fade']) assert.equal(pick(nodes, cls).length, 0)
  for (const cls of ['cf__body--plain', 'cf__et', 'cf__sv']) assert.equal(pick(nodes, cls).length, 1)
})

test('回看收起后清除旧题卡变换，让角宠按当前正文重新避让', t => {
  const p = start(t)
  p._quizDrop()
  p.data.diceReview = { dice: true }
  p.data.dice.scene = 'story'
  p._cardFrame = { step: 'leave' }
  p.data.dice.frame = { live: 'transform:scale(.5)' }
  let measured = 0
  p._dicePet = { avoid() { measured++ } }
  p.onCloseDiceReview()
  assert.equal(p.data.diceReview, null)
  assert.equal(p.data.dice.frame, null)
  assert.equal(measured, 1)
})

test('换章时保留队长放行，已收过的章末不重播', t => {
  const p = start(t, false)
  resume.patch(p._runSessionScope(), { ends: ['3'] })
  p._leadHolds = id => id === 3
  refresh(p)
  p._quizDrop()
  assert.ok(p.data.chapterGate.show && p.data.chapterGate.held)
  p._leadHolds = () => false
  p._syncChapterHold()
  assert.equal(p.data.chapterGate.held, false)
})

test('路线上已推荐下一站，本章最后一站还未记完成，不能提前结算', t => {
  const p = start(t)
  p._quizHear('read', { text: '' })
  refresh(p, false)
  p._quizDrop()
  held(p)
  refresh(p)
  finish(p)
})


test('刷新已发出、回调前才出现徽章，仍等到徽章收完', t => {
  const p = start(t)
  p._quizHear('read', { text: '' })
  p._quizDrop()
  const send = p.setData.bind(p)
  let delayed
  p.setData = (patch, cb) => {
    if (cb && patch.fmNodes && !delayed) { delayed = cb; return send(patch) }
    return send(patch, cb)
  }
  refresh(p)
  assert.equal(p._lastActiveChapterId, 3)
  p._holdBadgeNext()
  delayed()
  held(p)
  t.mock.timers.tick(2200)
  finish(p)
})

test('前一站的答题记录不能代替末站的滑动换章', t => {
  const p = start(t)
  p._quizDrop()
  p._quizLaid = { id: '4', ch: '2' }
  refresh(p)
  held(p)
  assert.equal(p._chapterTrailNext.id, 3)
})
