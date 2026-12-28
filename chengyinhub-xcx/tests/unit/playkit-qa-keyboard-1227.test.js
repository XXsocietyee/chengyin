'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')
const { walk } = require('../playrun/pet/lib/wxml')

function open(props = {}) {
  const env = createEnv({ root: require('node:path').resolve(__dirname, '../..') })
  const kit = { type: 'qa', mode: 'type', attempts: 0 }
  const host = env.make('pages/playkit/components/playkit/index', { kit, modern: true, show: false, ...props })
  const qa = [...host.kids.values()].find(k => k.tag === 'cy-playkit-qa')
  const c = qa.self
  c.selectOwnerComponent = () => host.self
  host.props({ show: true })
  const input = () => qa.find(n => n.tag === 'input')
  const buttons = () => qa.find(n => n.at.bindtap === 'onCta')
  const bar = () => qa.find(n => n.at.class?.split(' ').includes('qa__entry'))[0]
  const send = (event, detail = {}) => c[input()[0].at['bind' + event]]({ detail })
  const sent = () => host.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  return { env, kit, host, qa, c, input, buttons, bar, send, sent }
}

test('C01 整屏只有一组输入和确认，独立于台面滚动与变换，缩窗只补差值', () => {
  for (const dice of [false, true]) {
    const { env, host, qa, input, buttons, bar, send, sent } = open({ dice, reduced: dice })
    assert.equal(input().length, 1)
    assert.equal(buttons().length, 1)
    const field = input()[0], button = buttons()[0], entry = bar()
    assert.equal(field.at['adjust-position'], false)
    assert.equal(field.at['hold-keyboard'], true)
    assert.equal(field.at.focus, undefined)
    walk(qa.tree, (node, parents) => {
      if (node === field || node === button) {
        assert.ok(parents.includes(entry))
        assert.ok(!parents.some(p => p.tag === 'cy-play-stage'))
      }
    })
    send('touchstart')
    send('keyboardheightchange', { height: 320 })
    send('focus', { height: 0 })
    assert.equal(bar().at.style, 'bottom:320px')
    for (const shrink of [120, 320, 0]) {
      env.size.h = 844 - shrink
      qa.page('resize')
      assert.equal(bar().at.style, 'bottom:' + (320 - shrink) + 'px')
    }
    send('keyboardheightchange', { height: 0 })
    assert.equal(bar().at.style, '')
    send('focus', { height: 280 })
    assert.equal(bar().at.style, 'bottom:280px')
    send('blur')
    send('keyboardheightchange', { height: 280 })
    assert.equal(bar().at.style, '')
    send('focus', { height: 300 })
    qa.page('hide')
    assert.equal(bar().at.style, '')
    assert.equal(sent().length, 0)
    host.destroy()
  }
})

test('C01 输入不判，按钮与键盘确认只交一次，错后保留再改，过关收起', () => {
  for (const dice of [false, true]) {
    const { env, kit, host, qa, c, input, buttons, bar, send, sent } = open({ dice })
    const draft = String(env.size.w), final = String(env.size.h)
    send('focus', { height: 300 })
    send('input', { value: draft })
    assert.equal(c.data.typed, '')
    assert.equal(bar().at.style, 'bottom:300px')
    assert.equal(sent().length, 0)
    qa.tap(buttons()[0])
    send('confirm', { value: draft })
    assert.equal(sent().length, 1)
    assert.equal(sent()[0].d.detail.input, draft)
    assert.equal(bar().at.style, '')
    host.props({ kit: { ...kit, attempts: 1 } })
    assert.equal(input()[0].at.value, draft)
    assert.equal(c.data.typeWrong, true)
    send('focus', { height: 310 })
    send('input', { value: '' })
    qa.tap(buttons()[0])
    assert.equal(sent().length, 1)
    send('input', { value: draft })
    send('blur')
    send('confirm', { value: final })
    qa.tap(buttons()[0])
    assert.equal(sent().length, 2)
    assert.equal(sent()[1].d.detail.input, final)
    host.props({ kit: { ...kit, attempts: 2, passed: true, finished: true } })
    assert.equal(c.data.typed, final)
    assert.equal(input().length + buttons().length, 0)
    assert.equal(sent().length, 2)
    host.destroy()
  }
})

test('C01 失败回执可重试，离场和换题不残留键盘位置', () => {
  const { env, host, kit, c, qa, buttons, bar, send, sent } = open()
  send('input', { value: String(env.size.w) })
  qa.tap(buttons()[0])
  host.props({ kit: { ...kit, failureSeq: 1 } })
  assert.equal(buttons()[0].at['aria-disabled'], false)
  send('focus', { height: 300 })
  host.props({ show: false })
  assert.equal(bar(), undefined)
  host.props({ show: true, kit: { ...kit, nodeId: String(env.size.h) } })
  assert.equal(bar().at.style, '')
  assert.equal(buttons()[0].at['aria-disabled'], true)
  assert.equal(sent().length, 1)
  host.destroy()
  c.onKeys({ detail: { height: 300 } })
  assert.ok(!qa.late)
})

test('C01 内嵌、旧版和颂歌保持原输入方式', () => {
  for (const props of [{ inline: true }, { modern: false }, { carol: true }]) {
    const { host, bar, input, buttons } = open(props)
    assert.equal(bar(), undefined)
    assert.equal(input()[0].at['adjust-position'], true)
    assert.equal(buttons().length, 1)
    host.destroy()
  }
})
