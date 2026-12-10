'use strict'

/* 圣诞寻树 cloud/xfer-xmas（2026-12-07）：隐藏城不进页面；烘图坐标是 WGS-84；路线可点、地图失败有文案。
   city() / cityCards() 仍含全部 11 座，trees 数据的 hidden 不改。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { zhSource } = require('../helpers/i18n-zh-source.js')

const picker = require('../../subpackageJourney/pages/xmas/xmas-picker.js')
const XCX = path.resolve(__dirname, '../..')
const read = (rel) => zhSource(path.join(XCX, rel))

const HIDDEN = ['hrb']   // 2026-12-08 xmasroutes:青岛 / 天津 / 西安按小红书 2026 笔记放开,只剩哈尔滨隐藏

// 2026-12-08 proto/xmas:只上 2026 年确认的树(PR #70 的数据)——隐藏城不再写进客户端数据,所以 city() 取不到、cityCards 只有 7 张。
test('选城页只列出未隐藏的城；隐藏城不进客户端数据，旧链接仍被认出', () => {
  const listed = picker.listedCities()
  assert.equal(listed.length, 10)
  for (const id of HIDDEN) {
    assert.equal(listed.some((c) => c.id === id), false, id)
    assert.equal(picker.isHiddenCity(id), true)
    assert.equal(picker.city(id), null)
  }
  assert.equal(picker.isHiddenCity('sh'), false)
  assert.equal(picker.isHiddenCity('nope'), false)
  assert.equal(picker.cityHidden({ id: 'sh', hidden: true }), true)
  assert.equal(picker.cityHidden({ id: 'sh' }), false)
  assert.equal(picker.cityCards().length, 10)
  // 原型 xmasCities:卡片读数是整座城的树(不只路线上的)
  assert.equal(listed[0].meta, '9 棵树 · 1 条路线')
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
  // sh-kerry 不在 2026 的路线上,但仍是这座城的树(原型 city.trees 全画)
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

// 2026-12-08 proto/xmas:底图按 2026 的 7 城 13 路线重烘(scripts/xmas/bake-xmas-maps.js),每条路线一个镜头;树跟缩放长大(原型 --mz)。
test('烘图清单与路线数据一致；树按镜头缩放；点亮的树名字带 ✓', () => {
  const ROOT = path.resolve(XCX, '..')
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/handoff/xfer-20261208-oss-manifest-xmas.json'), 'utf8'))
  for (const c of picker.cities()) {
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/xfer-20261208/xmas/map/xmas-' + c.id + '.json'), 'utf8'))
    assert.deepEqual(meta.routes, c.routes.map((r) => r.id), c.id)
    for (const k of ['all'].concat(c.routes.map((_, i) => 'r' + i))) {
      assert.ok(meta[k] && meta[k].W === 390 && meta[k].H === 844 && meta[k].bearing === 0, c.id + ' ' + k)
      const f = 'assets/xfer-20261208/xmas/map/xmas-' + c.id + '-' + k + '.jpg'
      assert.ok(fs.existsSync(path.join(ROOT, f)), f)
      assert.equal(man.files[f], 'upload/xfer-20261208/xmas/map/xmas-' + c.id + '-' + k + '.jpg')
    }
    // 起点字母钉在路线自己的起点(原型 r.start)
    const m = picker.mapSlot(c, -1, {}, 300, 88)
    assert.ok(m.routes.every((r) => typeof r.start.lng === 'number' && typeof r.start.lat === 'number'))
  }
  const js = read('subpackageJourney/components/xmas-map/index.js')
  assert.match(js, /upload\/xfer-20261208\/xmas\/map\//)
  assert.match(js, /Math\.pow\(2, \(\(Number\(zoom\) \|\| 13\.2\) - 13\.2\) \* 0\.55\)/)
  assert.match(js, /\(t\.got \? ' ✓' : ''\)/)
  assert.match(read('subpackageJourney/components/xmas-map/index.wxml'), /class="xmk__em" style="transform:scale\(\{\{mz\}\}\)"/)
  const sh = picker.city('sh')
  assert.equal(picker.treeToast(sh, sh.trees.find((t) => t.id === 'sh-kerry')), '静安嘉里中心 · 狂想马戏城树　约20米马戏城堡装置，12月4日起有冬日市集')
})

// 2026-12-08 proto/xmas:原型 xmasCities 没有开场;毛衣翻板在「选择这条路线」之后(xmFlipUp:圣诞颂歌 / 城 · 路线 / 出发)。
test('选城页不放开场毛衣；选定路线后翻板翻起再去主题页', () => {
  const list = read('subpackageJourney/pages/xmas/index.wxml') + read('subpackageJourney/pages/xmas/index.js')
  assert.doesNotMatch(list, /knit-anim|leaveKnit|<canvas/)
  const wxml = read('subpackageJourney/pages/xmas/city/index.wxml')
  const js = read('subpackageJourney/pages/xmas/city/index.js')
  assert.match(wxml, /class="xflip xflip-tapsurface" bindtap="leaveFlip" hover-class="none"/)
  assert.match(wxml, /<canvas type="2d" id="xflipKnit" class="xflip__knit" \/>/)
  assert.match(wxml, /aria-label="出发">出发</)
  assert.match(js, /title: '圣诞颂歌', sub: c\.name \+ ' · ' \+ d\.name/)
  assert.match(js, /\{ offset: 0, rotateX: -88, opacity: 0\.2, ease: FLIP_EASE \}, \{ offset: 0\.78, rotateX: 8, opacity: 1, ease: FLIP_EASE \}, \{ offset: 1, rotateX: 0, opacity: 1 \}\], 1100/)
  assert.match(js, /\{ offset: 1, rotateX: 80, opacity: 0 \}\], 520/)
  assert.match(js, /this\.data\.rm \? 2400 : 2600/)
  const knit = require('../../subpackageJourney/pages/xmas/knit-anim.js')
  assert.deepEqual(knit.KNIT, { S: 9, R: 8 })
  const yoke = knit.chart(44, 20, true)
  assert.equal(yoke[0].join(''), 'r'.repeat(44)); assert.equal(yoke[9].slice(1, 8).join(''), 'wwwwwww'); assert.equal(yoke[19].join(''), 'n'.repeat(44))
  // 翻板的毛衣:平针一块 + 上下两条花带,每针两瓣
  let n = 0
  const ctx = new Proxy({}, { get: (t, p) => (p === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => { if (p === 'ellipse') n++ }), set: () => true })
  knit.panel(ctx, 390, 844, 0, 0)
  assert.equal(n, 2 * 45 * (106 + 20 + 20))
})
