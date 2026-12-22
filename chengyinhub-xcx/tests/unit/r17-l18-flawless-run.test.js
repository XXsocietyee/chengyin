// r17-L18(cloud-2 IMPROVE-6):结算总览「零提示 · 全站满分」—— 只读服务端战报,不发奖、不落库。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const { reportView } = require('../../subpackageJourney/utils/journey-view.js')

const node = (id, score, mode) => ({ nodeId: id, name: 'n' + id, scored: true, score, completionMode: mode || 'SOLVED' })
const base = (nodes, extra) => Object.assign({ runState: 'COMPLETED', completionKind: 'LEGITIMATE_COMPLETION', scopeKind: 'RUN', nodes }, extra)

test('正式通关、≥3 个计分站全 100、无辅助 → flawless', () => {
  assert.equal(reportView(base([node(1, 100), node(2, 100), node(3, 100), { nodeId: 4, scored: false }])).flawless, true)
})

test('有一站用过提示(<100)、跳过、看答案、站太少或没正式通关 → 不出', () => {
  assert.equal(reportView(base([node(1, 100), node(2, 70), node(3, 100)])).flawless, false)
  assert.equal(reportView(base([node(1, 100), node(2, 100), node(3, 0, 'SKIPPED')])).flawless, false)
  assert.equal(reportView(base([node(1, 100), node(2, 100), node(3, 0, 'REVEALED')])).flawless, false)
  assert.equal(reportView(base([node(1, 100), node(2, 100)])).flawless, false)
  assert.equal(reportView(base([node(1, 100), node(2, 100), node(3, 100)], { completionKind: 'ASSISTED_COMPLETION' })).flawless, false)
  assert.equal(reportView(base([node(1, 100), node(2, 100), node(3, 100)], { runState: 'ENDED' })).flawless, false)
})

test('结算页只在 flawless 时出这一格', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../subpackageJourney/pages/settle/index.wxml'), 'utf8')
  assert.match(wxml, /wx:if="\{\{report\.flawless\}\}"><text class="st-two__v">零提示<\/text>/)
})
