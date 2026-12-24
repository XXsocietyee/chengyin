'use strict'
// 进离场中间不停住：量那一段屏上连续多久一点没动。画面在 artifacts-still/看 里用浏览器走。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../..')
/** 每 step 毫秒取一次样，最长多少毫秒一点没变 */
const longest = (at, from, to, step = 10) => { let was = at(from), n = 0, most = 0; for (let t = from + step; t <= to; t += step) { const now = at(t); n = now === was ? n + step : 0; most = Math.max(most, n); was = now } return most }

/* ---------- 路线地图 ---------- */
const RF = require('../helpers/route-fly.js'), FLY = path.join(X, 'pages/playkit/components/route-fly/index.js')
/** 微信里布局的 observer 会赶在 attached 前面；early = 先后就是这样 */
function fly(card, early) {
  let def; const was = { Component: global.Component, wx: global.wx, getApp: global.getApp }
  Object.assign(global, { Component: (d) => { def = d }, wx: { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) }, getApp: () => ({ globalData: {} }) })
  delete require.cache[FLY]; require(FLY)
  const L = RF.layoutFromCoords(Array.from({ length: 8 }, (_, i) => [0.001 + (i % 3) * 0.0011, 0.001 + i * 0.0009]))
  const vm = { ...def.methods, data: { ...structuredClone(def.data), layout: { ...L, drawn: true }, img: 'a.jpg', drawn: true, hold: true, card, look: 'paper', pal: 'default' }, setData(p) { Object.assign(this.data, p) }, triggerEvent() {} }
  if (early) def.observers.layout.call(vm); def.lifetimes.attached.call(vm); clearInterval(vm._wd); Object.assign(global, was); return vm
}
test('路线地图：分完点露出来第一格就在动，布局先到、后到都一样', () => {
  for (const early of [true, false]) {
    const vm = fly({ quick: true, dice: true, chs: [], stats: [] }, early), at = (t) => RF.camCss(vm._tl.frameAt(t).cam)
    assert.ok(longest(at, 0, 1200) <= 20, `布局${early ? '先' : '后'}到，停了 ${longest(at, 0, 1200)} 毫秒`); assert.equal(vm._tl.T_BLACK, 0); assert.equal(vm.data.cam, at(0), '备着的那一格就是起步那一格')
  }
})
test('路线地图：没开掷骰的那一遍照旧，黑幕退了才动', () => { for (const early of [true, false]) assert.equal(fly({ chs: [], stats: [] }, early)._tl.T_BLACK, 417) })
