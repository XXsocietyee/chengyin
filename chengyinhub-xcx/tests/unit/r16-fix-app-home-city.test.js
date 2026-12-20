const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

test('r16 B1/B6:城市为空时游客与会员都露出「选择城市」下拉', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/index/index.wxml'), 'utf8')
  assert.match(wxml, /<cy-dropdown wx:if="\{\{!city\}\}" mode="selector"[^>]*>\s*<text class="v3-hero-mem-loc">· 选择城市<\/text>/)
  assert.match(wxml, /<view wx:elif="\{\{!city\}\}" class="v3-hero-guest-city flex-ac">\s*<cy-dropdown[^>]*>\s*<text class="v3-hero-guest-city__txt">选择城市<\/text>/)
  assert.doesNotMatch(wxml, /cityManual/, '选择器不再依赖 cityManual(定位关闭/首次游客时它是 false)')
})
