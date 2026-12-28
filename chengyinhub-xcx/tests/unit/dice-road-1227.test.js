'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const dice = require('../../pages/play/utils/dice-run.js')
const { lastRollLine } = require('../../pages/play/utils/dice-upgrades.js')

function page(on = true) {
  const node = { nodeId: 1, chapterId: 1, name: '1', lat: 1, lng: 1, done: false }
  return {
    ...dice.methods(undefined, {}),
    data: {
      dice: { on, scene: 'story', page: { ending: {} } }, themeBag: { items: [], counts: {} },
      routeSessionId: 1, chapter: { id: 1 }, chapterFull: true, nodes: [node], carol: false, topicId: 1, gpsOk: true,
    },
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const path = key.split('.'), field = path.pop()
        path.reduce((obj, k) => obj[k], this.data)[field] = value
      }
    },
    fix(offset) {
      this._loc = { latitude: node.lat + offset, longitude: node.lng, accuracy: 1, capturedAt: Date.now() }
      this._leadLay()
      return this.data.dice.leads[node.chapterId]
    },
    tap(pickup) {
      this.onDiceLead({ currentTarget: { dataset: { ch: node.chapterId, nodeid: node.nodeId, pickup } } })
    },
    _applyBagRun(run) { this.bag = run },
    _applyRunPanels(run) { this._runPanels = { run } },
    _taleRun() {},
    _diceKit: { playOf: () => ({ nodes: [] }) },
    _diceBookMore() {},
    _reviewOrderedNodes: () => [],
    _reviewDistanceKm: () => 0,
    _runElapsedSeconds: () => 0,
  }
}

for (const on of [false, true]) {
  const mode = on ? '掷骰' : '普通'
  test('E01–E03 ' + mode + '沿途留线，半程停下，到达不代收，点两次只收一次', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const p = page(on), d = p.data
    d.nodes[0].roadPickup = { id: '1', name: '1' }
    const first = p.fix(.002)
    assert.ok(first.pet.lat < first.player.lat)
    const mid = p.fix(.0008)
    assert.equal(mid.path[0].points.length, 2)
    assert.equal(mid.sniff, true)
    assert.deepEqual(p.fix(.0007).pet, mid.pet)
    t.mock.timers.tick(1500)
    assert.equal(d.dice.leads[1].sniff, false)
    assert.equal(p.fix(0).leadJump, true)
    assert.equal(d.themeBag.items.length, 0)
    p.tap('2')
    assert.equal(d.themeBag.items.length, 0)
    p.tap('1')
    p.tap('1')
    assert.equal(d.themeBag.items.length, 1)
    assert.equal(d.roadPickupBanner.badgeDelta, 1)
    assert.equal(d.dice.leads[1].carrying, null)
    t.mock.timers.tick(2200)
    assert.equal(d.roadPickupBanner, null)
    d.gpsOk = false
    assert.equal(p.fix(0).path, undefined)
  })

  test('E04 ' + mode + '动手重新计时，重进同题不重置次数，提示用尽不问', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const p = page(on)
    let count = 0, available = true
    const pet = { bad(o) { assert.equal(o.hint, true); count++ } }
    const shell = { _ph: 'play', data: { st: {} }, selectComponent: () => pet }
    p.selectComponent = () => shell
    p._diceStage = { selectComponent: () => shell }
    p._quizNow = { nodeId: 1, stop: on ? 1 : 0, veil: true }
    p._quizHintRow = () => available
    p.onQuizAct = () => {}
    const up = () => p.onCardQuizAct({ detail: { type: 'up' } })
    up()
    t.mock.timers.tick(44999)
    p._diceStuckTouch()
    t.mock.timers.tick(44999)
    assert.equal(count, 0)
    t.mock.timers.tick(1)
    assert.equal(count, 1)
    p._diceStuckClear()
    up()
    t.mock.timers.tick(45000)
    assert.equal(count, 2)
    up()
    t.mock.timers.tick(45000)
    assert.equal(count, 2)
    p._quizNow = { nodeId: 2, veil: true }
    up()
    available = false
    t.mock.timers.tick(45000)
    assert.equal(count, 2)
  })
}

test('E03 零件只交一次，回执之前不飞包', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page(), run = { sessionId: 1, road: { now: 1, nodeId: 1 }, leg: { part: '1', stop: 1 }, items: [] }
  p._runPanels = { run }
  p._diceKit.petKit = { things: { partName: id => id, PN: {} } }
  const events = []
  p._diceStage = { onAct: e => events.push(e.detail.type) }
  p.fix(.002)
  p.fix(.0008)
  p.tap('1')
  p.tap('1')
  assert.deepEqual(events, ['pet.take'])
  assert.ok(!p.data.roadPickupBanner)
  run.items = [{ id: '1', from: 'part', stop: 1, in: 'bag', name: '1' }]
  assert.equal(p.fix(.0007).badgeDelta, 1)
})

