'use strict'
// r17 R3B:单人不轮询 / 送礼入口带 forGift / 省钱行要现金真能付。组件与页面方法都跑真源码,不抄一份。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const COMP = path.join(ROOT, 'pages/playkit/components/team-social/index.js')
const lines = require('../../pages/topic/utils/growth-lines.js')

const state = (over) => Object.assign({ available: true, isLeader: false, memberCount: 3, imposter: {} }, over)

/** 真组件 + 假小程序环境:replies 按路径给回包,timers 数轮询。 */
function mount(replies, storage = {}) {
  const env = { def: null, sent: [], events: [], timers: new Map(), storage }
  let seq = 0
  const real = { Component: global.Component, wx: global.wx, getApp: global.getApp, setInterval: global.setInterval, clearInterval: global.clearInterval }
  global.Component = (d) => { env.def = d }
  global.wx = { getWindowInfo: () => ({ windowWidth: 375, windowHeight: 667 }), showToast() {},
    getStorageSync: (k) => (k in storage ? storage[k] : ''), setStorageSync: (k, v) => { storage[k] = v } }
  global.getApp = () => ({ sendRequest: (o) => { if (o.method === 'GET' && o.data) o.url += '?' + Object.keys(o.data).map((k) => k + '=' + o.data[k]).join('&');   /* 同 wx.request:GET 的 data 拼成查询串 */ env.sent.push(o); const key = Object.keys(replies).find((k) => o.url.includes(k)); const r = key && replies[key]; if (r) o.success(r); else o.fail() } })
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

test('2 · 单人 / 不在队伍:问过一次就停,不 6 秒一轮;打开一站再问一次,有队友了才恢复轮询', () => {
  const replies = { '/social/state': NONE }
  const e = mount(replies)
  try {
    assert.equal(e.timers.size, 0)
    assert.equal(e.sent.length, 1)
    e.node(12)
    assert.equal(e.sent.length, 2)
    assert.equal(e.timers.size, 0)
    replies['/social/state'] = ok(state({}))
    e.node(13)
    assert.equal(e.timers.size, 1)
    e.node(14)
    assert.equal(e.sent.length, 3, '在轮询时开站不额外请求')
  } finally { e.restore() }
})

test('打开「队伍」才查队友进度,收起就不查;旧进度先留着;换一场不带过去', () => {
  const members = [{ name: '甲', status: 'ARRIVED', station: '钟楼', done: 2 }]
  const replies = { 'progress=1': ok(state({ members })), '/social/state': ok(state({})) }
  const e = mount(replies)
  try {
    assert.doesNotMatch(e.sent[0].url, /progress/)
    assert.equal(e.last('layer').detail.layer, 'bar')
    e.c.onToggle()
    assert.match(e.sent[1].url, /activityId=9&progress=1$/)
    assert.equal(e.c.data.v.members[0].name, '甲')
    assert.equal(e.last('layer').detail.layer, 'full')
    e.poll()
    assert.match(e.sent[2].url, /progress=1$/, '开着就跟着轮询刷新')
    e.c.onToggle()
    e.poll()
    assert.doesNotMatch(e.sent[3].url, /progress/)
    assert.equal(e.c.data.v.members.length, 1, '再打开时先看到上一次的')
    e.c.data.activityId = 10
    e.def.observers.activityId.call(e.c)
    assert.equal(e.c.data.v.members.length, 0)
    assert.equal(e.sent.filter((o) => o.method === 'POST').length, 0, '看进度不发任何写请求')
  } finally { e.restore() }
})

test('从指认卡发起投票:面板直接打开,投票发出后补上队友进度', () => {
  const replies = { 'progress=1': ok(state({ members: [{ name: '甲' }] })), '/social/state': ok(state({})), '/vote/open': ok(state({ isLeader: true })) }
  const e = mount(replies)
  try {
    e.c.openAccuse([{ id: 's1', label: '管家' }], 12)
    assert.deepEqual(e.sent.slice(1).map((o) => o.method), ['POST', 'GET'])
    assert.deepEqual(e.sent[1].data, { activityId: 9, kind: 'ACCUSE', nodeId: 12, options: [{ id: 's1', label: '管家' }] })
    assert.equal(e.c.data.v.members.length, 1)
  } finally { e.restore() }
})

test('2 · 请求失败不当成单人:继续轮询', () => {
  const e = mount({})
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
