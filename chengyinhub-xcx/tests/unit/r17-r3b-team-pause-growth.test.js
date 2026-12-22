'use strict'
// r17 R3B:队员暂停遮罩可自行继续 / 单人不轮询 / 送礼入口带 forGift / 省钱行要现金真能付。组件与页面方法都跑真源码,不抄一份。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const COMP = path.join(ROOT, 'pages/playkit/components/team-social/index.js')
const { socialView, layerOf } = require('../../pages/playkit/utils/team-social.js')
const lines = require('../../pages/topic/utils/growth-lines.js')

const state = (sync, over) => Object.assign({ available: true, isLeader: false, memberCount: 3, sync: Object.assign({ leaderName: '甲' }, sync), imposter: {} }, over)
const paused = (id, over) => state(Object.assign({ paused: true, pauseId: id, stationTimed: false }, over))

/** 真组件 + 假小程序环境:replies 按路径给回包,timers 数轮询。 */
function mount(replies, storage = {}) {
  const env = { def: null, sent: [], events: [], timers: new Map(), storage }
  let seq = 0
  const real = { Component: global.Component, wx: global.wx, getApp: global.getApp, setInterval: global.setInterval, clearInterval: global.clearInterval }
  global.Component = (d) => { env.def = d }
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 667 }), showToast() {},
    getStorageSync: (k) => (k in storage ? storage[k] : ''), setStorageSync: (k, v) => { storage[k] = v } }
  global.getApp = () => ({ sendRequest: (o) => { env.sent.push(o); const key = Object.keys(replies).find((k) => o.url.includes(k)); const r = key && replies[key]; if (r) o.success(r); else o.fail() } })
  global.setInterval = (fn) => { env.timers.set(++seq, fn); return seq }
  global.clearInterval = (id) => { env.timers.delete(id) }
  delete require.cache[COMP]
  require(COMP)
  const d = env.def
  const c = Object.assign({ data: Object.assign(JSON.parse(JSON.stringify(d.data)), { activityId: 9, nodeId: 0 }) }, d.methods)
  c.setData = (o) => Object.assign(c.data, o)
  c.triggerEvent = (name, detail) => env.events.push({ name, detail })
  env.c = c
  env.poll = () => [...env.timers.values()].forEach((fn) => fn())
  env.node = (id) => { c.data.nodeId = id; d.observers.nodeId.call(c, id) }
  env.last = (name) => env.events.filter((e) => e.name === name).pop()
  env.restore = () => Object.assign(global, real)
  d.lifetimes.attached.call(c)
  return env
}
const ok = (data) => ({ code: 200, data })
const NONE = ok({ available: false })

test('1 · 遮罩判定:被暂停才盖;本人限时站在走不盖;同一次暂停点过继续不再盖,新的暂停重新盖', () => {
  assert.equal(socialView(paused('p1'), 0).mask, true)
  assert.equal(socialView(paused('p1'), 0, 'p1').mask, false)
  assert.equal(socialView(paused('p2'), 0, 'p1').mask, true)
  assert.equal(socialView(paused('p1', { stationTimed: true }), 0).mask, false)
  assert.equal(socialView(state({ paused: false }), 0).mask, false)
  assert.equal(socialView(Object.assign(paused('p1'), { isLeader: true }), 0).mask, false)
  assert.equal(layerOf(socialView(paused('p1'), 0), false), 'full')
  assert.equal(layerOf(socialView(paused('p1'), 0, 'p1'), false), 'bar', '点过继续:宿主缩回按钮条,不挡输入')
  assert.equal(layerOf(socialView(paused('p1', { stationTimed: true }), 0), false), 'bar')
  assert.equal(socialView(state({ paused: true }), 0, socialView(state({ paused: true }), 0).pauseId).mask, false, '老后端没有编号时按钮也有效')
  assert.equal(socialView(paused('p1'), 0).pauseText, '领队 甲 暂停了')
})

test('1 · 点「继续」:只改自己这台手机,不发写请求;轮询回来 / 重新进页都不再盖;新的暂停再盖', () => {
  const replies = { '/social/state': ok(paused('p1')), '/signal/state': NONE }, storage = {}
  let e = mount(replies, storage)
  try {
    assert.equal(e.c.data.v.mask, true)
    assert.equal(e.last('layer').detail.layer, 'full')
    assert.equal(e.last('state').detail.paused, true)
    e.c.onPlayOn()
    assert.equal(e.c.data.v.mask, false)
    assert.equal(e.last('layer').detail.layer, 'bar')
    assert.equal(e.sent.filter((o) => o.method === 'POST').length, 0, '不替全队解除')
    e.poll()
    assert.equal(e.c.data.v.mask, false)
    assert.equal(e.last('state').detail.paused, false, '旁白不再被这次暂停按住')
    e.node(12)
    assert.equal(e.c.data.v.mask, false, '开站卡重算视图也不回来')
  } finally { e.restore() }
  e = mount(replies, storage)
  try {
    assert.equal(e.c.data.v.mask, false, '退出重进仍是同一次暂停')
    replies['/social/state'] = ok(state({ paused: false }))
    e.poll()
    replies['/social/state'] = ok(paused('p2'))
    e.poll()
    assert.equal(e.c.data.v.mask, true)
  } finally { e.restore() }
})

