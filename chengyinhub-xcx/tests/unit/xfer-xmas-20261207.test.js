'use strict'

/* 圣诞寻树 cloud/xfer-xmas（2026-12-07）：隐藏城不进页面；烘图坐标是 WGS-84；路线可点、地图失败有文案。
   city() / cityCards() 仍含全部 11 座，trees 数据的 hidden 不改。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const picker = require('../../subpackageJourney/pages/xmas/xmas-picker.js')
const XCX = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(XCX, rel), 'utf8')

const HIDDEN = ['hrb', 'qd', 'tj', 'xa']

test('选城页只列出未隐藏的城；11 座城的数据和 cityCards 不改', () => {
  const listed = picker.listedCities()
  assert.equal(listed.length, 7)
  for (const id of HIDDEN) {
    assert.equal(listed.some((c) => c.id === id), false, id)
    assert.equal(picker.isHiddenCity(id), true)
    assert.ok(picker.city(id))
    assert.equal(picker.city(id).hidden, undefined)
  }
  assert.equal(picker.isHiddenCity('sh'), false)
  assert.equal(picker.isHiddenCity('nope'), false)
  assert.equal(picker.cityHidden({ id: 'sh', hidden: true }), true)
  assert.equal(picker.cityHidden({ id: 'sh' }), false)
  assert.equal(picker.cityCards().length, 11)
  assert.match(read('subpackageJourney/pages/xmas/index.js'), /listedCities/)
  assert.match(read('subpackageJourney/pages/xmas/index.wxml'), /选一座城/)
  assert.match(read('subpackageJourney/pages/xmas/index.wxml'), /每座城有好几条路线、好几个起点。大多数树免费看，要买票的会标出来。/)
})

test('隐藏城打不开；城市页用烘图，失败时仍可选路线', () => {
  const wxml = read('subpackageJourney/pages/xmas/city/index.wxml')
  const js = read('subpackageJourney/pages/xmas/city/index.js')
  assert.match(wxml, /<view class="xm-mapslot"/)
  assert.match(wxml, /<xmas-map/)
  assert.match(wxml, /bind:fail="onMapFail"/)
  assert.doesNotMatch(wxml, /<map\b/)
  assert.match(wxml, /地图加载失败，仍可直接选路线出发/)
  assert.match(wxml, /点地图上的路线，或下面的一条/)
  assert.match(wxml, /选择这条路线/)
  assert.match(js, /isHiddenCity/)
  assert.match(js, /redirectTo\(\{ url: '\/subpackageJourney\/pages\/xmas\/index' \}/)
  assert.doesNotMatch(js, /createMapContext/)
})

test('上海树交给烘图前回到 WGS-84，香港保持原坐标', () => {
  const sh = picker.city('sh')
  const raw = sh.trees.find((t) => t.id === 'sh-kerry')
  const baked = picker.mapSlot(sh, -1, {}, 300, 88).trees.find((t) => t.id === 'sh-kerry')
  assert.ok(Math.abs(baked.lng - 121.44459) < 0.002, String(baked.lng))
  assert.ok(Math.abs(baked.lat - 31.22587) < 0.002, String(baked.lat))
  assert.notEqual(baked.lng, raw.lng)
  const hk = picker.city('hk')
  const rawHk = hk.trees.find((t) => t.id === 'hk-statue-square')
  const bakedHk = picker.mapSlot(hk, -1, {}, 300, 88).trees.find((t) => t.id === 'hk-statue-square')
  assert.equal(bakedHk.lng, rawHk.lng)
  assert.equal(bakedHk.lat, rawHk.lat)
})

test('烘图路线有 44px 热区，加载失败会抛出；样式不加关键帧和布局过渡', () => {
  assert.match(read('subpackageJourney/components/xmas-map/index.js'), /onSeg/)
  assert.match(read('subpackageJourney/components/xmas-map/index.js'), /triggerEvent\('fail'\)/)
  assert.match(read('subpackageJourney/components/xmas-map/index.wxml'), /bindtap="onSeg"/)
  assert.match(read('subpackageJourney/components/xmas-map/index.wxss'), /height:\s*44px/)
  const css = [
    'subpackageJourney/pages/xmas/index.wxss',
    'subpackageJourney/pages/xmas/city/index.wxss',
    'pages/play/components/xmas-finale/index.wxss',
    'subpackageJourney/components/xmas-map/index.wxss',
  ].map(read).join('\n')
  assert.doesNotMatch(css, /@keyframes/)
  assert.doesNotMatch(css, /transition:\s*all/)
  assert.doesNotMatch(css, /transition:[^;]*\b(height|width|top|left|margin|padding)\b/)
  const src = [
    'subpackageJourney/pages/xmas/city/index.wxml',
    'subpackageJourney/pages/xmas/city/index.js',
    'subpackageJourney/pages/xmas/index.wxml',
    'subpackageJourney/pages/xmas/index.js',
  ].map(read).join('\n')
  assert.doesNotMatch(src, /阿姨|奶奶|教堂|耶稣|上帝|天主/)
})
