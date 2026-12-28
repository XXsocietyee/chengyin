// proto/nav-r7(2026-12-09 业主「返回钮一直不对」):玩家屏左上返回钮只有一份样子(cy-back.wxss .cyb),
// 逐值对齐原型 world.css .tophd / .cb / .tophd__t,外观差异只从 look 变量来,竖向以微信胶囊中线为准。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')
const { kitHeadChrome } = require('../../pages/play/utils/kit-head.js')
const { resolveMenuChrome } = require('../../utils/nav-safe-area.js')

test('共用样式:原型 .cb 42px 玻璃圆 / 整屏 88rpx / 糊 14px / 箭头 path 与线宽 / 按下 .92', () => {
  const css = read('pages/play/cy-back.wxss')
  assert.match(css, /--cyb-d, 80\.8rpx/)
  assert.match(css, /\.cyb--full \{ --cyb-d: 88rpx; \}/)
  assert.match(css, /backdrop-filter: blur\(14px\)/)
  assert.match(css, /d='M15 5l-7 7 7 7'[^"]*stroke-width='2\.2'/)
  assert.match(css, /rgba\(var\(--cyb-ink-rgb, var\(--lk-ink-rgb, 242, 242, 240\)\), \.08\)/)
  assert.match(css, /\.cyb--on[^{]*\{ transform: scale\(\.92\)/)
  assert.match(css, /\.cyb-t \{ left: 123rpx; right: 212rpx;[^}]*font-size: 27\.9rpx; font-weight: 700; line-height: 1\.3;/)
})

test('外观差异走 look 变量:纸本米白底、城市切角青玻璃、末世字影;两份 look-tokens 同步', () => {
  const tok = read('pages/play/look-tokens.wxss')
  assert.match(tok, /\.look--paper \{ --cyb-bg: rgba\(255,252,244,\.7\); \}/)
  assert.match(tok, /\.look--cyber \{ --cyb-bg: rgba\(25,240,255,\.1\); --cyb-r: 0; --cyb-clip: polygon/)
  assert.match(tok, /\.look--survival:not\(\.look-palette--white\) \{ --cyb-tsh:/)
  assert.equal(read('pages/publish/fabu/look-tokens.wxss'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/fabu/look-tokens.wxss', 'pages/play/look-tokens.wxss'))
})

test('胶囊中线:backMid = 胶囊 top + 半高;拿不到胶囊按 actionTop + 16', () => {
  const win = { windowWidth: 390, statusBarHeight: 47 }
  const menu = { top: 51, bottom: 83, height: 32, left: 296, right: 383 }
  assert.equal(kitHeadChrome(resolveMenuChrome(win, menu), win, menu).backMid, 67)
  assert.equal(kitHeadChrome({ actionTop: 28 }, win, null).backMid, 44)
})

test('玩家页每颗左上返回钮都挂 .cyb、top 给胶囊中线、按下用 cyb--on,不再画 cy-icon', () => {
  const wxml = read('pages/play/index.wxml')
  for (const cls of ['preview-back', 'play-back', 'play-back play-back--load', 'fx-hero__back', 'fx-npc__back', 'rd-back', 'story-map__back']) {
    const re = new RegExp('<view class="' + cls + ' cyb[^"]*"[^>]*>', 'g')
    const hits = wxml.match(re) || []
    assert.ok(hits.length >= 1, cls + ' 没挂 .cyb')
    for (const h of hits) {
      assert.match(h, /top:\{\{chrome\.backMid\}\}px/, cls + ' 竖向不在胶囊中线')
      assert.match(h, /hover-class="cyb--on"/, cls + ' 按下反馈不是原型 scale(.92)')
    }
  }
  assert.match(wxml, /class="fx-story__kitback cyb cyb--full/)
  assert.match(wxml, /class="st-intro__top cyb-t"[^>]*top:\{\{chrome\.backMid\}\}px/)
  assert.match(wxml, /back-top="\{\{chrome\.backMid\}\}"/)
})

test('整屏玩法台面:返回钮 88rpx 玻璃圆 + 玩法名同一行,墨色跟台面 --gk-ink', () => {
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  assert.match(wxml, /<view class="st__back cyb cyb--full cyb--at" style="top:\{\{backMid\}\}px" catchtap="onBack"/)
  assert.match(wxml, /<view class="st__title cyb-t" wx:if="\{\{fullTitle\}\}" style="top:\{\{backMid\}\}px">/)
  const css = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(css, /@import "\/pages\/playkit\/style\/cy-back\.wxss";/)
  assert.match(css, /--cyb-ink: var\(--gk-ink, var\(--lk-ink/)
  assert.doesNotMatch(css, /background: var\(--soft\);\n  color: var\(--sub\);/, '旧的 --soft 底(没定义时只剩裸箭头)已退场')
})

test('三份 cy-back.wxss 逐字相同(分包之间不能互相 import、主包没有体积余量,所以各放一份)', () => {
  const a = read('pages/play/cy-back.wxss')
  assert.equal(read('pages/playkit/style/cy-back.wxss'), a)
  assert.equal(read('subpackageJourney/pages/xmas/cy-back.wxss'), a)
})

test('圣诞选城 / 城市路线:原型 .tophd 玻璃圆 + 左对齐标题,cy-nav-bar 不再画裸箭头,返回仍走 goBack', () => {
  for (const [wxml, css] of [['subpackageJourney/pages/xmas/index.wxml', 'subpackageJourney/pages/xmas/index.wxss'], ['subpackageJourney/pages/xmas/city/index.wxml', 'subpackageJourney/pages/xmas/city/index.wxss']]) {
    const w = read(wxml)
    assert.match(w, /<cy-nav-bar overlay custom-back back="\{\{false\}\}"/)
    assert.match(w, /<view class="xm-back cyb cyb--at" style="top:\{\{statusBarHeight \+ navBarHeight \/ 2\}\}px" bindtap="goBack"/)
    assert.match(w, /class="xm-ttl cyb-t"/)
    assert.match(read(css), /@import "\.\.?\/(\.\.\/)?cy-back\.wxss";/)
  }
  assert.match(read('subpackageJourney/pages/xmas/xm-tokens.wxss'), /--cyb-ink: var\(--xm-ink\); --cyb-ink-rgb: var\(--xm-ink-rgb\);/)
})

test('r7b 章节门:原型 .gate(z60 不透明)1s 淡入盖住 .tophd —— 试玩返回钮在门上跟着淡没、不可点,门走后 .8s 回来', () => {
  const wxml = read('pages/play/index.wxml')
  // r9 gates:原型开场飞越 / 章间骑行也没有返回钮(只有胶囊),预览返回钮在飞越期间同样淡出(routeFly.show)
  assert.match(wxml, /class="preview-back cyb cyb--at \{\{lookClass\}\} \{\{\(chapterFull && chapterGate\.show\) \|\| routeFly\.show \? 'cyb--gate' : ''\}\}"/)
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.preview-back \{ position: fixed; z-index: var\(--cy-z-modal\); transition: opacity \.8s ease, transform \.12s; \}/)
  assert.match(css, /\.preview-back\.cyb--gate \{ opacity: 0; pointer-events: none; transition: opacity 1s ease; \}/)
  // 正式游玩里阅读页返回钮在门上本来就不挂(门 z130 盖住),不变
  // AUDIT-PLAY 1.3:返回钮在章首入场时多一个 is-cin / is-cin-go 类(原型 .cin .tophd 放开 450ms 后才淡入),类名后允许追加
  assert.match(wxml, /class="rd-back cyb cyb--at \{\{lookClass\}\}[^"]*" wx:if="\{\{chapterFull && \(lookOn \|\| [^"]*?\) && !isPreview && !storyMap && !chapterGate\.show/)   // 2026-12-14 边走边听那一屏已不可达(业主「没有新的一页」),代码删除,返回钮不再看 walk.show
})

test('r7b 整屏玩法:有外观时深色题皮(qadark,拍照打卡等)不再改返回钮颜色,墨色只跟台面 --gk-ink', () => {
  const css = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(css, /\.skin-qadark:not\(\.st--verdict\):not\(\.st--look\) \.st__back \{ --cyb-ink:/)
  assert.doesNotMatch(css, /\.skin-qadark:not\(\.st--verdict\) \.st__back \{/)
})
