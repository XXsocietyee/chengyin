'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, fetched } = require('./kit.js')
const { current } = require('../../../utils/pet-choice.js')

// 12-28 ④ 从故事页打开，不能直接挂旧玩法组件。没有提示也要保留做题伙伴。
for (const kind of ['order', 'match', 'sorting', 'spell', 'choice', 'image']) {
  test('普通故事无提示也用新题面、确认和宠物 · ' + kind, async t => {
    const before = fetched.length
    const w = await open({ dice: false, kinds: [kind] })
    t.after(() => w.close())
    await w.enter()
    await w.start(1)
    assert.equal(w.kit.quiz, 'on')
    assert.equal(w.shell, w.root)
    const d = w.shell.data
    assert.equal(d.kind, kind === 'choice' ? 'choice-dot' : kind)
    assert.equal(d.q.modern, true)
    assert.equal(d.data.hintLeft, false)
    assert.equal(d.pets, true)
    assert.equal(d.pet, current())
    w.shell.onReady({ detail: { on: true } })
    assert.equal(d.go, '确认')
    assert.equal(d.dice, false)
    assert.ok(!w.log.some(line => line.startsWith('POST /api/play/check/run/')))
    assert.ok(!fetched.slice(before).some(id => id.endsWith('/playrun/entry.js')))
  })
}

test('圣诞颂歌沿用原题面和宠物开关', async t => {
  const w = await open({ dice: false, kinds: ['order'], body(d) { d.carol = true } })
  t.after(() => w.close())
  await w.enter()
  await w.start(1)
  assert.equal(w.page.data.carol, true)
  assert.ok(!w.shell.data.q.modern)
  assert.equal(w.shell.data.data.petOff, true)
})
