'use strict'
/* AUDIT-PLAY 1.10 + .nx 按压(业主 2026-12-09):故事流里的站卡进屏时翻下来(原型 fx.js:66-67 .enter → .in;v4.css:350-351),
 * 按下缩到 .985、.2s(原型 v4.css:19-20 .nx:active)。翻的是包在卡外的 .kc-flip,锚点和段落不动(kitsB r3:段落 transform 必须是 none)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const css = read('pages/play/index.wxss'), wxml = read('pages/play/index.wxml')

test('模板:站卡包在 .kc-flip 里,wx:elif 链不断;锚点仍在卡外', () => {
  assert.match(wxml, /<view wx:elif="\{\{playKit\.card\}\}" class="kc-flip"><view class="chfull__kitcard" data-origin="card" catchtap="openKitStart"/)
  assert.match(wxml, /<view class="chfull__kitcard-tri"><\/view><\/view>\n\s+<\/view><\/view>\n\s+<cy-playkit wx:else /)
  const kit = wxml.indexOf('<template is="chfullKitAnchor"'), flip = wxml.indexOf('class="kc-flip"')
  assert.ok(kit > 0 && flip > kit)
})

test('样式:进屏前翻起(46px→88rpx、-18°、.96、透明),进屏 .9s 回弹回原位、透明度 .6s;减弱动态不翻', () => {
  assert.match(css, /\.kc-flip \{ opacity: 0; transform: perspective\(900px\) translateY\(88rpx\) rotateX\(-18deg\) scale\(\.96\); \}/)
  assert.match(css, /\.chfull__para\.is-in \.kc-flip, \.chfull__para\.is-in \.chfull__game-cue \{ opacity: 1; transform: none; transition: transform calc\(\.9s \* var\(--ms, 1\)\) cubic-bezier\(\.22, 1\.2, \.36, 1\), opacity calc\(\.6s \* var\(--ms, 1\)\) ease; \}/)
  assert.match(css, /\.play--reduced-motion \.kc-flip \{ opacity: 1; transform: none; transition: none; \}/)
  assert.match(css, /\.chfull \.chfull__para--kit\.st-line \{ transform: none; \}/, '段落本身仍不动(锚点)')
})

test('按压:.985、.2s(原型 .nx:active)', () => {
  assert.match(css, /\.chfull__kitcard--press\{ transform:scale\(\.985\); transition:transform \.2s; \}/)
})

test('motion-depth 2/4:故事流站卡 / 游戏卡(原型 .nx,含圣诞 .xnx)同样翻下来;按下仍压 .97;减弱动态 / 聊天流不翻', () => {
  assert.match(css, /\.chfull__para \.chfull__game-cue \{ opacity: 0; transform: perspective\(900px\) translateY\(88rpx\) rotateX\(-18deg\) scale\(\.96\); \}/)
  assert.match(css, /\.chfull__para\.is-in \.chfull__game-cue\.cy-pressed \{ opacity: \.92; transform: scale\(\.97\);/)
  assert.match(css, /\.play--reduced-motion \.chfull__para \.chfull__game-cue \{ opacity: 1; transform: none; transition: none; \}/)
  assert.match(css, /\.chfull\.is-chat \.chfull__para \.chfull__game-cue \{ opacity: 1; transform: none; \}/)
  assert.ok(css.indexOf('.chfull__para.is-in .chfull__game-cue.cy-pressed') > css.indexOf('.chfull__para.is-in .kc-flip, .chfull__para.is-in .chfull__game-cue {'), '按下那条在后,盖住翻入的 transform')
  // 站卡在 .chfull__para 里(翻入跟着段落的 is-in)
  const at = wxml.indexOf('class="chfull__game-cue" data-nodeid="{{item.nodeId}}" data-origin="story"'), para = wxml.lastIndexOf('class="chfull__para st-line', at)
  assert.ok(at > 0 && para > 0 && para < at)
})

test('motion-depth 2/4:慢放钩子 motionScale 乘到阅读面的 CSS 时长(--ms 挂在 .chfull__stage)', () => {
  assert.match(wxml, /class="chfull__stage" style="--chfull-fade-end:[^"]*\{\{motionMs \? ';--ms:' \+ motionMs : ''\}\}"/)
  const js = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.js'), 'utf8')
  assert.match(js, /if \(motionK\(\) !== 1\) this\.setData\(\{ motionMs: motionK\(\) \}\);/)
})
