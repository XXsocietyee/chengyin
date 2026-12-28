'use strict'
// proto/mapsheet-r7(REVIEW-r7 #2 / #9):游玩中点左上罗盘 = 原型 mapPopup 底部卡(导航 · 第 N 站 / 转向行 / 嵌入地图 + 跟随 / 米数 · 分钟 · 站名 / 导航去这里 · 好的),
// 不再开全屏星空大地图;烘图底图没到也画嵌入地图;原来的全程大地图从卡里「全程」进。
require('../helpers/loaded-acts.js');
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '..', '..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function withWx(fn) {
  const saved = global.wx
  global.wx = { getStorageSync: () => '', setStorageSync: () => {}, onCompassChange: () => {}, offCompassChange: () => {}, stopCompass: () => {} }
  try { return fn() } finally { global.wx = saved }
}

test('罗盘开不出雷达时:点一下出导航底部卡,不开全屏大地图', () => withWx(() => {
  const api = require('../../pages/play/utils/play-topbar.js').methods(() => {})
  const calls = []
  const page = Object.assign({ data: { navMap: false, lookOn: true }, setData(o) { Object.assign(this.data, o) }, _flyLayout: null,
    openMapPopup() { calls.push('popup') }, openStoryMap() { calls.push('story') }, _stopHeading() {}, _startHeading() {} }, { onNavTap: api.onNavTap, _setNav: api._setNav })
  page.onNavTap()
  assert.deepEqual(calls, ['popup'])
}))

test('烘图没到、路线算得出:照原型画嵌入地图(不是无图卡),带「全程」入口', () => withWx(() => {
  const RF = require('../helpers/route-fly.js')
  const api = require('../../pages/play/utils/play-fly.js').methods()
  const L = RF.layoutFromCoords([[121.45, 31.21], [121.452, 31.212], [121.455, 31.213]])
  let got = null
  const page = Object.assign({ data: { nodes: [{ nodeId: 1, name: '1 · 永嘉路街角', lat: 31.212, lng: 121.452 }], fmNodes: [{ lat: 31.2, lng: 121.4 }], nextNode: { nodeId: 1 } },
    setData(o) { got = o }, _flyLayout: L, _flyFlat: '', _look: null, _flyKind: () => 'dark' }, api)
  page.openMapPopup()
  const info = got.mapPopup.info
  assert.ok(got.mapPopup.show && info.layout === L && !info.plain, '有 layout 就画图')
  assert.equal(info.imgSrc, '')
  assert.equal(info.full, true)
  assert.ok(info.stop.m > 100 && info.stop.m < 1000, '米数按路线公里数折算: ' + info.stop.m)
  assert.equal(info.stop.name, '永嘉路街角')
}))

test('卡里「全程」收卡后交给页面开全程大地图', () => {
  const wxml = read('pages/playkit/components/map-popup/index.wxml')
  assert.match(wxml, /<text class="mapv__lab mapv__all" wx:if="\{\{info\.full\}\}" catchtap="onFull"/)
  assert.match(read('pages/play/index.wxml'), /bind:close="closeMapPopup" bind:full="openMapFull" \/>/)
  let def = null
  const saved = global.Component
  global.Component = (d) => { def = d }
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/map-popup/index.js')]
    require('../../pages/playkit/components/map-popup/index.js')
  } finally { global.Component = saved }
  const ev = []
  const c = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: true }), setData(o) { Object.assign(this.data, o) }, triggerEvent(n) { ev.push(n) } }, def.methods)
  const realSet = global.setTimeout
  global.setTimeout = (f) => { f(); return 0 }
  try { c.onFull(); c.onClose() } finally { global.setTimeout = realSet }
  assert.deepEqual(ev, ['full'], '收回中不再响应第二次')
})
