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

for (const dice of [false, true]) test('逐字键盘判对只在共用卡停留，继续一次 ' + (dice ? '掷骰' : '普通'), async () => {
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
  assert.equal(stage.data.outcomeCard?.reply, value + '\n' + reply)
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
  assert.equal(stage.data.outcomeCard.reply, value + '\n' + reply)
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
