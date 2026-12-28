// P-09 第四轮(业主 2026-11-03):故事流里的猜数字,题目和返回钮、微信胶囊同一行 ——
// 在返回钮右边、胶囊左边,最多两行;不再单独一行压在圆钮下面。交过之后那颗只写「这一关结束了」的灰钮不是真动作,收起;「继续故事」留着。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const { kitHeadChrome } = require('../../pages/play/utils/kit-head.js')
const { resolveMenuChrome } = require('../../utils/nav-safe-area.js')

test('顶栏和胶囊竖向居中对齐:88rpx 返回钮的中线 = 胶囊中线', () => {
  const win = { windowWidth: 390, statusBarHeight: 47 }
  const menu = { top: 51, bottom: 83, height: 32, left: 296, right: 383 }
  const c = kitHeadChrome(resolveMenuChrome(win, menu), win, menu)
  const btn = 88 * 390 / 750
  assert.ok(Math.abs(c.kitTop + btn / 2 - (menu.top + menu.height / 2)) <= 0.5)
  assert.ok(c.kitTop < menu.bottom, '和胶囊同一行,不在胶囊下面')
  assert.equal(c.actionRight, 390 - 296 + 12, '右边距让开胶囊')
  assert.equal(c.contentTop, resolveMenuChrome(win, menu).contentTop, '其余几何不变')
  const noMenu = kitHeadChrome({ actionTop: 28, actionRight: 12, contentTop: 76, sheetTop: 69 }, win, null)
  assert.equal(noMenu.kitTop, 28)
})

test('页面:猜数字在场时顶栏改用 kitTop 与胶囊右边距,题目写在返回钮右边,最多两行;右上圆钮收起', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /\{\{advancedPlay\.show && playKit\.kit && playKit\.show && !playKit\.card && playKit\.kit\.type === 'estimate' \? 'padding-top:' \+ chrome\.kitTop \+ 'px;padding-right:' \+ chrome\.actionRight \+ 'px' : 'padding-top:' \+ chrome\.contentTop \+ 'px'\}\}/)
  const back = wxml.indexOf('fx-story__kitback')
  const q = wxml.indexOf('<view class="fx-story__kitq"')
  assert.ok(back > 0 && q > back && q < wxml.indexOf('fx-story__compass'), '题目紧跟在返回钮后面')
  assert.match(wxml, /<view class="fx-story__kitq" wx:if="\{\{advancedPlay\.show && playKit\.kit && playKit\.show && !playKit\.card && playKit\.kit\.type === 'estimate' && playKit\.kit\.title\}\}"><text max-lines="2" overflow="ellipsis">\{\{playKit\.kit\.title\}\}<\/text><\/view>/)   // sky-b 1222:Skyline 不认 -webkit-line-clamp,内层 text 用 max-lines 两行省略
  const wxss = read('pages/play/index.wxss')
  // AUDIT-1122 L01-131:故事流内嵌猜数字的两个变量从内联 style 收进 .chfull__kit 规则
  assert.match(wxss, /\.chfull__kit\{ --pk-es-reel-h:860rpx; --pk-es-q-display:none; \}/)
  assert.match(wxss, /\.fx-story__kitq\{ flex:1; min-width:0;[^}]*-webkit-line-clamp:2; overflow:hidden;/)
  assert.match(wxss, /\.fx-story__hd\.is-kitq \.fx-story__acts\{ display:flex;/)
  const js = read('pages/play/index.js')
  assert.match(js, /chrome: kitHeadChrome\(resolveMenuChrome\(win, menu\), win, menu\)/)
})

// 2026-12-07 kitsB:原型 .gk--inline 在故事流里也写题目(18px),整屏 22px —— 字号由 .chfull__kit 的 --gkb-t 切
test('猜数字组件:内嵌与整屏都显示题目,字号按档切换', () => {
  const wxml = read('pages/playkit/components/playkit-estimate/index.wxml')
  assert.match(wxml, /<view class="gk__t">\{\{title\}\}<\/view>/)
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /font-size: var\(--gkb-t, var\(--cy-type-sheet-title\)\);/)
})

test('交过之后不再留「这一关结束了」灰钮;「继续故事」仍在故事流里', () => {
  const w = read('pages/playkit/components/playkit-estimate/index.wxml')
  assert.doesNotMatch(w, /这一关结束了/)
  // 2026-12-07 kitsB:原型 KIT.estimate 按钮文字「就猜这个」,共用 .sbtn2.pri
  // 2026-12-08 proto/kitsA:原型交过之后「就猜这个」不撤(api.ok 只往卡尾加结果块,内嵌 750ms 后随 gk-won 收掉),所以不再 wx:if="{{!locked}}";交过只是不再接点按
  assert.match(w, /<view class="acts"[^>]*>\s*<view class="sbtn2 pri[^"]*"[^>]*? bindtap="onSubmit"[\s\S]*?aria-disabled="\{\{submitting \|\| locked \|\| !moved\}\}"[\s\S]*?>\{\{art \? '确认' : '就猜这个'\}\}<\/view>/)
  assert.match(read('pages/play/index.wxml'), /class="chfull__kit kit-tapsurface" catchtap="onKitAreaTap"/)   // 2026-11-24:不画「继续故事」钮,玩完点玩法区回故事
})
