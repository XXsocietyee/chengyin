'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
function scene(t) {
  H.installGlobals()
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
  const page = H.loadPageConfig(), tick = n => t.mock.timers.tick(n)
  const d = { ...page.data, chapterFull: true, chapter: { id: 2 }, nodes: [{ nodeId: 7 }], dice: { on: true, scene: 'story', cards: { 7: { id: 7, ch: 2 } } } }
  const rect = { left: 14, top: 122, width: 362, height: 372 }, calls = [], hand = []
  wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844 })
  const p = { ...page, data: d, _storyTop: 23, _quizNow: { nodeId: '7', sent: true, stop: 1 },
    _diceStage: { data: {} }, _dice: { view(v) { d.dice.scene = v.scene }, hand(e, pane) { hand.push(pane) } },
    _quizFold() {}, _quizAgain() {}, _taleLet() {}, _diceSet(x) { Object.assign(d.dice, x) },
    createSelectorQuery() { return { select(s) { calls.push(s); return this }, boundingClientRect() { return this }, exec(f) { p.deliver = f; if (!p.wait) f([rect]) } } } }
  const view = (step = '', scene = 'quiz') => p.onDiceView({ detail: { scene, step } })
  return { p, d, tick, view, rect, calls, hand }
}

test('实测卡框进出，重复消息不重播，中途退出后保留原滚动', t => {
  const { p, d, tick, view, rect, calls } = scene(t)
  view(); view(); tick(0)
  assert.deepEqual(calls, ['#dc-7'])
  assert.ok(d.dice.frame.live.includes('translate(14px,122px) scale(' + 362 / 390 + ',' + 372 / 844 + ')'))
  tick(20)
  assert.match(d.dice.frame.live, /460ms cubic-bezier\(\.32,\.72,\.16,1\)/)
  tick(480)
  assert.equal(d.dice.frame, null)
  rect.top = 85
  view('back'); tick(16); tick(20)
  assert.match(d.dice.frame.box, /translate\(14px,85px\)/)
  view('', 'story')
  assert.ok(d.dice.frame.box && !d.dice.frame.live)
  tick(480)
  assert.equal(p._cardFrame, null)
  assert.equal(p._storyTop, 23)
  view(); tick(0); tick(20); tick(480)
  view('leave')
  d.dice.cards[7].done = true
  rect.height = 236
  tick(16); tick(20)
  assert.ok(d.dice.frame.box.includes('scale(' + 362 / 390 + ',' + 236 / 844 + ')'))
  tick(480)
  assert.equal(d.dice.frame, null)
})

test('量不到、丢帧、换章、后台和迟回不会卡住题面', t => {
  const { p, d, tick, view, rect } = scene(t)
  p.wait = true
  view(); tick(0); tick(100)
  assert.match(d.dice.frame.live, /^transition:opacity/)
  p.deliver([rect]); tick(180)
  assert.equal(d.dice.frame, null)
  for (const kind of ['slow', 'scroll', 'chapter', 'hidden', 'throw', 'empty', 'outside', 'ball']) {
    view('', 'story')
    p.wait = true
    const query = p.createSelectorQuery
    if (kind === 'throw') p.createSelectorQuery = () => { throw Error('合成异常') }
    view(); tick(0)
    if (kind === 'chapter') d.chapter.id++
    if (kind === 'hidden') p._themeHidden = true
    if (kind === 'scroll') p._storyTop++
    if (kind === 'ball') view('ball')
    p.deliver([kind === 'empty' ? null : kind === 'outside' ? { ...rect, top: 901 } : rect])
    tick(kind === 'slow' ? 75 : 20)
    assert.ok(!d.dice.frame || !d.dice.frame.box, kind)
    tick(200)
    assert.equal(p._cardFrame, null)
    p._themeHidden = false
    p.createSelectorQuery = query
  }
})

test('往章、回看、减弱动态、普通、圣诞和预览不触发，玩法横划不进宠物', t => {
  const { p, d, view, tick, calls, hand } = scene(t)
  for (const key of ['reducedMotion', 'diceReview', 'carol', 'isPreview', 'isMock']) {
    d[key] = true; view(); tick(0); view('', 'story'); d[key] = false
  }
  d.dice.on = false; view(); tick(0); view('', 'story'); d.dice.on = true
  p._chapterReadCursor = { id: '2' }; view(); tick(0); view('', 'story'); p._chapterReadCursor = null
  assert.deepEqual(calls, [])
  const swipe = () => {
    for (const type of ['touchstart', 'touchend']) {
      const e = { type, currentTarget: { dataset: { pane: 'pet' } } }
      p.onDicePet(e); p.onDiceHand(e)
    }
  }
  for (const patch of [{ quiz: { lock: true } }, { playKit: { show: true } }, { advancedPlay: { show: true } }, { diceReview: {} }, { screen: 'gamePlay' }]) {
    const was = { ...d }
    Object.assign(d, patch); swipe(); Object.assign(d, was); d.diceReview = false
  }
  view(); swipe()
  assert.deepEqual(hand, [])
  view('', 'story'); swipe()
  assert.deepEqual(hand, ['story', 'pet', 'story', 'pet'])
})

function ordinary(t) {
  const s = scene(t), { p, d } = s
  p.setData = patch => {
    for (const [k, v] of Object.entries(patch)) {
      if (k.startsWith('dice.')) d.dice[k.slice(5)] = v
      else d[k] = v
    }
  }
  d.dice = { on: false }
  d.topicId = 17; d.carol = false
  d.chapter.blocks = [{ type: 'node', nodeId: 7, locationRequired: false }]
  d.nodes = [d.nextNode = { nodeId: 7, chapterId: 2, name: '纸片', done: false }]
  d.chapterParas = [{ kind: 'game', nodeId: 7 }]
  p._priorChapters = () => []
  p._diceSet = () => assert.fail('普通故事不能启动骰局')
  p._syncPrior(false); p._diceLaid()
  return s
}

