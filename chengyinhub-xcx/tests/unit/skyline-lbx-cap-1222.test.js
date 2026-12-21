'use strict'
/* 真机 z42 Q91c(Skyline):故事图大图查看器的图说一行出右屏、不折行。
 * 居中 flex 列(.lbx align-items:center)里只给 max-width 的 <text>,Skyline 按一行 max-content 排(同 sky-b 48913717 通关屏 / 判错行)。
 * 修法:.lbx 在 Skyline 挂 is-sky,图说给定宽 635rpx(原 max-width 同值)、max-width:100%;WebView 不挂类,原样 shrink-to-fit。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8')

test('大图查看器图说:Skyline 定宽折行,WebView 不变', () => {
  assert.match(read('pages/play/index.wxml'), /<view class="lbx lbx-scrim \{\{heroBox\.on \? 'is-on' : ''\}\} \{\{sky \? 'is-sky' : ''\}\} /)
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.lbx\.is-sky \.lbx__cap \{ width: 635rpx; max-width: 100%; \}/)
  assert.match(css, /\.lbx__cap \{ max-width: 635rpx;/, '基础规则原样(WebView)')
})
