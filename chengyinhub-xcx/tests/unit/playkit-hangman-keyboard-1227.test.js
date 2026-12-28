'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view')

function open(props = {}) {
  const env = createEnv({ root: require('node:path').resolve(__dirname, '../..') })
  const kit = pickPlayKit({ version: 1, playKit: { hangman: { slots: [{ i: 0, kind: 'BLANK' }] } } })
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, show: true, kit, hintOn: true, ...props })
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-hangman')
  const c = child.self
  c.selectOwnerComponent = () => shell.self
  const buttons = name => child.find(q => q.at.bindtap === name)
  const count = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').length
  return { env, kit, shell, child, c, count, buttons }
}

test('逐字猜词键盘只抬尚未缩窗的高度，收起、切后台与卸载解除定位', () => {
  for (const inline of [false, true]) {
    const { env, shell, child, c, buttons } = open({ inline })
    const [input] = child.find(q => q.tag === 'input')
    assert.equal(input.at['adjust-position'], false)
    assert.ok(input.at.placeholder)
    assert.equal(buttons('onSubmit').length, 1)
    c.onFocus({ detail: { height: 300 } })
    assert.equal(c.data.lift, 300)
    env.size.h -= 120
    child.page('resize')
    assert.equal(c.data.lift, 180)
    assert.equal(buttons('onSubmit')[0].at.style, 'bottom:188px')
    c.onKeys({ detail: { height: 120 } })
    assert.equal(c.data.lift, 0)
    assert.equal(c.data.keys, true)
    c.onKeys({ detail: { height: 0 } })
    assert.equal(buttons('onSubmit')[0].at.style, '')
    c.onBlur()
    c.onFocus({ detail: { height: 280 } })
    assert.equal(c.data.lift, 160)
    child.page('hide')
    c.onKeys({ detail: { height: 300 } })
    assert.equal(c.data.keys, false)
    shell.destroy()
    c.onKeys({ detail: { height: 300 } })
    assert.ok(!child.late)
  }
})

test('逐字猜词键盘确认防连点，同版不误判，错时只显示一次反馈，清空可马上重填', async () => {
  for (const dice of [false, true]) {
    const { env, kit, shell, child, c, buttons, count } = open({ dice, reduced: dice })
    const stage = c.selectComponent('#cy-play-stage')
    shell.self._pkStage = stage
    const type = () => c.onInput({ detail: { value: String(0) } })
    c.onSubmit()
    type()
    assert.equal(count(), 0)
    child.tap(buttons('onSubmit')[0])
    c.onSubmit()
    assert.equal(count(), 1)
    const slots = [{ ...kit.slots[0], kind: 'FILLED', ch: c.data.typedText }]
    shell.props({ kit: { ...kit, slots } })
    assert.equal(c.data.submitting, true)
    const miss = { ...kit, slots, version: 2, wrongFeedback: String(1) }
    shell.props({ kit: miss })
    await env.clock.wait(35)
    assert.equal(c.data.errSeq, 1)
    assert.equal(c.data.missPulse, !dice)
    assert.equal(c.data.shake, 0)
    assert.ok(c.selectComponent('#missPet'))
    assert.equal(stage.data.flash, false)
    assert.equal(child.find(q => q.tag === 'cy-gk-mark').length, 0)
    assert.ok(child.text().includes(miss.wrongFeedback))
    assert.equal(buttons('onHint').length, 1)
    child.tap(buttons('onClearAll')[0])
    assert.equal(c.data.typedText, '')
    assert.equal(c.data.groups[0].cells[0].ch, '')
    assert.equal(c.data.canSubmit, false)
    type()
    c.onSubmit()
    shell.props({ kit: { ...miss, version: 3, solved: true } })
    await env.clock.wait(30)
    assert.equal(count(), 2)
    assert.equal(c.data.errSeq, 1)
    assert.ok(!c.data.errOn)
    shell.destroy()
  }
})

test('逐字猜词键盘请求失败不判错，内嵌沿用角落宠物，颂歌仍走旧输入', async () => {
  const { env, shell, kit, child, c, count } = open({ inline: true, dice: true })
  const moves = []
  const pet = { tucked: () => false, act: name => moves.push(name) }
  shell.self.selectOwnerComponent = () => ({ data: {}, _diceStage: { selectComponent: () => pet } })
  c.onInput({ detail: { value: String(0) } })
  c.onSubmit()
  shell.props({ kit: { ...kit, failureSeq: 1 } })
  assert.equal(c.data.errSeq, 0)
  assert.equal(c.data.canSubmit, true)
  c.onSubmit()
  shell.props({ kit: { ...kit, version: 2 } })
  await env.clock.wait(20)
  assert.equal(c.data.submitting, true)
  assert.equal(c.data.errSeq, 0)
  shell.props({ kit: { ...kit, version: 3, slots: [{ ...kit.slots[0], kind: 'FILLED', ch: c.data.typedText }] } })
  await env.clock.wait(20)
  assert.equal(count(), 2)
  assert.deepEqual(moves, ['sad'])
  assert.equal(child.find(q => q.tag === 'run-pet').length, 0)
  shell.destroy()
  const old = open({ carol: true })
  assert.equal(old.child.find(q => q.tag === 'input')[0].at['adjust-position'], true)
  old.shell.destroy()
})
