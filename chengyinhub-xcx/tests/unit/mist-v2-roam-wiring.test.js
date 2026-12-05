'use strict'
/* 迷雾 v2 接线:默认关、与本页其它灰度开关同一读法;雾画布在假上下文上能画完;改动面只在 roam 页与新 helper。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const store = require('../../utils/mist-v2-store.js')
const { drawMistFog } = require('../../utils/mist-v2-fog.js')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('roamMistV2 默认关,只有显式 true 才开', () => {
  assert.equal(store.mistOn({ globalData: { features: {} } }), false)
  assert.equal(store.mistOn({ globalData: { features: { roamMistV2: 'true' } } }), false)
  assert.equal(store.mistOn({ globalData: { features: { roamMistV2: true } } }), true)
  assert.equal(store.mistOn(null), false)
})

test('存档按玩家分桶,没有玩家不写', () => {
  const mem = {}
  const s = { getStorageSync: (k) => mem[k], setStorageSync: (k, v) => { mem[k] = v }, removeStorageSync: (k) => { delete mem[k] } }
  assert.equal(store.write(s, '', { v: 1 }), false)
  assert.equal(store.write(s, '42', { v: 1 }), true)
  assert.deepEqual(store.read(s, '42'), { v: 1 })
  assert.equal(store.read(s, '43'), null)
  store.clear(s, '42')
  assert.equal(store.read(s, '42'), null)
})

test('雾画布:在假 2D 上下文上画完,fx 播放中返回 true', () => {
  const calls = []
  const grad = { addColorStop() {} }
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'createRadialGradient' ? () => grad : () => { calls.push(k) })), set: (t, k, v) => { t[k] = v; return true } })
  const region = { southwest: { latitude: 31.19, longitude: 121.43 }, northeast: { latitude: 31.21, longitude: 121.45 } }
  const live = drawMistFog(g, { width: 390, height: 844 }, region, {
    path: [[31.2, 121.44], [31.2001, 121.4401]], loops: [[[31.2, 121.44], [31.201, 121.44], [31.201, 121.441]]],
    history: [{ lat: 31.2, lng: 121.44, r: 110 }], doneDots: [{ lat: 31.2, lng: 121.44 }],
    spotted: [{ lat: 31.2, lng: 121.44, c: '#FF9F0A', ch: '店' }], glows: [{ lat: 31.2, lng: 121.44, c: '#0A84FF', close: 0.5, x: 1 }],
    fx: [{ k: 'sweep', dots: [{ lat: 31.2, lng: 121.44, m: 0 }], t0: 0, dur: 1700 }], t: 100,
  })
  assert.equal(live, true)
  assert.ok(calls.includes('fillText') && calls.includes('stroke'))
  const reduced = drawMistFog(g, { width: 390, height: 844 }, region, { fx: [{ k: 'sweep', dots: [], t0: 0, dur: 1700 }], t: 100, reduced: true })
  assert.equal(reduced, false, '减少动态效果时不播')
})

test('页面接线:开关读法、反馈层不加 keyframes、雾里没有大富翁元素', () => {
  const js = read('pages/roam/index.js'), wxml = read('pages/roam/index.wxml'), wxss = read('pages/roam/index.wxss'), mix = read('pages/roam/mist-v2.js')
  assert.match(js, /\.\.\.mistV2\.methods\(\)/)
  assert.match(js, /this\._mistStep\(seg\)/)
  assert.match(js, /if \(!this\._mistDrawFog\(g, size, region\)\)/)
  const mistCss = wxss.slice(wxss.lastIndexOf('/*', wxss.indexOf('迷雾 v2(features.roamMistV2)'))).replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(mistCss, /@keyframes|animation\s*:/)
  assert.doesNotMatch(mistCss, /transition:[^;]*(width|height|top|left|margin|padding)/)
  assert.match(mix, /motion\.haptic\(/)
  assert.doesNotMatch(mix + read('utils/mist-v2.js'), /租金|金币|骰子|地主|\brent\b|\bcoins?\b|\bdice\b/i)
  assert.match(wxml, /<text class="tr__pc" wx:if="\{\{!mistOn\}\}">/)
})
