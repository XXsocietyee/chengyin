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

// 52994836770 的五处 quiz.js:34，均为 3-wrong。
function missed(look, w) {
  return ({
    paper: { 366: ['image', 'sorting'], 320: ['image'] },
    stardust: { 366: ['match'], 430: ['image'] }
  })[look][w] || []
}

function wrongRound(kind) {
  const { rounds } = require('../p3b-size/questions')
  const { kit, wrong, miss } = rounds[kind === 'image' ? 'choice' : kind]
  // 录制的 PICK 是文字选项。只在显示层配仓库样图，保留选项 ID、次序和判题结果。
  const photos = Object.values(require('../m5-4/pics.json'))
  const show = k => kind !== 'image' ? k : {
    ...k, options: k.options.map((o, i) => ({ ...o, img: photos[i], alt: o.t }))
  }
  return { kit: show(kit), miss: show(miss), wrong, modern: active({ dice: { on: true }, carol: false }) }
}
module.exports = { replay, missed, wrongRound }
