// proto/read-r7(REVIEW-r7-states 第 5 / 6 / 11 条 + 四种外观的正文块)的合同:值都取自原型 mp.html。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8')
const flow = require('../../pages/play/utils/flow-walk.js')

test('本章要走 N 站 · 约 M 分钟:第一站从上一章末站走过来的那段也算(原型 st.min 相加)', () => {
  const nodes = [
    { nodeId: 1, chapterId: 'c1', name: 'A', lat: 31.2, lng: 121.4, done: true },
    { nodeId: 2, chapterId: 'c2', name: 'B', lat: 31.204, lng: 121.4 },
    { nodeId: 3, chapterId: 'c2', name: 'C', lat: 31.205, lng: 121.4 },
  ]
  const r = flow.readingRoute(nodes, 'c2')
  assert.deepEqual(r.stops.map((s) => [s.n, s.now]), [[2, true], [3, false]])
  const inner = flow.readingRoute(nodes.slice(1), 'c2').minutes
  assert.ok(r.minutes > inner, '含 A→B 一段')
})

test('顶栏:有外观就一直有背包(原型 storyHud 恒有 bag),进度药丸贴右边圆钮,头像裁到脸', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /class="fx-story__act" wx:if="\{\{lookOn \|\| \(themeBag\.inventoryEnabled/)
  assert.match(wxml, /fx-story__chr \{\{companionInfo\.idle \? 'is-av' : ''\}\}/)
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull\.is-proto \.hud2 \.theme-story-hud \{[^}]*align-self: flex-end;/)
  assert.match(css, /\.chfull\.is-proto \.fx-story__hd:not\(\.is-kit\) \{ align-items: flex-start;/)
  assert.match(css, /\.chfull\.is-proto \.look-city__credit \{ display: none; \}/, '3D 署名只在出发前')
})

test('正文块:正文图都是 hero 框可点大图;延伸阅读每行一张卡', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /wx:elif="\{\{item\.kind === 'image' && lookOn\}\}" class="hero"/)
  assert.match(wxml, /class="chfull__opt-who" wx:if="\{\{lookOn && item\.who\}\}"/)
  assert.match(read('pages/play/index.js'), /this\.data\.lookOn \? lines\.map\(\(ln\) => \[ln\]\) : \[lines\]/)
  assert.match(read('pages/play/utils/play-look.js'), /selectAll\('\.hero'\)/)
  assert.match(read('pages/play/index.wxss'), /\.chfull\.is-proto \.chfull__opt \{ margin: 0 58rpx 8rpx;/)
})

test('截图 harness:阅读面等章首入场走完再拍,预览给一个玩家位置让罗盘下出距离', () => {
  const h = require('../../scripts/_shot_states.js')
  assert.deepEqual(h.STATE_STEPS.read.slice(4, 6), ['previewFix', 'settleRead'])
})

test('r7b:本章要走 N 站是第一段后面的兄弟块(原型 first.after(cr)),不嵌在 .chfull__para 里;一项仍只有一个 .chfull__para', () => {
  const wxml = read('pages/play/index.wxml')
  const a = wxml.indexOf('<block wx:for="{{chapterParas}}" wx:key="i"><view id=')
  assert.ok(a > 0, '段落循环外面是 block')
  const flow = wxml.indexOf('<view class="ch-route ch-route--flow" wx:if="{{item.routeAfter && chapterRoute.stops.length}}">', a)
  assert.ok(flow > a)
  assert.match(wxml.slice(flow - 20, flow), /<\/view>$/, '紧跟在段落 view 关闭之后')
  assert.match(wxml.slice(flow), /^[^\n]*<\/view><\/block>/, '路线块之后就关掉循环 block')
  assert.match(read('pages/play/index.wxss'), /\.chfull\.is-proto \.ch-route--flow \{ margin: -15rpx 58rpx 58rpx; \}/)
})