test('E05 最后一掷优先用作者台词，未配时先看错题，再看一次答对的题', async () => {
  const p = page(), nodes = p.data.nodes
  nodes[0].done = true
  const run = { enabled: true, canRoll: 'end', mid: { ok: true, final: true }, misses: { 1: 2 },
    answers: [{ stop: 1, nodeId: 1, kind: 'choice', payload: {} }] }
  p._diceRead = async () => ({ code: 200, data: run })
  const result = await p._diceSend('', 'GET', {})
  assert.match(result.data.say.end, /卡了你好久/)
  assert.equal(run.say, undefined)
  assert.equal(lastRollLine(run, { roadWin: '1' }, nodes), '1')
  run.misses = {}
  assert.match(lastRollLine(run, null, nodes), /一次就对/)
  run.answers[0].kind = 'story'
  assert.match(lastRollLine(run, null, nodes), /你赢了我/)
})

test('E06–E07 路上定局后最多五行，物品露出七成才展示入包，护照复用原句，旧局回调失效', () => {
  const p = page()
  p.data.chapterFull = false
  const send = run => p.onDiceRun({ detail: { run } })
  send({ sessionId: 1, mid: { ok: false, final: false }, end: { ok: false, final: true } })
  assert.ok(!p.data.dice.lostScene)
  let see
  p.createIntersectionObserver = () => ({
    relativeToViewport() { return this },
    observe(selector, cb) { assert.equal(selector, '#lost-item'); see = cb },
    disconnect() {},
  })
  const run = { sessionId: 1, enabled: true, mid: { ok: false, final: true }, miss: '1\n2\n3\n4\n5\n6',
    items: [{ from: 'mid', in: 'bag', name: '1', id: '1' }] }
  send(run)
  assert.equal(p.data.dice.lostScene.lines.length, 5)
  assert.equal(p.bag.items.length, 0)
  assert.equal(run.items.length, 1)
  see({ intersectionRatio: .69 })
  assert.equal(p.bag.items.length, 0)
  see({ intersectionRatio: .7 })
  assert.equal(p.bag.items.length, 1)
  assert.equal(p.data.dice.page.ending.lostScene.seen, true)
  send({ ...run, canRoll: 'end', say: { end: '1' } })
  send({ ...run, phase: 'DONE' })
  p._diceBook()
  assert.equal(p.data.dice.page.passport.lastLine, '1')
  assert.equal(p.data.dice.page.passport.lostScene.bagItem.id, '1')
  send({ sessionId: 2, enabled: true, items: [] })
  see({ intersectionRatio: 1 })
  assert.equal(p.data.dice.lostScene, null)
  assert.equal(p.data.dice.lastLine, '')
})

test('E07 定稿 lostWay 仅可见时发起领取，背包、结局和护照等同站回执', () => {
  const { item } = require('../../pages/playrun/core/contract.js').ACTIONS
  const p = page(), calls = []
  const send = run => p.onDiceRun({ detail: { run } })
  const run = { enabled: true, sessionId: 1, mid: { ok: false, final: true },
    lostItem: { stop: 2, id: '1', name: '1' }, items: [] }
  let see
  p._dice = { run() {}, act(type, args) { calls.push({ type, args }) } }
  p._diceStage = {}
  p._quizAgain = () => {}
  p.createIntersectionObserver = opts => ({
    relativeToViewport() { return this },
    observe(selector, cb) {
      assert.deepEqual(opts.thresholds, [.7])
      assert.equal(selector, '#lost-item')
      see = cb
    },
    disconnect() {},
  })
  send({ ...run, mid: { ok: false, final: false } })
  assert.equal(see, undefined)
  send(run)
  see({ intersectionRatio: .69 })
  p.data.themeBackpackOpen = true
  see({ intersectionRatio: 1 })
  p.data.themeBackpackOpen = false
  assert.deepEqual(calls, [])
  see({ intersectionRatio: .7 })
  see({ intersectionRatio: 1 })
  send(run)
  const args = item.params(run, 'take', 2, 'mid')
  assert.deepEqual(calls, [{ type: 'item', args }])
  assert.equal(p.data.dice.lostScene.grantItem, false)
  assert.equal(p.bag.items.length, 0)
  const got = { ...run.lostItem, from: 'mid', in: 'bag' }
  for (const other of [{ stop: 1 }, { in: 'wait' }, { from: 'part' }]) {
    const wrong = { ...run, items: [{ ...got, ...other }] }
    assert.equal(item.landed(wrong, args), false)
    send(wrong)
    assert.equal(p.data.dice.page.ending.lostScene.bagItem, null)
  }
  const receipt = { ...run, lostItem: null, items: [got], phase: 'DONE' }
  assert.equal(item.landed(receipt, args), true)
  send(receipt)
  p._diceBook()
  assert.deepEqual(p.bag.items, [got])
  assert.equal(p.data.dice.page.ending.lostScene.seen, true)
  assert.deepEqual(p.data.dice.page.passport.lostScene.bagItem, got)
  assert.equal(calls.length, 1)
})
