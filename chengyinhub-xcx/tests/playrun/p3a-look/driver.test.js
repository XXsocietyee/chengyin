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

test('P3a 五次超时只拍答错一刻，沿用 Java 回执的选项和版本', () => {
  const { missed, wrongRound } = require('./replay')
  const list = []
  for (const look of ['paper', 'stardust']) for (const w of [366, 320, 430]) {
    for (const kind of missed(look, w)) {
      const { kit, miss, wrong } = wrongRound(kind)
      assert.equal(miss.sessionId, kit.sessionId)
      assert.equal(miss.version, kit.version + 1)
      assert.equal(miss.passed, false)
      if (kind === 'image') assert.equal(kit.options[wrong.index].id, miss.lastOptionId)
      list.push([look, w, kind])
    }
  }
  assert.deepEqual(list, [
    ['paper', 366, 'image'], ['paper', 366, 'sorting'], ['paper', 320, 'image'],
    ['stardust', 366, 'match'], ['stardust', 430, 'image']
  ])
})
