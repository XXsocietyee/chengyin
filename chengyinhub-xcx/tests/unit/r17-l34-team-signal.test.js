'use strict'
/* r17 L34 队友互动 + 本队短句:纯函数、组件行为(真实方法 + 假网络)、服务端路径与 Skyline 契约。 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const REPO = path.resolve(ROOT, '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const { signalView, signalBodyHeight, requestId } = require('../../pages/playkit/utils/team-signal.js')

const state = (over) => Object.assign({ available: true, ended: false, mySlot: 1, muteRevision: 0, mutedSlots: [], remaining: 48,
  peers: [{ slot: 2, name: '乙' }, { slot: 3, name: '丙' }], phrases: [{ id: 'need-hint', text: '这一步我需要一点提示。' }], signals: [] }, over)

test('不在队伍 / 没有队友不画;每个按钮都写明发给谁', () => {
  assert.equal(signalView(null).show, false)
  assert.equal(signalView({ available: false }).show, false)
  assert.equal(signalView(state({ peers: [] })).show, false)
  assert.deepEqual(signalView(state(), 3).acts.map((a) => a.label), ['向丙求助', '请丙提示', '告诉丙准备好了', '送丙感谢星'])
  assert.equal(signalView(state(), 9).slot, 2, '选中的人退队后落到第一位')
})

test('局结束后只剩感谢星,没有短句', () => {
  const v = signalView(state({ ended: true, phrases: [] }), 2)
  assert.deepEqual(v.acts.map((a) => a.kind), ['thanks'])
  assert.equal(v.phrases.length, 0)
})

test('记录最新在上;只有收到的能举报;看过的不再提示', () => {
  const s = state({ signals: [
    { id: '11', fromSlot: 2, toSlot: 1, kind: 'help', reported: true },
    { id: '12', fromSlot: 1, toSlot: 3, kind: 'thanks' },
    { id: '13', fromSlot: 3, toSlot: 1, kind: 'ready' },
    { id: '14', fromSlot: 3, toSlot: 1, kind: 'unknown' }] })
  const v = signalView(s, 2, '11', '13')
  assert.deepEqual(v.log.map((l) => l.line), ['丙 准备好了', '你送 丙 感谢星', '乙 向你求助'])
  assert.deepEqual(v.log.map((l) => l.canReport), [true, false, false])
  assert.deepEqual(v.log[0].reasons.map((r) => r.code), ['HARASSMENT', 'SPAM', 'INAPPROPRIATE'])
  assert.equal(v.fresh, '丙 准备好了')
  assert.equal(signalView(s, 2, '13').fresh, '')
})

test('免打扰按选中的人;面板高度小屏封顶可滚', () => {
  assert.equal(signalView(state({ mutedSlots: [3] }), 3).muteText, '恢复接收丙的互动')
  assert.equal(signalView(state({ mutedSlots: [3] }), 2).muteText, '不再接收乙的互动')
  const long = signalView(state({ signals: Array.from({ length: 24 }, (_, i) => ({ id: String(i + 1), fromSlot: 2, toSlot: 1, kind: 'help' })) }))
  assert.equal(signalBodyHeight(long, true, { windowWidth: 375, windowHeight: 667 }), Math.floor(667 * 0.58))
  assert.match(requestId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/)
})

function mount(reply) {
  const file = path.join(ROOT, 'pages/playkit/components/team-social/index.js')
  const sent = [], layers = []
  const saved = { Component: global.Component, getApp: global.getApp, wx: global.wx, getCurrentPages: global.getCurrentPages }
  let def
  global.Component = (d) => { def = d }
  global.getApp = () => ({ sendRequest: (o) => { sent.push(o); reply(o) } })
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 667 }), showToast() {} }
  global.getCurrentPages = () => []
  delete require.cache[file]
  require(file)
  const c = Object.assign(Object.create(def.methods), { data: Object.assign({}, def.data, { activityId: 11, nodeId: 0 }) })
  c.setData = (d) => Object.assign(c.data, d)
  c.triggerEvent = (n, d) => { if (n === 'layer') layers.push(d.layer) }
  return { c, sent, layers, done: () => { Object.assign(global, saved) } }
}
const tap = (dataset) => ({ currentTarget: { dataset } })

test('组件:L15 状态不可用(局已结束)时互动入口仍在;打开铺满、收起回按钮条', () => {
  const m = mount((o) => o.success(o.url.startsWith('/api/team/signal') ? { code: 200, data: state({ ended: true }) } : { code: 200, data: { available: false } }))
  try {
    m.c._read()
    assert.equal(m.c.data.v.show, false)
    assert.equal(m.c.data.sg.show, true)
    m.c.onMate()
    m.c.onMate()
    assert.deepEqual(m.layers.slice(-3), ['bar', 'full', 'bar'])
  } finally { m.done() }
})

test('组件:没收到答复再点用同一个请求号,服务端答复后换新号;只传席位和编号,不传文字', () => {
  let mode = 'fail'
  const m = mount((o) => (mode === 'fail' && o.method === 'POST' ? o.fail() : o.success({ code: 200, data: o.url.includes('/signal/') ? state() : { available: true } })))
  try {
    m.c._read()
    const posts = () => m.sent.filter((o) => o.method === 'POST')
    m.c.onSignal(tap({ kind: 'help' }))
    mode = 'ok'
    m.c.onSignal(tap({ kind: 'help' }))
    m.c.onSignal(tap({ kind: 'help' }))
    const [a, b, c] = posts()
    assert.equal(a.url, '/api/team/signal/send')
    assert.equal(a.data.requestId, b.data.requestId)
    assert.notEqual(b.data.requestId, c.data.requestId)
    assert.deepEqual(Object.keys(a.data).sort(), ['activityId', 'kind', 'requestId', 'toSlot'])
    m.c.onSay(tap({ id: 'need-hint' }))
    assert.deepEqual(Object.keys(posts()[3].data).sort(), ['activityId', 'phraseId', 'requestId'])
    assert.equal(m.c.data.sg.show, true, '短句回包不覆盖互动状态')
    assert.equal(m.c.data.said, 'need-hint', '发出的那句就地标「已发」')
    m.c.onMute()
    assert.deepEqual([posts()[4].url, posts()[4].data.muted, posts()[4].data.expectedRevision], ['/api/team/signal/mute', true, 0])
    m.c.onReason(tap({ id: '13', code: 'SPAM' }))
    assert.deepEqual([posts()[5].data.signalId, posts()[5].data.reason], ['13', 'SPAM'])
  } finally { m.done() }
})

test('组件:轮询失败保留上一次状态,进页时的旧互动不弹提示,新来的才提示', () => {
  let data = state({ signals: [{ id: '5', fromSlot: 2, toSlot: 1, kind: 'help' }] }), ok = true
  const m = mount((o) => (ok ? o.success({ code: 200, data: o.url.includes('/signal/') ? data : { available: true } }) : o.fail()))
  try {
    m.c._read()
    assert.equal(m.c.data.sg.fresh, '')
    data = state({ signals: [{ id: '5', fromSlot: 2, toSlot: 1, kind: 'help' }, { id: '6', fromSlot: 3, toSlot: 1, kind: 'hint' }] })
    m.c._read()
    assert.equal(m.c.data.sg.fresh, '丙 请你提示')
    ok = false
    m.c._read()
    assert.equal(m.c.data.sg.fresh, '丙 请你提示')
    m.c.onMate()
    assert.equal(m.c.data.sg.fresh, '')
  } finally { m.done() }
})

test('契约:服务端路径 / 短句逐字对齐;不加页面;Skyline 规则', () => {
  const ctl = fs.readFileSync(path.join(REPO, 'chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiTeamSignalController.java'), 'utf8')
  assert.match(ctl, /@RequestMapping\("\/api\/team\/signal"\)/)
  const js = read('pages/playkit/components/team-social/index.js')
  for (const p of ['/send', '/mute', '/report', '/phrase']) { assert.ok(ctl.includes('Mapping("' + p + '")'), p); assert.ok(js.includes("_act('/api/team/signal" + p + "'"), p) }
  assert.ok(!js.includes('我们先对照两条线索'), '短句正文只从服务端来')
  const phrases = fs.readFileSync(path.join(REPO, 'chengyinhub-system/src/main/java/com/chengyinhub/business/service/support/TeamPhrases.java'), 'utf8')
  assert.equal((phrases.match(/all\.put\(/g) || []).length, 6)
  const wxml = read('pages/playkit/components/team-social/index.wxml')
  assert.ok(!/root-portal|<textarea|<input/.test(wxml))
  for (const m of wxml.matchAll(/wx:for="[^"]*"([^>]*)/g)) assert.match(m[1], /wx:key="\w+"/)
})
