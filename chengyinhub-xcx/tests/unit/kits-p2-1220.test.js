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

test('胶囊相机图标:整屏宿主收起(show=false,组件不卸)时扫码 / 拍物成卡把 <camera> 卸掉', () => {
  const scan = kit('scan', 'js'), oc = kit('objectcard', 'js')
  // 扫码:收起分支里清 camLive(wxml 只在 camLive 时挂 <camera>)
  const off = scan.slice(scan.indexOf("'show, kind, title'"), scan.indexOf('const kindKey = normalizeKind(kind);'))
  assert.match(off, /if \(this\.data\.camLive\) this\.setData\(\{ camLive: false \}\)/)
  assert.match(kit('scan', 'wxml'), /wx:if="\{\{camLive && !arLive\}\}"/)
  // 拍物成卡:show 关时清 camOn(wxml 只在 phase==='cam' && camOn 时挂 <camera>)
  assert.match(oc, /show\(v\) \{[^\n]*this\._stopAll\(\); if \(this\.data\.camOn && this\.data\.phase === 'cam'\) this\.setData\(\{ camOn: false \}\)/)
  assert.match(kit('objectcard', 'wxml'), /<camera wx:if="\{\{phase === 'cam' && camOn && camReady\}\}"/)
})
