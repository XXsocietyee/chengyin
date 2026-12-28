'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')
const { text } = require('../playrun/pet/lib/wxml')

function open(type, props = {}, extra = {}) {
  const env = createEnv({ root: require('node:path').resolve(__dirname, '../..') })
  const title = type.repeat(24)
  const kit = { type, title, ...(type === 'qa' ? {
    mode: 'pick', multi: true, lead: title,
    options: Array.from({ length: 2 }, (_, i) => ({ id: String(i), t: String(i) })),
  } : { slots: [{ i: 0, kind: 'BLANK' }] }), ...extra }
  const host = env.make('pages/playkit/components/playkit/index', {
    show: false, modern: true, hintOn: true, kit, shellHead: { station: title, lead: title }, ...props,
  })
  const child = [...host.kids.values()].find(k => k.tag === 'cy-playkit-' + type)
  const stage = [...child.kids.values()].find(k => k.tag === 'cy-play-stage')
  child.self.selectOwnerComponent = () => host.self
  stage.self.selectOwnerComponent = () => child.self
  host.props({ show: true })
  assert.ok(!child.self.data.art)
  const buttons = name => child.find(n => n.at.bindtap === name)
  function check(label) {
    const controls = buttons(type === 'qa' ? 'onCta' : 'onSubmit')
    assert.equal(controls.length, 1)
    assert.equal(text(controls[0]), label)
    assert.equal(controls[0].at['aria-label'], label)
    return controls[0]
  }
  const count = str => (child.text() + stage.text()).split(str).length - 1
  const sends = () => host.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  return { host, kit, child, stage, buttons, check, count, sends }
}

for (const type of ['qa', 'hangman']) {
  test(type + ' 新版普通与掷骰保留完整题面，确认只提交一次', () => {
    for (const dice of [false, true]) {
      const { host, kit, child, stage, buttons, check, count, sends } = open(type, { dice })
      assert.equal(stage.self.data.head, null)
      assert.equal(count(kit.title), 1)
      assert.equal(check('确认').at['aria-disabled'], true)
      if (type === 'qa') {
        assert.equal(buttons('onPick').length, kit.options.length)
        for (const [i] of kit.options.entries()) child.tap(buttons('onPick')[i])
      } else {
        child.tap(buttons('onToggleHowto')[0])
        assert.ok(child.text().includes(child.self.data.DEFAULT_HOWTO))
        child.tap(buttons('onPickCell')[0])
        child.self.onInput({ detail: { value: String(kit.slots.length) } })
      }
      assert.equal(sends().length, 0)
      const confirm = check('确认')
      assert.equal(confirm.at['aria-disabled'], false)
      child.tap(confirm)
      child.tap(confirm)
      assert.equal(sends().length, 1)
      assert.equal(count(kit.title), 1)
      host.destroy()
    }
  })

  test(type + ' 内嵌只合并相同的卡名，换题和没有标题时保留不同的题干', () => {
    const { host, kit, stage, check, count } = open(type, { inline: true, shellHead: null })
    const label = stage.self.data.cardLabel
    assert.ok(label)
    check('确认')
    assert.equal(count(kit.title), 1)
    host.props({ kit: { ...kit, title: label, lead: label, prompt: label } })
    assert.equal(count(label), 1)
    const prompt = type.toUpperCase().repeat(3)
    host.props({ kit: { ...kit, title: '', lead: prompt, prompt } })
    assert.equal(count(prompt), 1)
    assert.equal(count(kit.title), 0)
    host.destroy()
  })

  test(type + ' 旧版和颂歌保留提交', () => {
    for (const props of [{ modern: false }, { carol: true, dice: true }]) {
      const { host, check } = open(type, props)
      check('提交')
      host.destroy()
    }
  })
}

test('选项题保留独立引子和单选，回看时不把继续改成确认', () => {
  const { host, child, kit, count, check } = open('qa', {}, { multi: false })
  const lead = kit.title.toUpperCase()
  host.props({ kit: { ...kit, lead } })
  assert.equal(count(lead), 1)
  assert.equal(count(kit.title), 1)
  check('确认')
  host.props({ kit: { ...kit, lead: ' ' + kit.title + '\n', passed: true, finished: true } })
  assert.equal(count(kit.title), 1)
  assert.ok(!child.text().includes('提交'))
  check('继续')
  host.destroy()
})