test('普通故事只换外观，走原开始、到站和题壳事件，无证明不回看', t => {
  const { p, d, tick, calls } = ordinary(t)
  assert.equal(d.modern, true)
  assert.equal(d.dice.on, false)
  assert.equal(d.dice.cards[7].place, false)
  assert.equal(d.dice.cards[7].review, false)
  const e = { currentTarget: { dataset: { nodeid: 7, ch: 2 } } }
  let starts = 0, arrived = 0
  p.startStoryGame = x => { assert.equal(x, e); starts++ }
  p.onArriveTap = () => arrived++
  p._arriveTarget = () => d.nextNode
  p.onSeatGo(e)
  assert.equal(starts, 1)
  p._quizNow.stop = 0
  const sent = []
  p.onQuizAct = p.onQuizDone = x => sent.push(x)
  const ink = { detail: { type: 'ink' } }, close = { detail: { type: 'close' } }
  p.onCardQuizAct(ink); tick(0); tick(20)
  assert.match(d.dice.frame.main, /460ms/)
  tick(480); p.onCardQuizAct(close); tick(16); tick(20)
  assert.match(d.dice.frame.main, /translate\(14px,122px\)/)
  tick(480); d.dice.cards[7].done = true
  p.onCardQuizDone(e)
  assert.deepEqual(sent, [ink, close, e])
  tick(16); tick(20); tick(480)
  assert.equal(p._cardFrame, null)
  d.chapter.blocks[0].locationRequired = true
  d.chapterParas = []
  p._diceLaid(); p.onSeatGo(e)
  assert.equal(d.dice.cards[7].place, true)
  assert.equal(arrived, 1)
  d.nodes[0].locked = true; p.onSeatGo(e)
  assert.equal(arrived, 1)
  assert.ok(calls.includes('#dc-7'))
  d.carol = true; p._syncPrior(false)
  assert.equal(d.modern, false)
})

test('支线题壳量支线卡，退场不借主线位置', t => {
  const { p, view, tick, calls } = scene(t)
  p._quizNow = null
  p._diceStage.data.d = { 'q-shell': { stop: 0 } }
  view(); tick(0); tick(20); tick(480)
  view('leave'); tick(16); tick(20); tick(480)
  assert.deepEqual(calls, ['#diceSide >>> .sd__go', '#diceSide >>> .sd__echo'])
  assert.equal(p._cardFrame, null)
})

test('八种公开主体按原壳量框，先量再退出，测不到、重入、迟回和旧章不挂层', t => {
  const { p, d, tick, calls, rect } = ordinary(t)
  d.advancedPlay = { show: true, node: { ...d.nextNode, gamePhoto: 'sample.png' } }
  const order = [], dest = { left: 55, top: 42, width: 230, height: 95 }
  let late
  p.selectComponent = id => ({ measureDiceHero(cb) { order.push(id); late = cb; if (!p.wait) cb(dest) } })
  p.onKitVerdictTap = () => { order.push('原继续'); d.playKit = {}; d.dice.cards[7].done = true; rect.height = 36 }
  for (const k of [{ type: 'qa', mode: 'type' }, { type: 'hangman' }, { type: 'estimate', unit: '个' },
    { type: 'hidden' }, { type: 'mixer', tracks: [{ label: '雨' }] }, { type: 'barter', items: [{ id: 1, name: '叶' }], start: [1] },
    { type: 'testimony', statements: [{ text: '合成句' }] }, { type: 'streetseq', prompt: '观察' }]) {
    d.playKit = { kit: { ...k, nodeId: 7, title: '纸片' }, show: true }
    d.dice.cards[7].done = false
    p._cardKitShown(); p._cardKitShown(); tick(32); tick(0); tick(20)
    assert.match(d.heroFlight.style, /translate\(55px,42px\).*520ms/)
    assert.equal(d.heroFlight.photo, k.type === 'hidden' ? 'sample.png' : '')
    assert.deepEqual(Object.keys(d.heroFlight).sort(), ['id', 'inline', 'opacity', 'photo', 'style', 'word'])
    tick(550)
    d.playKit.readyForBase = true
    p.onCardVerdict()
    assert.deepEqual(order.splice(0), ['#playKit', '#playKit', '原继续'])
    tick(16); tick(20)
    assert.ok(d.heroFlight.style.includes('scale(' + rect.width / 230 + ',' + 36 / 95 + ')'))
    tick(550); assert.equal(d.heroFlight, null)
  }
  assert.equal(calls.filter(x => x === '#dc-7 .dc-subject').length, 16)
  d.playKit = { kit: { nodeId: 7, type: 'hangman', present: 'inline', title: '纸片' } }
  p._chapterReadCursor = {}; p._cardKitShown(); p._chapterReadCursor = null
  d.reducedMotion = true; p._cardKitShown(); d.reducedMotion = false
  d.advancedPlay.node.locked = true; p._cardKitShown(); d.advancedPlay.node.locked = false
  assert.equal(d.heroFlight, null)
  p.wait = true; p._cardKitShown(); tick(32); tick(110)
  assert.deepEqual(order, ['#inlineKit-7'])
  assert.match(d.heroFlight.opacity, /160ms/)
  late(dest); tick(180)
  assert.equal(d.heroFlight, null)
  p._clearCardMotion(); p._cardKitShown(); tick(32)
  p._clearCardMotion(); late(dest); tick(1000)
  assert.equal(p._cardHero, null)
  assert.equal(d.heroFlight, null)
})
