'use strict'
// AUDIT-SYSTEM(proto-parity-1208)图标三处对齐原型:
//   · 顶栏 ⋯ 字形 20px(core.js:32 .cb .ic)= 38rpx,原来 30rpx;
//   · 顶栏圆钮按下 world.css:625 .cb:active{transform:scale(.92)},不变暗(原来 cy-pressed .97 + .92 透明度);
//   · 「更多」里背景音乐 / 旁白开关开色 games.css:724 #34C759(原来 token #0E9E73)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('⋯ 两处入口都是 38', () => {
  const wxml = read('pages/play/index.wxml')
  const more = wxml.match(/<cy-icon name="more" size="(\d+)"/g) || []
  assert.equal(more.length, 2)
  more.forEach((m) => assert.match(m, /size="38"/))
})

test('顶栏圆钮按下 .92 不变暗;减弱动态不缩放', () => {
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull\.is-proto \.fx-story__act\.cy-pressed \{ transform: scale\(\.92\); opacity: 1; \}/)
  assert.match(css, /\.play--reduced-motion \.chfull\.is-proto \.fx-story__act\.cy-pressed \{ transform: none; \}/)
})

test('设置开关开色 #34C759', () => {
  assert.match(read('pages/play/proto-rows.wxss'), /\.tsh-host \.dsw\.is-on \{ background: #34C759; \}/)
})
