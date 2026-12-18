'use strict'
// 业主 2026-12-10:首页圣诞颂歌的城市,每一座都要能买到路线;城市卡的文字与树数和城市页同一份数据。
const test = require('node:test')
const assert = require('node:assert/strict')

global.wx = global.wx || { getStorageSync: () => '', getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
global.getApp = global.getApp || (() => ({ globalData: {} }))
const { CITIES } = require('../../utils/index/home-xmas.js')
const DATA = require('../../subpackageJourney/data/xmas-tree-hunt.js')

test('首页城市 = 有路线、未隐藏的城,顺序、名字、树数、介绍、出发时段都与城市页数据一致', () => {
  const listed = DATA.cities.filter((c) => !c.hidden && c.routes.length > 0)
  assert.deepEqual(CITIES.map((c) => c.id), listed.map((c) => c.id))
  for (const h of CITIES) {
    const c = listed.find((x) => x.id === h.id)
    assert.equal(h.name, c.name)
    assert.equal(h.trees, c.trees.length, h.id + ' 树数')
    assert.equal(h.blurb, c.blurb, h.id + ' 介绍')
    assert.equal(h.best, c.best, h.id + ' 出发时段')
    for (const r of c.routes) assert.ok(r.topicId > 0, h.id + ' 每条路线都有主题')
  }
  assert.ok(!CITIES.some((c) => c.id === 'hrb'), '哈尔滨没有路线,不上首页')
})

test('2026-12-18 一城一票:首页「进入」直接打开这座城的票(主题号 = 第一条区域),不经过地图页', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/index/index.js'), 'utf8')
  const m = src.match(/const k = (\{[^}]+\})\[id\];/)
  assert.ok(m, '首页按城市直达主题页')
  const k = Function('return ' + m[1])()
  for (const c of DATA.cities.filter((x) => !x.hidden && x.routes.length)) assert.equal(9920001 + 100 * k[c.id], c.routes[0].topicId, c.id)
  assert.match(src, /cyLoading\.nav\(\{ url: '\/pages\/topic\/index\/index\?id=' \+ \(9920001 \+ 100 \* k\) \}\)/)
})

test('2026-12-18 进未下载分包页不再一屏黑:0.3s 未落地才亮原生加载,落地即收', () => {
  const calls = []
  global.wx = { showLoading: (o) => calls.push(['show', o.title]), hideLoading: () => calls.push(['hide']), navigateTo: (o) => { global._nav = o } }
  const loading = require('../../utils/loading.js')
  let done = 0
  loading.nav({ url: '/x', complete: () => { done += 1 } })
  global._nav.complete({})
  assert.deepEqual(calls, [['hide']], '很快落地:不亮加载')
  assert.equal(done, 1, '调用方的 complete 照常执行')
  delete global.wx; delete global._nav
})