test('1 · 遮罩结构:一句话 + 一个「继续」按钮,没有别的字;不用 root-portal / fixed,宿主类不变', () => {
  const wxml = read('pages/playkit/components/team-social/index.wxml')
  const m = wxml.match(/<view wx:if="\{\{v\.mask\}\}" class="ts-mask"[\s\S]*?\n  <\/view>/)
  assert.ok(m, '遮罩按 v.mask 出')
  const words = m[0].replace(/<[^>]*>/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean)
  assert.deepEqual(words, ['{{v.pauseText}}', '继续'])
  assert.match(m[0], /catchtap="onPlayOn"[^>]*aria-role="button"/)
  assert.doesNotMatch(wxml, /root-portal/)
  assert.doesNotMatch(read('pages/playkit/components/team-social/index.wxss'), /position:\s*fixed|z-index/)
  assert.match(read('pages/play/index.wxml'), /class="ts-host ts-host--\{\{teamLayer \|\| 'none'\}\}"/)
})

test('2 · 单人 / 不在队伍:问过一次就停,不 6 秒一轮;打开一站再问一次,有队友了才恢复轮询', () => {
  const replies = { '/social/state': NONE, '/signal/state': NONE }
  const e = mount(replies)
  try {
    assert.equal(e.timers.size, 0)
    assert.equal(e.sent.length, 2)
    e.node(12)
    assert.equal(e.sent.length, 4)
    assert.equal(e.timers.size, 0)
    replies['/social/state'] = ok(state({}))
    e.node(13)
    assert.equal(e.timers.size, 1)
    e.node(14)
    assert.equal(e.sent.length, 6, '在轮询时开站不额外请求')
  } finally { e.restore() }
})

test('2 · 请求失败不当成单人:继续轮询;局结束只剩感谢星时也继续', () => {
  let e = mount({})
  try { assert.equal(e.timers.size, 1) } finally { e.restore() }
  e = mount({ '/social/state': NONE, '/signal/state': ok({ available: true, ended: true, mySlot: 1, peers: [{ slot: 2, name: '乙' }], signals: [], remaining: 1, mutedSlots: [] }) })
  try { assert.equal(e.timers.size, 1) } finally { e.restore() }
})

test('3 · 送礼入口带 forGift=1,通票行 / 结算层入口不带', () => {
  const src = read('pages/topic/index/index.js')
  const take = (name) => { const i = src.indexOf('  ' + name); assert.ok(i > 0, name); const one = src.slice(i, src.indexOf('\n', i)); return /\},$/.test(one) ? one : src.slice(i, src.indexOf('\n  },', i) + 5) }
  const urls = [], realWx = global.wx
  global.wx = { navigateTo: (o) => { urls.push(o.url); o.complete() } }
  try {
    const page = eval('({' + take('onBuyGift() {') + take('onPassAnchor() {') + take('onCheckoutPass(e) {') + '})')
    page.data = { buyGiftId: '31', passAnchor: { id: '9' } }
    page.setData = () => {}
    page.onBuyGift()
    page.onPassAnchor()
    page.onCheckoutPass({ detail: { id: 9 } })
  } finally { global.wx = realWx }
  assert.deepEqual(urls, ['/subpackageMember/market/pass/index?id=31&forGift=1', '/subpackageMember/market/pass/index?id=9', '/subpackageMember/market/pass/index?id=9'])
  assert.match(read('subpackageMember/market/pass/index.js'), /options\.forGift === '1'/, '通票页认的就是这个参数')
})

test('5 · 现金付不了就没有省钱行:详情页一行与确认订单通票行都要 cashAvailable === true', () => {
  const p = { productId: 9, productName: '杭州通票', productKind: 3, cashPrice: 59, standaloneTotal: 87, savingAmount: 28, items: [{ topicId: 1 }, { topicId: 2 }] }
  for (const cashAvailable of [false, undefined, null]) {
    assert.equal(lines.passAnchor([Object.assign({ cashAvailable }, p)], 1), null)
    assert.deepEqual(lines.passCompare(Object.assign({ cashAvailable }, p)), { strike: '', save: '' })
  }
  assert.ok(lines.passAnchor([Object.assign({ cashAvailable: true }, p)], 1))
  assert.equal(lines.passCompare(Object.assign({ cashAvailable: true }, p)).save, '省 ¥28')
})
