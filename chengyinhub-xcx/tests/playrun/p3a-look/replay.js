'use strict'
const assert = require('node:assert/strict')
const { active } = require('../../../pages/play/utils/dice-lead')
const { pickPlayKit } = require('../../../pages/play/utils/playkit-view')
const recorded = require('../../../../contract/dice-run/regress/golden/kits1.json')

// 只传入小程序实际取到的两份相邻题目回执。
function replay() {
  const read = step => {
    const { text } = recorded.find(r => r.step.endsWith(' qaPick ' + step))
    assert.match(text, /^200 /)
    return pickPlayKit(JSON.parse(text.slice(4)).data)
  }
  const kit = read('再答错'), pass = read('答对')
  assert.ok(!kit.passed && pass.passed && pass.version === kit.version + 1)
  return { kit, pass, modern: active({ dice: { on: true }, carol: false }) }
}
module.exports = { replay }
