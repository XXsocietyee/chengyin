'use strict'
// kits P2(2026-12-20 flow 接手):各条的回归钉
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const kit = (k, ext) => fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-' + k + '/index.' + ext), 'utf8')

test('z27 夜巡:指认失败那段说明用外观墨色(--gk-ink),不是 --gk-mute 灰', () => {
  const css = kit('accusation', 'wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /\.ac__end--bad \.ac__vs\s*\{\s*color:\s*var\(--gk-ink, var\(--ink\)\);\s*\}/)
  // 规则排在 .ac__vs 默认(--gk-mute)之后,同等以上特异度才压得住
  assert.ok(css.indexOf('.ac__end--bad .ac__vs') > css.indexOf('.ac__vs {'))
})

test('胶囊相机图标:WebView 收起(show=false,组件不卸)时扫码 / 拍物成卡卸掉 <camera>;Skyline 下相机只在按快门后挂、收起清 camGo(z34 Q73,取代 Q32 的「不卸」)', () => {
  const scan = kit('scan', 'js'), oc = kit('objectcard', 'js')
  const off = scan.slice(scan.indexOf("'show, kind, title'"), scan.indexOf('const kindKey = normalizeKind(kind);'))
  assert.match(off, /if \(this\.renderer !== 'skyline' && this\.data\.camLive\) this\.setData\(\{ camLive: false \}\)/)
  assert.match(kit('scan', 'wxml'), /wx:if="\{\{camLive && !arLive\}\}"/)
  // z34 Q73 起:Skyline 收起清 camGo(相机只在按快门后挂,收起即卸;挂需要点按,不会与另一份同帧抢相机);WebView 照旧清 camOn
  assert.match(oc, /show\(v\) \{[^\n]*this\._stopAll\(\); if \(this\.data\._sky\) this\.setData\(\{ camGo: false \}\); else if \(this\.data\.camOn && this\.data\.phase === 'cam'\) this\.setData\(\{ camOn: false \}\)/)
  assert.match(kit('objectcard', 'wxml'), /<camera wx:if="\{\{phase === 'cam' && camOn && camReady && \(!_sky \|\| camGo\)\}\}"/)
  // 点阵回到 z29 的 rpx 色标(% 版只在 z31 起出现,与卡死同期;WebView 两种写法同像素)
  assert.match(kit('objectcard', 'wxss'), /\.pcw__dots \{[^}]*radial-gradient\(rgba\(255, 255, 255, \.6\) 2rpx, transparent 3rpx\)/)
})

test('Skyline 文字定宽(真机 z37 夜巡 st7 猜词判错句不折行):居中列里的回复 / 结局文字在 k--sky 下给 calc(100% - 30rpx),根节点挂 k--sky', () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')
  const W = 'width: calc\\(100% - 30rpx\\);'
  for (const [k, sel] of [['hangman', '\\.k--sky \\.hm__err, \\.k--sky \\.hm__fb'], ['accusation', '\\.k--sky \\.ac__vs'], ['diceroll', '\\.k--sky \\.d20__result'], ['journey-check', '\\.k--sky \\.jc__copy']]) {
    assert.match(strip(kit(k, 'wxss')), new RegExp(sel + ' \\{ ' + W + ' \\}'), k)
    assert.match(kit(k, 'wxml'), /\{\{_sky\?'k--sky':''\}\}/, k + ' 根节点挂 k--sky')
  }
})

test('Skyline 分类框随标签长高(真机 z37 Q77c 末日寒冬 st11 四栏:框高定死、标签冲出框底、判错句压在上面)', () => {
  const css = kit('classify', 'wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /\.k--sky \.cf__bins \{ align-items: flex-start; flex-shrink: 0; \}/, '各框按自己内容量高,不靠拉伸')
  assert.match(css, /\.k--sky \.cf__bin \{ flex: 1 1 0; width: 0; min-height: 168rpx; \}/, '主轴宽先定死再量字;空框留最小高度')
  assert.match(css, /\.k--sky \.cf__res, \.k--sky \.cf__stack \{ flex-shrink: 0; \}/, '判错块不被压缩、不叠在标签上')
  assert.match(kit('classify', 'wxml'), /\{\{_sky\?'k--sky':''\}\}/)
})

test('Skyline 分类整屏:判错句不再被 fixed 主按钮压住 —— 按钮跟在列后进正常流,列不留一屏高 / 200rpx 让位(真机 z39 Q85a)', () => {
  const css = kit('classify', 'wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /\.k--sky\.cf \{ min-height: 0; padding-bottom: 0; \}/)
  assert.match(css, /\.g-btn\.gk-btn\.k--sky \{ position: relative; left: auto; right: auto; bottom: auto; margin: 35rpx var\(--cy-page-x\) calc\(env\(safe-area-inset-bottom\) \+ 60rpx\); \}/)
  assert.match(kit('classify', 'wxml'), /class="g-btn gk-btn \{\{gkInl \? 'cf__cta--in' : ''\}\} \{\{_sky && !gkInl \? 'k--sky' : ''\}\} /, '只在整屏档挂(内嵌档按钮本来在流里)')
})
