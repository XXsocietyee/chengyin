'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { scenes } = require('../../../pages/playrun/components/run-ball/demo')
const { marks } = require('./quiz')
const { scenes: quiz } = require('./demo')

test('纸本复拍有独立的新版回执场景，旧样例仍在', () => {
  assert.equal(typeof quiz.choice.mount, 'function')
  assert.equal(typeof quiz['choice-result']?.mount, 'function')
})

test('按真实摇球时间线读拍照位置，不向组件提交 shot', () => {
  for (const [name, label] of [['体力归零', '开场'], ['摇着', '摇着']]) {
    const { steps } = scenes[name]
    assert.deepEqual(marks(steps), [{ index: steps.length - 1, label }])
  }
})
