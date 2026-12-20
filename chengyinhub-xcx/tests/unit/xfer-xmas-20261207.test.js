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
  assert.equal(listed[0].meta, '2 个区域')   // 2026-12-18 上海:静安寺 + 愚园路   // 2026-12-18 业主:按区域自己找树,不再数路线和具体的树
  assert.match(read('subpackageJourney/pages/xmas/index.js'), /listedCities/)
  assert.match(read('subpackageJourney/pages/xmas/index.wxml'), /选一座城/)
  assert.match(read('subpackageJourney/pages/xmas/index.wxml'), /选一个热闹的商场街区，不规定路线，在那一带自己找圣诞树。/)
})

test('隐藏城打不开；城市页用烘图，失败时仍可选路线', () => {
  const wxml = read('subpackageJourney/pages/xmas/city/index.wxml')
  const js = read('subpackageJourney/pages/xmas/city/index.js')
  assert.match(wxml, /<view class="xm-mapslot"/)
  assert.match(wxml, /<xmas-map/)
  assert.match(wxml, /bind:fail="onMapFail"/)
  assert.doesNotMatch(wxml, /<map\b/)
  assert.match(wxml, /地图加载失败，仍可直接选区域出发/)
  assert.match(wxml, /选一个区域，在那一带自己找圣诞树/)
  assert.match(wxml, />选这一带</)
  assert.match(js, /isHiddenCity/)
  assert.match(js, /redirectTo\(\{ url: '\/subpackageJourney\/pages\/xmas\/index' \}/)
  assert.doesNotMatch(js, /createMapContext/)
})

test('上海树交给烘图前回到 WGS-84，香港保持原坐标', () => {
  const sh = picker.city('sh')
  // 2026-12-13 逛街找树:sh-d-2 = 南京西路 · 嘉里中心一带(和原 sh-kerry 同一点)
  const raw = sh.trees.find((t) => t.id === 'sh-d-2')
  const baked = picker.mapSlot(sh, -1, {}, 300, 88).trees.find((t) => t.id === 'sh-d-2')
  assert.ok(Math.abs(baked.lng - 121.44459) < 0.002, String(baked.lng))
  assert.ok(Math.abs(baked.lat - 31.22587) < 0.002, String(baked.lat))
  assert.notEqual(baked.lng, raw.lng)
  const hk = picker.city('hk')
  const rawHk = hk.trees.find((t) => t.id === 'hk-a-3')
  const bakedHk = picker.mapSlot(hk, -1, {}, 300, 88).trees.find((t) => t.id === 'hk-a-3')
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
    'pages/playkit/components/xmas-finale/index.wxss',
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
    // 2026-12-18 上海愚园路后加:没烘专属镜头,xmas-map 找不到 r1 时用整城 all(区域模式不画路线)
    const baked = c.routes.map((r) => r.id).filter((id) => id !== 'sh-y')
    assert.deepEqual(meta.routes, baked, c.id)
    for (const k of ['all'].concat(baked.map((_, i) => 'r' + i))) {
      assert.ok(meta[k] && meta[k].W === 390 && meta[k].H === 844 && meta[k].bearing === 0, c.id + ' ' + k)
      const f = 'assets/xfer-20261208/xmas/map/xmas-' + c.id + '-' + k + '.jpg'
      assert.ok(fs.existsSync(path.join(ROOT, f)), f)
      assert.equal(man.files[f], 'upload/xfer-20261213/xmas/map/xmas-' + c.id + '-' + k + '.jpg')
    }
    // 起点字母钉在路线自己的起点(原型 r.start)
    const m = picker.mapSlot(c, -1, {}, 300, 88)
    assert.ok(m.routes.every((r) => typeof r.start.lng === 'number' && typeof r.start.lat === 'number'))
  }
  const js = read('subpackageJourney/components/xmas-map/index.js')
  assert.match(js, /upload\/xfer-20261213\/xmas\/map\//)
  assert.match(js, /Math\.pow\(2, \(\(Number\(zoom\) \|\| 13\.2\) - 13\.2\) \* 0\.55\)/)
  assert.match(js, /\(t\.got \? ' ✓' : ''\)/)
  assert.match(read('subpackageJourney/components/xmas-map/index.wxml'), /class="xmk__em" style="transform:scale\(\{\{mz\}\}\)"/)
  const sh = picker.city('sh')
  assert.equal(picker.treeToast(sh, sh.trees.find((t) => t.id === 'sh-d-2')), '南京西路 · 嘉里中心一带')
})

// 2026-12-14 业主:选城页、选路线后都不放蓝色毛衣翻板与落雪,「选择这条路线」直接去主题页。
test('选城页不放开场毛衣；选定路线后直接去主题页、没有翻板', () => {
  const list = read('subpackageJourney/pages/xmas/index.wxml') + read('subpackageJourney/pages/xmas/index.js')
  assert.doesNotMatch(list, /knit-anim|leaveKnit|<canvas/)
  const wxml = read('subpackageJourney/pages/xmas/city/index.wxml')
  const js = read('subpackageJourney/pages/xmas/city/index.js')
  assert.doesNotMatch(wxml + js, /xflip|knit-anim|leaveFlip|<canvas/)
  assert.match(js, /chooseRoute\(\) \{[\s\S]*?wx\.navigateTo\(\{ url: '\/pages\/topic\/index\/index\?id=' \+ d\.topicId/)
  assert.ok(!fs.existsSync(path.join(XCX, 'subpackageJourney/pages/xmas/knit-anim.js')))
})
