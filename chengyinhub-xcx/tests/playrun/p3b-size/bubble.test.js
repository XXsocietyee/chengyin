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
