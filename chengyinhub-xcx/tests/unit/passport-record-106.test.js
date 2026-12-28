'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, X } = require('../playrun/story-page/kit.js')
const { component } = require('../playrun/story-page/mount.js')

async function completed(t) {
  const w = await open({ done: new Set(Array.from({ length: 8 }, (_, i) => i + 1)) })
  t.after(() => w.close())
  const seen = require('../../pages/play/utils/story-continuous.js')
  const prior = seen.seen
  t.mock.method(seen, 'seen', (scope, key) => ['dice-tale', 'dice-passport'].includes(key) || prior(scope, key))
  const state = name => w.call('GET', '/dev/sample', { name }).data
  const done = state().find(name => state(name).phase === 'DONE')
  assert.ok(done)
  await w.enter()
  await w.until(() => w.scene === 'passport', '重开护照')
  const { page } = w, stage = w.stage.c, book = stage.kids['run-passport']
  await w.until(() => book.data.ready && page.data.kitReady, '护照与记录就绪')
  return w
}

test('PN-032 已盖章护照点记录，读本局结算，关掉再开仍是同一本', async t => {
  const w = await completed(t)
  const { page } = w, stage = w.stage.c, book = stage.kids['run-passport']
  const job = book._job, run = page._runPanels.run
  const action = book.data.data.actions.find(a => a.type === 'record')
  assert.ok(action && job && book.data.data.seen)
  const sheet = component(X + '/pages/playkit/components/proto-sheets/index', { look: page.data.lookClass })
  t.after(() => sheet.gone())
  sheet.selectOwnerComponent = () => page
  sheet.ears.close = () => page.closePSheet()
  const openSheet = t.mock.method(page, 'openPSheet')
  const finish = t.mock.method(page, 'openFinish')
  const settle = t.mock.method(page, '_diceFinish')
  const posts = () => w.log.filter(line => line.startsWith('POST '))
  const before = posts()
  for (let i = 1; i <= 2; i++) {
    const press = () => book.onAct({ currentTarget: { dataset: { type: action.type } } })
    press()
    press()
    assert.equal(page.data.pSheet, 'recap')
    assert.equal(openSheet.mock.callCount(), i)
    assert.equal(page.data.showFinish, false)
    sheet.setData({ kind: page.data.pSheet })
    const { v, on } = sheet.data
    assert.equal(on, 'recap')
    assert.equal(v.facts[0].v, run.tally.act + '/' + page.data.nodes.length)
    assert.equal(v.facts.at(-1).v, String(run.tally.first))
    assert.deepEqual(v.dice.dice, [run.start, run.mid, run.end].filter(d => d && d.final))
    assert.equal(v.ending, run.ending.lines[0])
    sheet.onClose()
    sheet.setData({ kind: page.data.pSheet })
    assert.equal(page.data.pSheet, '')
    assert.equal(w.scene, 'passport')
    assert.equal(stage.kids['run-passport'], book)
    assert.equal(book._job, job)
  }
  assert.equal(settle.mock.callCount(), 0)
  assert.equal(finish.mock.callCount(), 0)
  assert.deepEqual(posts(), before)
})

test('PN-032 圣诞、普通、空记录及串局均不打开记录或完成面板', () => {
  const { methods } = require('../../pages/playrun/story/book-panel.js')
  const run = { enabled: true, phase: 'DONE', sessionId: '1', answers: [], tally: { act: 0, first: 0 } }
  const data = { dice: { on: true, scene: 'passport' }, nodes: [{}] }
  const page = { ...methods, data, _runPanels: { run }, openPSheet: assert.fail, _diceFinish: assert.fail }
  page._diceStage = { data: { run, d: { 'run-passport': { trips: [{ id: run.sessionId }] } } } }
  for (const patch of [{ carol: true }, { dice: { on: false } }, { nodes: [] }, { dice: { on: true, scene: 'story' } }]) {
    page.data = { ...data, ...patch }
    page._bookPanel()
  }
  page.data = data
  for (const next of [null, {}, { ...run, tally: null }, { ...run, answers: null },
    { ...run, sessionId: '2' }, { ...run, phase: 'STORY' }]) {
    page._runPanels = next && { run: next }
    page._bookPanel()
  }
  page._runPanels = { run }
  for (const trips of [[], [{ id: '2' }]]) {
    page._diceStage.data.d['run-passport'].trips = trips
    page._bookPanel()
  }
})

