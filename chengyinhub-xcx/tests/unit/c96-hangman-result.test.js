'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view')
const direct = require('../../pages/play/utils/direct-question')
const root = require('node:path').resolve(__dirname, '../..')

function open(n, dice, size) {
  const env = createEnv({ root, size })
  const slots = Array.from({ length: n }, (_, i) => ({ i, kind: 'BLANK' }))
  const view = { sessionId: n, version: 1, playKit: { hangman: { slots } } }
  const game = { data: { state: view }, count: 0, continueBase() { this.count++; return true } }
  const page = {
    data: { modern: true, chapterFull: true, advancedPlay: { show: true, node: {} }, dice: { on: dice } },
    _quizSeatNow() {}, _advancedGameComponent: () => game, _isPlayAccountCurrent: () => true,
  }
  function project() {
    return page.data.playKit = direct.take(page, view, { kit: pickPlayKit(view) })
  }
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, dice, show: true, kit: project().kit })
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-hangman')
  const c = child.self, stage = c.selectComponent('#cy-play-stage')
  c.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => c
  shell.self._pkStage = stage
  stage._pkHost = shell.self
  stage.setData({ reducedMotion: dice })
  return { env, shell, c, child, page, stage, slots, project, view, game }
}

test('整屏键盘一到六格不折行，窗口缩小后不重复扣键盘', () => {
  for (const w of [305, 390, 610]) for (let n = 1; n <= 6; n++) {
    const h = Math.round(w * 1356 / 610), height = Math.round(h * .41)
    const { c, shell, child, env } = open(n, false, { w, h })
    c.onFocus({ detail: { height } })
    const cells = child.find(q => q.at.bindtap === 'onPickCell')
    assert.equal(cells.length, n)
    assert.equal(child.find(q => q.at.class?.split(' ').includes('single')).length, 1)
    const style = c.data.fit
    const [width, tall, line, font] = style.match(/\d+/g).map(Number)
    assert.ok(width * n + (n - 1) * 8 <= 634)
    assert.ok(tall === line && font < tall && Math.abs(tall / width - 1.52) < .03)
    assert.ok(tall * w / 750 <= h - height - 279)
    assert.ok(cells.every(cell => cell.at.style.startsWith(style)))
    env.size.h -= height
    child.page('resize')
    assert.equal(c.data.fit, style)
    assert.equal(c.data.lift, 0)
    shell.destroy()
  }
})

for (const dice of [false, true]) test('逐字键盘判对在翻牌下显示回话，继续一次 ' + (dice ? '掷骰' : '普通'), async () => {
  const { c, shell, env, child, page, stage, slots, project, view, game } = open(3, dice)
  const value = slots.map(s => s.i).join('')
  const reply = String.fromCodePoint(0x2713)
  c.onFocus({ detail: { height: 330 } })
  c.onInput({ detail: { value } })
  const [button] = child.find(q => q.at.bindtap === 'onSubmit')
  assert.equal(button.at['aria-disabled'], false)
  child.fire(button, 'touchstart')
  c.onBlur({})
  c.onKeys({ detail: { height: 0 } })
  child.fire(button, 'touchend')
  child.tap(button)
  c.onSubmit()
  const sent = shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  assert.equal(sent.length, 1)
  direct.submit(page, page.data.playKit.kit)
  view.version++
  view.readyForBase = true
  view.playKit.hangman = { solved: true, slots: slots.map(s => ({ ...s, kind: 'FILLED', ch: sent[0].d.detail.slots[s.i] })),
    display: dice ? '' : value, feedback: dice ? '' : reply }
  if (dice) view.outcomeFeedback = { outcome: 'PASS', reply }
  const state = project()
  assert.equal(state.readyForBase, false)
  assert.ok(direct.holding(page))
  shell.props({ kit: state.kit })
  const run = stage._result
  await env.clock.wait(1500)
  // 12-28 第13项：答案在翻牌上，回话是无底文字。
  assert.equal(stage.data.outcomeCard, null)
  assert.equal(c.data.doneWord, value)
  assert.equal(c.data.passShown, reply)
  assert.equal(child.find(n => n.at.class === 'hm__pass').length, 1)
  assert.deepEqual(child.find(n => n.at.class === 'hm__hook').map(n => n.at.style), ['left:20%', 'right:20%'])
  assert.equal(stage.data.outcomeShown, true)
  assert.equal(stage.data.palShown, true)
  assert.equal(stage.data.resultAction, '继续')
  assert.equal(c.data.held, true)
  assert.ok(!c.data.keys && !c.data.sadPet)
  assert.equal(child.find(n => n.at.bindtap === 'onSubmit').length, 0)
  delete view.outcomeFeedback
  shell.props({ kit: project().kit })
  await env.clock.wait(3000)
  assert.equal(stage._result, run)
  assert.equal(stage.data.outcomeCard, null)
  assert.equal(c.data.passShown, reply)
  const inst = stage.__i
  assert.equal(inst.find(n => n.at.id === 'resultPet').length, 1)
  const actions = inst.find(n => n.at.catchtap === 'onResultTap')
  assert.equal(actions.length, 1)
  stage.onStageTap({})
  assert.equal(inst.events.filter(e => e.n === 'verdicttap').length, 0)
  assert.equal(game.count, 0)
  inst.tap(actions[0])
  inst.tap(actions[0])
  const taps = inst.events.filter(e => e.n === 'verdicttap')
  assert.equal(taps.length, 1)
  for (const tap of taps) direct.next(page)
  assert.equal(game.count, 1)
  shell.destroy()
})

