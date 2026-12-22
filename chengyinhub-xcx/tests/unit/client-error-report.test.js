'use strict'
// B1:onError / onUnhandledRejection 脱敏、去重、限量写入实时日志。
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const ce = require('../../utils/client-error.js')
let logs, filters
const wxApi = { getRealtimeLogManager: () => ({ error: (...args) => logs.push(args), addFilterMsg: (m) => filters.push(m) }) }
beforeEach(() => { logs = []; filters = []; ce.resetClientErrorReports() })

test('手机号、长数字与令牌被打码,消息截断', () => {
  assert.equal(ce.reportClientError('error', 'fail 13800138000 token eyJhbGciOiJIUzI1NiJ9.abcdefghijklmnop Bearer abc', { wx: wxApi }), true)
  const text = logs[0][2]
  assert.doesNotMatch(text, /13800138000/)
  assert.doesNotMatch(text, /eyJhbGciOiJIUzI1NiJ9/)
  assert.match(text, /Bearer \*\*\*/)
  assert.ok(ce.sanitize('x'.repeat(2000)).length <= 400)
  assert.deepEqual(filters, ['client_error'])
})

test('同一消息只报一次,单次启动最多 MAX_REPORTS 条', () => {
  ce.reportClientError('error', 'same', { wx: wxApi })
  ce.reportClientError('error', 'same', { wx: wxApi })
  assert.equal(logs.length, 1)
  for (let i = 0; i < 30; i++) ce.reportClientError('rejection', new Error('e' + i), { wx: wxApi })
  assert.equal(logs.length, ce.MAX_REPORTS)
})

test('没有实时日志能力时静默返回', () => {
  assert.equal(ce.reportClientError('error', 'x', { wx: {} }), false)
})

test('r17-L22:带路线/站上下文时加路线过滤词、报业务监控、记只带码的 client_error 埋点', () => {
  const monitors = []
  const tracked = []
  const api = Object.assign({}, wxApi, { reportMonitor: (id, v) => monitors.push([id, v]) })
  const analytics = { track: (name, payload) => tracked.push([name, payload]) }
  assert.equal(ce.reportClientError('net_fail', 'timeout /api/play/answer', { wx: api, analytics }, { topicId: 42, chapterId: '3', nodeId: '7', note: 'x' }), true)
  assert.deepEqual(filters, ['client_error', 't42'])
  assert.deepEqual(logs[0].slice(0, 2), ['client_error', 'net_fail'])
  assert.deepEqual(logs[0][3], { topicId: '42', chapterId: '3', nodeId: '7' })
  assert.deepEqual(monitors, [[ce.MONITOR.net_fail, 1]])
  assert.equal(tracked[0][0], 'client_error')
  assert.deepEqual(tracked[0][1], { bizType: 'topic_node', bizId: '7', properties: { kind: 'net_fail', topicId: '42', chapterId: '3', nodeId: '7' } })
  assert.doesNotMatch(JSON.stringify(tracked), /timeout|api\/play/)
})

test('r17-L22:上下文里的非 id 值被丢弃,没有监控能力也照常写实时日志', () => {
  const tracked = []
  ce.reportClientError('error', 'boom', { wx: wxApi, analytics: { track: (n, p) => tracked.push(p) } }, { topicId: '13800138000abc', nodeId: -1 })
  assert.deepEqual(filters, ['client_error'])
  assert.deepEqual(tracked[0].properties, { kind: 'error' })
  assert.equal(logs.length, 1)
})
