'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createPet } = require('../../../pages/playrun/components/run-pet/core')
const { frame, buddy } = require('../../../pages/playrun/components/q-shell/layout')
const { good } = require('../../../pages/playrun/components/q-shell/cue')
const spell = require('../../../pages/playrun/components/q-spell/pet')

for (const [W, H] of [[320, 568], [366, 814], [430, 932]]) {
  test(W + ' 拼字答对时五只宠物的气泡位于安全区和继续按钮之间', async () => {
    const f = frame({ w: W, h: H, safe: 34 }, { contentTop: 94, actionTop: 51, mid: 67 })
    for (const pet of ['peng', 'mian', 'douya', 'gudu', 'mashu']) {
      let t = 0
      const v = {}
      const p = createPet({ base: () => t, W, H, safe: 34, pet, mode: 'quiz', reduced: true,
        onView: patch => Object.assign(v, patch), emit() {} })
      try {
        p.good({ ...good(spell, { pet, first: true, stand: buddy(f, true) }), at: 0 })
        for (; t < 2500 && !v.line; t += 16) { p.step(); await null }
        assert.ok(v.line, pet)
        const px = key => Number(new RegExp('(?:^|;)' + key + ':([0-9.]+)px').exec(v.say)?.[1])
        const bottom = H - px('bottom')
        assert.ok(bottom <= f.goTop && bottom - px('min-height') >= 47, pet + ' ' + v.say)
        assert.ok(px('right') + px('min-width') <= W, v.say)
      } finally { p.stop() }
    }
  })
}

const { under, area } = require('../../../pages/playrun/components/q-shell/layout')
const { stemMax } = require('../../../pages/playrun/components/q-spell/model')
const { web } = require('../../../pages/playrun/components/run-pet/bubble')
const frameAt = (w, h) => frame({ w, h, safe: 34 }, { contentTop: 103, actionTop: 51, mid: 67 })
test('320 拼字八字盘的两行题干完整可见', () => {
  assert.ok(stemMax(frameAt(320, 568), 8) >= 65)
})
for (const [W,H] of [[320,568], [366,814], [430,932], [440,956]]) {
  test(W + ' 答错气泡即使翻页也在选项和确认键之间', () => {
    const f = frameAt(W,H)
    for (const kind of ['choice', 'choice-dot', 'image', 'order', 'match', 'sorting']) {
      const a = under(area(f, 65, kind), f, { kind, modern: true })
      const { by: s, bottom, bub } = buddy(f)
      for (const act of [true, false]) {
        let text = '有谁站错队了。'.repeat(6)
        while (text) {
          const b = web(text, bub, { x: W - 85, y: H - bottom - 38 * 159 / 508 * s, W, H, s, act, safe: 34 })
          assert.ok(H - b.bottom - b.h >= a.bottom && H - b.bottom <= f.goTop, kind)
          assert.ok(b.rest.length < text.length)
          text = b.rest
        }
      }
    }
  })
}

test('整题配对错后，右侧三条仍可读', () => {
  const { createModel } = require('../../../pages/playrun/components/q-match/engine/model')
  for (const mat of ['survival', 'cyber']) {
    const noop = () => {}
    const m = createModel({ mat, N: 3, SN: 3, H: 76, xs: 160, sw: 300, y: 148, step: 'draft', dice: true, reduced: true,
      rand: () => .5, kick: noop, moved: noop, all: noop, settle: noop, feel: noop, busy: noop, count: noop })
    let time = 5
    const run = n => { for (let i = 0; i < n; i++) m.step(1/60, time += 1/60) }
    run(90)
    for (let i = 0; i < 3; i++) { m.tap(i); m.tapLeft(2-i); run(30) }
    m.submit(false)
    assert.equal(m.receive({ ok: false, rows: null }), 3)
    run(51)
    for (const s of m.g.S) assert.ok(s.al >= .8, mat + ' ' + s.al)
  }
})
