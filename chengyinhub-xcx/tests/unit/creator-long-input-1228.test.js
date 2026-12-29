'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const story = require('../../pages/publish/utils/publish/pro-editor-story')

test('正文分段按实际字符位置回填光标和标记，连续两次在表情前断开', () => {
  const parts = ['甲'.repeat(4999), '🌱' + '乙'.repeat(4997), '🌱尾']
  const text = parts.join('')
  const plan = story.paragraphParts(text, text.length)
  assert.deepEqual(plan.parts.map(p => p.length), [4999, 4999, 3])
  assert.equal(plan.parts.join(''), text)
  assert.deepEqual(plan.starts, [0, 4999, 9998])
  assert.deepEqual([plan.focusPart, plan.focusCursor], [2, 3])
  const mid = story.paragraphParts(text, 5001)
  assert.deepEqual([mid.focusPart, mid.focusCursor], [1, 2])
})
