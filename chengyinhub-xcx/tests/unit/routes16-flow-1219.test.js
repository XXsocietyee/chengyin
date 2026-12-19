'use strict'
// routes16(2026-12-19 十六条城市路线走查 + 红米 Note 13 Pro+ 真机)flow 车道:跑团流程与画面
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('K8 章末一行「轻点 · 去下一站 X / 下一章」:不是按钮组件,复用 .nxd 行,点它与点屏同一出口', () => {
  const w = read('pages/play/index.wxml')
  const row = w.match(/<view wx:if="\{\{!chapter\.ending && !isPreview && chapterParas\.length <= paraLimit && plim\.end\(chapterParas\)\}\}" class="nxd"[^>]*catchtap="onStoryDone"[^>]*>([\s\S]*?)<\/view><\/view>/)
  assert.ok(row, '章末提示行')
  assert.match(row[1], /轻点 · \{\{nextNode\.name \? '去下一站 ' \+ nextNode\.name : '下一章'\}\}/)
  assert.doesNotMatch(row[0], /cy-btn/)
})

test('K12 结局「继续」每个外观都是白药丸;本局档案眉标提亮;纸本 / 末世岔路卡取本外观弹层底', () => {
  const css = read('pages/play/play-stage.wxss')
  assert.match(css, /\.pv-ending--run \.pv-ending__go \{ background: #FFFFFF; color: #072B15; \}/)
  assert.doesNotMatch(css, /pv-ending__go \{ background: var\(--lk-ink/)
  assert.match(css, /\.look--paper \.lk-popwrap--branch \.bp__b, \.look--survival \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: var\(--lk-pop\); \}/)
  assert.match(read('pages/play/index.wxss'), /\.life-arc__h\{ display:block; font-size:26rpx; letter-spacing:6rpx; color:rgba\(255,255,255,\.8\); \}/)
})

test('N3 重新定位 / 开局重取:「正在定位」+ 高精度最多等 8 秒,成功失败都先收起', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /cyLoading\.show\('正在定位'\);[^\n]*\n\s*wx\.getLocation\(\{ type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 8000,/)
  const once = read('pages/play/utils/play-location-once.js')
  assert.match(once, /cyLoading\.show\('正在定位'\);[\s\S]{0,200}highAccuracyExpireTime: 8000,\n\s*success: \(loc\) => \{\n\s*cyLoading\.hide\(\);/)
  assert.match(once, /fail: \(\) => \{ cyLoading\.hide\(\);/)
})

test('N4 游玩页断网条:订阅 app.networkStatus,onUnload 退订,顶栏下挂既有 cy-offline-banner', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /this\._offNet = getApp\(\)\.networkStatus && getApp\(\)\.networkStatus\.subscribe\(/)
  assert.match(js, /if \(this\._offNet\) \{ this\._offNet\(\); this\._offNet = null; \}/)
  assert.match(read('pages/play/play-topbar.wxml'), /<view wx:if="\{\{netOff\}\}"[^>]*pointer-events:none"><cy-offline-banner /)
  assert.equal(JSON.parse(read('pages/play/index.json')).usingComponents['cy-offline-banner'], '/components/cy/offline-banner/index')
})

test('真机 2:桌面完成不报距离;「距离」格只在有读数时出,滚动值为空时用原值', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const api = pops.methods()
  const node = { lat: 31, lng: 121, distText: '150.3 公里', businessTime: '09:00-18:00' }
  const desk = Object.assign({ _deskStart: () => true, _distText: () => '150.3 公里' }, api)
  const f = desk._sheetFacts(node)
  assert.equal(f.distText, '')
  assert.equal(f.walkText, '')
  assert.equal(f.hoursText, '09–18')
  const w = read('pages/play/index.wxml')
  assert.match(w, /<view wx:if="\{\{sheet\.node\.distText\}\}"><text class="sheet-dist__n lk-num">\{\{sheetShown && sheetShown\.dist \? sheetShown\.dist : sheet\.node\.distText\}\}<\/text><text class="sheet-dist__k">距离<\/text>/)
})

test('K16b 类型告警:shellHead 给 null、proto-pop 标题给空串', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /shell-head="\{\{playKit\.head \|\| null\}\}"/)
  assert.match(w, /kicker="出发前" title="\{\{briefGreet\.name \|\| ''\}\}"/)
})
