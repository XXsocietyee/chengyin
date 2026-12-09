'use strict'
// r7c 站点卡:官方主题 fixture 每站带上服务端会给的 previewKit,到站开玩法不再是空壳;对错与反馈不进客户端
const test = require('node:test')
const assert = require('node:assert/strict')
const { convert } = require('../../scripts/_shot_parity.js')

test('官方主题 fixture:问答站 / 拍照站都有 previewKit,选项不带对错和反馈', () => {
  const nodes = convert('迟到情书').nodes
  assert.equal(nodes[0].previewKit.type, 'qa')
  assert.equal(nodes[0].previewKit.options.length, 4)
  assert.equal(nodes[2].previewKit.type, 'photocheck')
  assert.equal(nodes[0].previewReadyForBase, false)
  const raw = JSON.stringify(nodes.map((n) => n.previewKit))
  assert.doesNotMatch(raw, /"correct"|答对了/, '答案只在服务端判')
})
