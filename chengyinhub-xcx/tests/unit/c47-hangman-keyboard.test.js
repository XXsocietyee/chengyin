'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view')

const root = path.resolve(__dirname, '../..')
function project(version, draft = '', solved = false) {
  const slots = Array.from({ length: 2 }, (_, i) => draft[i]
    ? { i, kind: 'FILLED', ch: draft[i] } : { i, kind: 'BLANK' })
  return pickPlayKit({ sessionId: 1, version, playKit: { hangman: { slots, solved } } })
}

test('C02 整屏只有题面可滚动，输入和确认留在同一列', () => {
  const css = require('node:fs').readFileSync(path.join(root, 'pages/playkit/components/playkit-hangman/index.wxss'), 'utf8')
  assert.doesNotMatch(css, /position:\s*fixed/)
  assert.match(css, /\.hm--screen \.hm__scroll\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;/)
  assert.match(css, /\.hm__dock\s*\{[^}]*flex:\s*none;/)
})

for (const dice of [false, true]) test('C02 按格填字、收键盘、确认、错答重填、成功只交一次 ' + (dice ? '掷骰' : '普通'), async () => {
  const env = createEnv({ root })
  const shell = env.make('pages/playkit/components/playkit/index', {
    kit: project(1), modern: true, show: true, hintOn: true, dice, reduced: dice,
  })
  const child = [...shell.kids.values()].find(k => k.tag === 'cy-playkit-hangman')
  const c = child.self
  const stage = c.selectComponent('#cy-play-stage')
  c.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => c
  shell.self._pkStage = stage
  stage._pkHost = shell.self
  stage.setData({ reducedMotion: true })
  const top = () => [stage.data.backMid, stage.data.contentTop, stage.data.topPad]
  const initial = top()
  const buttons = name => child.find(q => q.at.bindtap === name)
  const submit = () => buttons('onSubmit')[0]
  const input = () => child.find(q => q.tag === 'input')[0]
  const emit = (name, detail = {}) => c[input().at['bind' + name]]({ type: name, detail })
  const sends = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  const full = env.size.h
  const height = Math.round(full * .41)
  const original = [input().src, submit().src]
  function check(lift, enabled) {
    const [body] = child.find(q => q.at.class?.includes('hm--screen'))
    const [scroll, dock] = body.kids
    assert.equal(scroll.at['scroll-y'], true)
    assert.equal(dock.at.class, 'hm__dock')
    assert.equal(dock.kids[0].src, original[0])
    assert.equal(dock.kids[1].kids[0].src, original[1])
    assert.equal(input().at['adjust-position'], false)
    assert.equal(input().at['hold-keyboard'], true)
    assert.equal(buttons('onSubmit').length, 1)
    assert.equal(submit().at['aria-disabled'], !enabled)
    assert.equal(submit().at.style, lift == null ? '' : 'bottom:' + (lift + 8) + 'px')
    assert.equal(input().at.style, undefined)
    assert.equal(dock.kids[1].at.style, lift == null ? '' : 'padding-top:' + (lift + 8) + 'px')
    assert.deepEqual(top(), initial)
  }
  function fill(offset) {
    let value = ''
    buttons('onPickCell').forEach((_, i) => {
      child.tap(buttons('onPickCell')[i])
      assert.equal(c.data.cursor, i)
      value += String(i + offset)
      emit('input', { value })
      assert.equal(c.data.groups[0].cells[i].ch, value[i])
    })
    assert.equal(value.length, 2)
    return value
  }

  check(null, false)
  child.tap(submit())
  child.tap(buttons('onPickCell')[0])
  if (dice) { env.size.h -= height; child.page('resize') }
  emit('focus', { height })
  check(dice ? 0 : height, false)
  const first = fill(0)
  env.size.h = full - Math.floor(height / 2)
  child.page('resize')
  const lift = height - (full - env.size.h)
  check(lift, true)
  assert.equal(c.data.viewport - lift, full - height)
  child.fire(submit(), 'touchstart')
  emit('keyboardheightchange', { height: 0 })
  env.size.h = full
  child.page('resize')
  child.fire(submit(), 'touchcancel')
  check(null, true)
  emit('blur')
  check(null, true)
  assert.equal(input().at.value, first)
  assert.equal(sends().length, 0)

  child.fire(input(), 'touchstart')
  if (dice) emit('focus')
  emit('keyboardheightchange', { height })
  if (!dice) emit('focus')
  check(height, true)
  child.fire(submit(), 'touchstart')
  emit('blur')
  emit('keyboardheightchange', { height: 0 })
  child.fire(submit(), 'touchend')
  await env.clock.wait(20)
  check(height, true)
  child.fire(submit(), 'tap')
  child.tap(submit())
  emit('confirm')
  assert.equal(sends().length, 1)
  assert.equal(Object.values(sends()[0].d.detail.slots).join(''), first)
  shell.props({ kit: project(1, first) })
  assert.equal(c.data.submitting, true)
  shell.props({ kit: project(2, first) })
  await env.clock.wait(35)
  assert.equal(c.data.errSeq, 1)
  assert.ok(c.selectComponent('#missPet'))
  assert.equal(buttons('onHint').length, 1)
  child.tap(buttons('onClearAll')[0])
  check(null, false)
  emit('focus', { height })
  const next = fill(1)
  emit('keyboardheightchange', { height: 0 })
  emit('blur')
  check(null, true)
  child.tap(submit())
  child.tap(submit())
  assert.equal(sends().length, 2)
  assert.equal(Object.values(sends()[1].d.detail.slots).join(''), next)
  shell.props({ kit: project(3, next, true) })
  await env.clock.wait(150)
  assert.equal(stage.data.resultAction, '继续')
  assert.equal(c.data.errSeq, 1)
  assert.equal(c.data.doneWord, next)
  assert.equal(buttons('onSubmit').length, 0)
  assert.equal(sends().length, 2)
  shell.destroy()
})