const pets = Object.keys(require('../../pages/playrun/core/pet').PETS)

test('本局角宠用于键盘错答、答对和台面失败，五只逐一核对', async () => {
  assert.equal(pets.length, 5)
  for (const [i, who] of pets.entries()) {
    const { c, shell, env, page, stage, view, project } = open(1, true)
    page.data.dice.pet = pets[(i + 1) % pets.length]
    page._diceStage = { data: { who }, selectComponent: () => null }
    shell.self.selectOwnerComponent = () => page
    c.onInput({ detail: { value: String(i) } })
    c.onSubmit()
    c.keyboardMiss()
    await env.clock.wait(40)
    assert.equal(c.selectComponent('#missPet').data.pet, who)
    c.onClearAll()
    c.onInput({ detail: { value: String(i) } })
    c.onSubmit()
    view.version++
    view.playKit.hangman.solved = true
    shell.props({ kit: project().kit })
    assert.equal(stage.selectComponent('#resultPet').data.pet, who)
    assert.equal(stage.data.outcomeCard, null)
    assert.equal(c.data.passShown, '')
    stage.setData({ verdict: 'fail' })
    assert.equal(stage.selectComponent('#resultPet').data.pet, who)
    assert.equal(stage.data.palKind, 'fail')
    shell.destroy()
  }
})

test('Skyline 只接当前页自己的玩法，断链和换局不复用其他页的宠物', () => {
  const pet = require('../../pages/playkit/utils/kit-pet')
  const previous = global.getCurrentPages
  const host = {}, other = {}
  const page = { data: { dice: { on: true } }, selectComponent: () => host }
  global.getCurrentPages = () => [page]
  try {
    for (const who of pets) {
      page._diceStage = { data: { who } }
      assert.equal(pet(host), who)
      assert.equal(pet(other), pets[0])
      page._plain = { run: { pet: pets[1] } }
      assert.equal(pet(host), pets[1])
      page._plain = null
    }
    page._playDisposed = true
    assert.equal(pet(host), pets[0])
  } finally {
    if (previous) global.getCurrentPages = previous
    else delete global.getCurrentPages
  }
})

test('回话和奖励分开，保留图片、实发券及前三名勋章', () => {
  const { c, shell, stage, view, project } = open(1, false)
  const reply = String.fromCodePoint(0x2713)
  view.version++
  view.playKit.hangman.solved = true
  view.outcomeRules = { pass: { reply, images: [String(view.version)] } }
  view.medal = { name: String(view.version), rank: 1 }
  view.couponIssued = true
  shell.props({ kit: project().kit })
  assert.equal(c.data.passShown, reply)
  const card = stage.data.outcomeCard
  assert.equal(card.reply, '')
  assert.equal(card.images.length, 1)
  assert.equal(card.couponIssued, true)
  assert.equal(card.medals.length, 1)
  assert.equal(view.outcomeRules.pass.reply, reply)
  shell.destroy()
})

test('字盘答对也只留作者回话，旧版保留结果行', () => {
  for (const modern of [true, false]) {
    const env = createEnv({ root })
    const reply = String.fromCodePoint(0x2713)
    const kit = solved => pickPlayKit({ version: 1 + Number(solved), sessionId: 1, playKit: {
      hangman: { inputMode: 'pool', pool: [String(0)], slots: [{}], solved, outcomeRules: { pass: { reply } } }
    } })
    const shell = env.make('pages/playkit/components/playkit/index', { modern, show: true, kit: kit(false) })
    const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-hangman')
    child.self.selectOwnerComponent = () => shell.self
    const stage = child.self.selectComponent('#cy-play-stage')
    stage.selectOwnerComponent = () => child.self
    shell.self._pkStage = stage
    stage._pkHost = shell.self
    shell.props({ kit: kit(true) })
    assert.equal(child.find(n => n.at.class === 'hm__res pk-in').length, modern ? 0 : 1)
    if (modern) {
      assert.equal(child.self.data.passShown, reply)
      assert.equal(stage.data.outcomeCard, null)
    }
    shell.destroy()
  }
})
