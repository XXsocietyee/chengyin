'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js')
const dice = require('../../../pages/play/utils/dice-run.js')

function run(stateVersion, hp, sta = 1) {
  return { enabled: true, phase: 'PLAY', sessionId: 1, stateVersion, road: { now: 1 },
    stat: { hp, sta, luck: 0 }, heals: { hp: 0, sta: 0 }, zero: sta ? [] : ['sta'], misses: { 1: 3 - hp } }
}

function table() {
  const d = { modern: true, carol: false, dice: { on: true, scene: 'story' }, chapterFull: true, reducedMotion: true,
    advancedPlay: { show: true, node: { nodeId: 1 } }, playKit: { show: true, kit: { type: 'hangman', sessionId: 2, version: 1, inputMode: 'keyboard' } } }
  const asks = [], events = new Set()
  let r = flow.next({ ...flow.create(), manualSta: true }, { type: 'run', run: run(1, 3) })
  function go(e) {
    r = flow.next(r.state, e)
    if (r.ask) asks.push(r.ask)
    const part = r.view.parts.find(p => p.name === 'run-feel')
    if (part?.data.event) events.add(part.data.event.id)
    assert.ok(!(part?.data.event && r.view.parts.some(p => p.name === 'run-ball')))
  }
  const tell = (name, payload) => go({ type: 'page', name, payload })
  const page = { ...dice.methods(), data: d, _diceStage: { tell }, onPlayKitAction() {}, _isPlayAccountCurrent: () => true }
  const submit = () => page.onCardKitAction({ detail: { type: 'hangman', action: 'submit' } })
  function reply(version, solved) {
    d.playKit.kit = { ...d.playKit.kit, version, solved, slots: [{ kind: 'FILLED' }] }
    d.playKit.readyForBase = solved
    page._cardKitShown()
  }
  const answer = (id, data) => go({ type: 'answer', id, res: { ok: true, run: data } })
  return { page, go, tell, asks, submit, reply, answer, events, get view() { return r.view }, get state() { return r.state } }
}

test('逐字猜词：每份回包延迟 300 毫秒，错时只播本次服务端扣血，判对不补播', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const wait = fn => { setTimeout(fn, 300); t.mock.timers.tick(300) }
  const x = table()
  for (const v of [2, 3]) {
    x.submit()
    wait(() => x.reply(v, false))
    x.reply(v, false)
    assert.deepEqual(x.asks.map(a => a.op), Array(v - 1).fill('state'))
    assert.equal(x.state.feels.length, 0)
    wait(() => x.answer(x.asks.at(-1).id, run(v, 4 - v)))
    const [f] = x.state.feels
    assert.deepEqual([f.type, f.from, f.to, f.on], ['lose', 5 - v, 4 - v, true])
    assert.equal(x.view.parts.find(p => p.name === 'run-feel').data.kit, true)
    x.go({ type: 'run', run: run(v, 4 - v) })
    assert.equal(x.state.feels.length, 1)
  }
  x.submit()
  wait(() => x.reply(4, true))
  x.go({ type: 'run', run: run(2, 2) })
  assert.equal(x.state.feels.length, 0)
  assert.equal(x.events.size, 2)
  assert.equal(x.state.run.stat.hp, 1)
})

test('判对、退出或换站后才回的旧扣血不播放，迟到状态不能回滚', () => {
  for (const how of ['win', 'close', 'move']) {
    const x = table()
    x.submit()
    x.reply(2, false)
    if (how === 'win') { x.submit(); x.reply(3, true) }
    if (how === 'close') x.page._cardKitLeaving()
    if (how === 'move') x.go({ type: 'run', run: { ...run(3, 2), road: { now: 2 } } })
    x.answer(x.asks[0].id, run(2, 2))
    x.go({ type: 'run', run: run(1, 3) })
    assert.equal(x.events.size, 0)
    assert.equal(x.state.run.stat.hp, 2)
  }
})

test('体力耗尽和重进不抢正文，徽章期间不进球，背包主动恢复且只发一次', () => {
  const x = table(), d = x.page.data
  d.advancedPlay.show = d.playKit.show = false
  x.go({ type: 'run', run: run(2, 3, 0) })
  assert.equal(x.view.scene, 'story')
  assert.equal(x.view.timers.some(t => ['due', 'rest'].includes(t.do)), false)
  assert.equal(flow.next({ ...flow.create(), manualSta: true }, { type: 'run', run: run(2, 3, 0) }).view.scene, 'story')
  x.page._dice = { act: () => x.tell('heal') }
  const open = () => x.page.onDiceAct({ detail: { type: 'heal-open' } })
  d.badgeNextHeld = true
  open()
  assert.equal(x.view.scene, 'story')
  d.badgeNextHeld = false
  open(); open()
  assert.equal(x.view.scene, 'ball')
  assert.equal(x.view.parts.filter(p => p.name === 'run-ball').length, 1)
  assert.equal(x.asks.length, 0)
  const heal = { type: 'act', name: 'heal', payload: { what: 'sta', seq: 0, ball: 1 } }
  x.go(heal); x.go(heal)
  assert.deepEqual(x.asks.map(a => a.op), ['heal'])
  x.answer(x.asks[0].id, run(3, 3))
  x.go({ type: 'done', part: 'run-ball' })
  assert.equal(x.view.scene, 'story')
})
