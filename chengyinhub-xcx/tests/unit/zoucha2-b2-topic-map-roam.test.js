const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

const { buildTopicStatBar } = require('../../pages/topic/utils/topic-detail-facts.js')
const routePreview = require('../../pages/topic/utils/topic-route-preview.js')
const { routeGeo, buildFogMapGeo, fitScale } = require('../../utils/roam-route-geo.js')

test('走查2 主题详情:指标横滑条包含游玩关卡与互动游戏且支持横滑露出下一项', () => {
  const cells = buildTopicStatBar({
    productType: 1,
    totalTime: 5400,
    totalMileage: 1.38,
    locationCount: 8,
    templateCount: 6,
  }, { withPlayers: true })
  assert.deepEqual(cells.map((c) => c.key), ['hour', 'mileage', 'stations', 'games'])
  assert.equal(cells[2].label, '游玩关卡')
  assert.equal(cells[2].value, '8')
  assert.equal(cells[3].label, '互动游戏')
  assert.equal(cells[3].value, '6')
})

test('走查2 主题详情:地图定位标使用高对比圆圈数字体系并支持选中态高亮', () => {
  const res = routePreview.build([{
    nodes: [
      { latitude: 31.21, longitude: 121.45, name: '永嘉路' },
      { latitude: 31.22, longitude: 121.46, name: '步高里' },
    ],
  }])
  assert.equal(res.routeMarkers.length, 2)
  assert.equal(res.routeMarkers[0].iconPath, '/pages/topic/images/pins/pin-1.png')
  assert.equal(res.routeMarkers[1].iconPath, '/pages/topic/images/pins/pin-2.png')
  assert.ok(fs.existsSync(path.join(ROOT, 'pages/topic/images/pins/pin-1.png')))
  assert.ok(fs.existsSync(path.join(ROOT, 'pages/topic/images/pins/pin-sel-1.png')))

  const selected = routePreview.selectMarker(res.routeMarkers, 1)
  assert.equal(selected[0].iconPath, '/pages/topic/images/pins/pin-1.png')
  assert.equal(selected[1].iconPath, '/pages/topic/images/pins/pin-sel-2.png')
  assert.ok(selected[1].width > selected[0].width)
})

test('走查2 主题详情:路线 Tab 隐藏结局剧透、无商家不显示营业时间、故事章节默认全部折叠', () => {
  const wxml = read('pages/topic/index/index.wxml')
  const js = read('pages/topic/index/index.js')
  assert.match(wxml, /wx:if="\{\{!chapter\.isEnding && chapter\.nodes\.length\}\}"/)
  assert.match(js, /const hasMerchant = !!\(firstMerchant && firstMerchant\.mmsMerchant && firstMerchant\.mmsMerchant\.name\);/)
  assert.match(js, /ns\[n\]\.businessTime = hasMerchant \? nodeText\(ns\[n\]\.businessTime\) : '';/)
  assert.doesNotMatch(wxml, /openChapter === index \|\| item\.locked/)
  assert.doesNotMatch(js, /setData\(\{ openChapter: 0 \}\)/)
  assert.match(js, /if \(String\(this\.data\.activeTab\) !== '0'\)/)
})

test('走查2 迷雾结算与漫游大地图:短轨迹不过度放大且清晰区分迷雾与已点亮区域', () => {
  const shortTrack = [{ lat: 31.23, lng: 121.47 }, { lat: 31.23005, lng: 121.47005 }]
  const geo = routeGeo(shortTrack, [])
  assert.ok(geo.scale <= 15 && geo.scale >= 13)
  assert.equal(geo.polygons.length, 1)
  assert.ok(fitScale(10, 31) <= 15)

  const fog = buildFogMapGeo([{ track: shortTrack, pois: [] }])
  assert.ok(fog && fog.scale >= 10 && fog.scale <= 13)
  assert.equal(fog.polygons.length, 1)
  assert.ok(fog.circles.length >= 1)

  const historyWxml = read('subpackageRoam/components/cy/scene-roam-history/index.wxml')
  assert.match(historyWxml, /class="hs-fogmap"/)
  assert.match(historyWxml, /已点亮区域/)
  assert.match(historyWxml, /仍有迷雾/)
})

// 2026-12-14 业主「横滑的磁吸是歪的…很多横滑都有这个问题」:底部卡带不再自己等 2s 写 scroll-left,
//   改走全站同一套 utils/rail-snap(停手即吸,步长写在 data-snap)。
test('走查2 探索地图:底部卡片磁吸、平滑镜头过渡、列表模式左右边距对称', () => {
  const wxml = read('subpackageRoam/nearby/index.wxml')
  const wxss = read('subpackageRoam/nearby/index.wxss')
  const js = read('subpackageRoam/nearby/index.js')
  assert.match(wxml, /id="stripRail" data-snap="678" data-snap-item="mt-card" bindscroll="onRail" binddragstart="onRail" binddragend="onRail"/)
  assert.match(js, /onRail\(e\) \{ railSnap\.on\(this, e\); \}/)
  assert.doesNotMatch(js, /stripScrollLeft/)
  assert.match(js, /_animateCameraTo\(/)
  assert.doesNotMatch(wxml, /mt-mode--side/)
  assert.doesNotMatch(wxss, /padding-right:\s*140rpx/)
})
