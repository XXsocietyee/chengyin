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
