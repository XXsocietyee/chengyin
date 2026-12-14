'use strict'
/* AUDIT-PLAY 1.6(业主 2026-12-09:背景入场照原型,便宜做法即可):原型 games.css:238-241 —— 章首入场时世界先不可见
 * (.cin canvas.world opacity 0 + blur 28px,暗色底 #000),放开(.cin-bg)后 1.8s cubic-bezier(.4,0,.2,1) 淡入。
 * 小程序:一层外观底色 .ch-cin__veil 盖在背景层之上、正文之下,只在入场期间挂着,go 时 1.8s 淡掉。不用 filter。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')

test('模板:只在入场期间挂一层底色,排在正文舞台之前(在它下面)', () => {
  const wxml = read('pages/play/index.wxml')
  const veil = wxml.indexOf('<view class="ch-cin__veil" wx:if="{{chEnter}}" aria-hidden="true"></view>')
  const stage = wxml.indexOf('<view class="chfull__stage"')
  assert.ok(veil > 0 && stage > veil)
})

test('样式:外观底色、不透明;go 时 1.8s 标准曲线淡到 0;只动 opacity,不用 filter', () => {
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.ch-cin__veil \{ position: absolute; left: 0; top: 0; right: 0; bottom: 0; z-index: 1; pointer-events: none; background: var\(--lk-bg, #000000\); opacity: 1; \}/)
  assert.match(css, /\.chfull\.ch-cin--go \.ch-cin__veil \{ opacity: 0; transition: opacity 1\.8s var\(--cy-ease-standard\); \}/)
  assert.match(read('style/tokens.wxss'), /--cy-ease-standard: cubic-bezier\(\.4, 0, \.2, 1\)/)
  assert.doesNotMatch(css.slice(css.indexOf('.ch-cin__veil {')), /filter/)
})

test('减弱动态时没有入场,也就没有这层(chEnter 不会被置上)', () => {
  assert.match(read('pages/play/index.js'), /const eligible = !!\(\(this\.data\.lookOn \|\| this\.data\.carol\) && !chap\.ending && !readOnly && \(!wasOpen \|\| \(this\.data\.carol && this\.data\.chapterGate && this\.data\.chapterGate\.show\)\) && !this\.data\.reducedMotion\);/)
})