const { tree, find } = require('../playrun/m7-g/wxml-tree.js')
const diePath = X + '/pages/playrun/components/story-die/index'
const rb = require('../../pages/play/utils/wxs/story-back.wxs')

function card(t, data) {
  const c = component(diePath, { show: true, look: 'stardust', reduced: true, data })
  c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe() {}, disconnect() {} })
  c.up()
  t.after(() => c.gone())
  return c
}

test('第10项 重新进入后合上已盖章护照，原位重看，再关仍能从左上返回', async t => {
  const w = await completed(t)
  const { page } = w, stage = w.stage.c
  const { dice } = page.data
  const visible = () => rb.reading(page.data.order, page.data.chEnter, dice, page.data.playKit, page.data.advancedPlay, page.data.quiz)
  const serial = stage.data.d['run-passport'].trips[0].serial
  // 回票读票夹列表，返回正文可刷新 state；掷骰和交结算都不应发生。
  const requests = () => w.log.filter(line => (line.startsWith('POST ') && line !== 'POST /api/registration/list') || line.includes('/player-journey/report'))
  const before = requests()
  const finish = t.mock.method(page, '_diceFinish')
  const ending = t.mock.method(page, 'openFinish')
  stage.on.shut = e => page.onDiceShut(e)
  for (let i = 0; i < 2; i++) {
    const book = stage.kids['run-passport']
    await w.until(() => book.data.ready, '护照可以合上')
    assert.equal(book.data.data.trips[0].serial, serial)
    assert.ok(book.data.data.seen)
    assert.ok(!visible())
    book.triggerEvent('shut')
    assert.equal(dice.gone, true)
    book.onAct({ currentTarget: { dataset: { type: 'back' } } })
    await w.until(() => w.scene === 'read' && !dice.veil, '回到故事')
    assert.equal(dice.gone, false)
    assert.equal(dice.ownBack, false)
    assert.ok(visible())
    if (i) break
    const c = card(t, dice.end)
    c.ears.act = e => page.onDiceAct(e)
    const view = tree(diePath + '.wxml', c.data)
    const hit = find(view, 'sd__hit--end')[0][1]
    assert.equal(hit['aria-label'], '重看护照')
    assert.equal(find(view, 'sd-end__say')[0][2], '重看护照')
    c.arrive()
    assert.equal(w.scene, 'read')
    const calls = w.log.length
    c[hit.catchtap]()
    c[hit.catchtap]()
    await w.until(() => w.scene === 'passport', '重看原护照')
    assert.deepEqual(w.log.slice(calls).filter(line => line.includes('/check/run/')), [])
    assert.equal(c.sent.filter(([k, v]) => k === 'act' && v.type === 'book').length, 1)
    assert.ok(!c.sent.some(([k, v]) => k === 'act' && v.type === 'open-roll'))
  }
  assert.deepEqual(requests(), before)
  assert.equal(finish.mock.callCount(), 0)
  assert.equal(ending.mock.callCount(), 0)
  // 走完了：没有「接着走」可问，左上返回直接走
  let left = 0; page.goBackDetail = () => { left += 1 }
  page.openLeaveConfirm()
  assert.equal(left, 1); assert.ok(!page.data.leavePop.show)
})

test('第10项 未完成的末掷仍按原动作去掷，连点只触发一次', t => {
  const data = require('../../pages/playrun/components/story-die/model.js').fromRun({ enabled: true, canRoll: 'end' }, { kind: 'end' })
  const c = card(t, data)
  const view = tree(diePath + '.wxml', c.data)
  assert.equal(find(view, 'sd-end__say')[0][2], '掷最后一次')
  const hit = find(view, 'sd__hit--end')[0][1]
  c[hit.catchtap]()
  c[hit.catchtap]()
  assert.deepEqual(c.sent.filter(([k]) => k === 'act').map(([, v]) => v.type), ['open-roll'])
})
