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
  assert.match(oc, /show\(v\) \{[^\n]*this\._stopAll\(\); if \(this\.renderer === 'skyline'\) \{ if \(this\.data\.camGo\) this\.setData\(\{ camGo: false \}\); \} else if \(this\.data\.camOn && this\.data\.phase === 'cam'\) this\.setData\(\{ camOn: false \}\)/)
  assert.match(kit('objectcard', 'wxml'), /<camera wx:if="\{\{phase === 'cam' && camOn && camReady && \(!_sky \|\| camGo\)\}\}"/)
  // 点阵回到 z29 的 rpx 色标(% 版只在 z31 起出现,与卡死同期;WebView 两种写法同像素)
  assert.match(kit('objectcard', 'wxss'), /\.pcw__dots \{[^}]*radial-gradient\(rgba\(255, 255, 255, \.6\) 2rpx, transparent 3rpx\)/)
})
