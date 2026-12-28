'use strict'
// z51 Skyline 扫查(游玩页 pages/play,类 1 / 类 2)。
// 类 1:.play 铺满且 overflow:hidden;真机 z49 Q107c 已证 —— 它里面的层(提示弹窗 .ppw z130)压不过之后的根兄弟整屏玩法 #playKit。
//   同处还挂着确认框宿主与轻提示:整屏玩法 / 拍照审核 / 相册 / 判定屏 / 提示弹窗开着时,「查看将消耗 N 积分」「跳过这一关」、
//   相机被拒「去设置」、相册「查看/重试审核」与所有轻提示都开在底下。Skyline 下这两件挂到页面根最末。
// 类 2:fixed 套 fixed / scroll-view 里的 fixed 在 Skyline 不上屏(同 .st-intro .play-back,071c15c4b)。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const noComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '')

test('类 1:Skyline 下确认框宿主与轻提示挂在页面根最末(整屏玩法、提示弹窗、拍照、相册之后);WebView 那份仍在 .play 里', () => {
  const wxml = noComments(read('pages/play/index.wxml'))
  const skyHost = '<view wx:if="{{sky}}" class="pk-lookhost {{lookClass}}"><cy-modal-host id="cy-modal-host" hosted="{{true}}" /><cy-toast id="cy-toast" lift ms="{{2200}}" plain stacked /></view>'
  const at = wxml.indexOf(skyHost)
  assert.ok(at > 0, 'Skyline 那份在')
  for (const later of ['<cy-playkit id="playKit"', 'play-help.wxml', '<cy-playkit-photocheck', '<cy-playkit-album', '<cy-play-verdict', '<cy-story-sheet']) {
    const i = wxml.indexOf(later); assert.ok(i > 0 && i < at, later + ' 在它之前')
  }
  assert.equal(wxml.slice(at + skyHost.length).replace(/<template name=[\s\S]*?<\/template>/g, '').match(/<(view|cy-[\w-]+|proto-pop)[\s>]/), null, '之后没有别的根节点')
  // WebView:原位(.play 第一层)不变,只多 wx:if="{{!sky}}"
  const head = wxml.slice(0, wxml.indexOf('<include src="theme-backpack.wxml" />'))
  assert.match(head, /<cy-toast wx:if="\{\{!sky\}\}" id="cy-toast" lift ms="\{\{2200\}\}" plain stacked \/>/)
  assert.match(wxml, /<cy-modal-host wx:if="\{\{!sky\}\}" id="cy-modal-host" \/>/)
})

test('类 1:modal-host hosted 时确认框外包 fixed 铺满 + 字面 z 900 层,proto-pop 遮罩 absolute;只在开着时渲染', () => {
  const wxml = read('components/cy/modal-host/index.wxml')
  assert.match(wxml, /<view wx:if="\{\{look\}\}" class="\{\{hosted && show \? 'mh-layer is-sky' : ''\}\}"><proto-pop hosted="\{\{hosted\}\}" style="\{\{hosted \? '' : 'position:relative;z-index:900'\}\}" show="\{\{show\}\}"/)
  // WebView(不传 hosted):外包 view 不定位、无类,proto-pop 仍是 relative z 900,同原来
  const css = read('components/cy/modal-host/index.wxss')
  assert.match(css, /\.mh-layer\.is-sky\{position:fixed;top:0;right:0;bottom:0;left:0;z-index:900\}/)
  assert.match(read('components/proto-pop/index.wxss'), /\.ppw\.is-sky\.ppw--hosted \{ position: absolute; \}/)
  // 层级:压过提示弹窗宿主 hp-host(850),低于轻提示(950)
  assert.match(read('pages/play/play-help.wxss'), /\.play--sky\.hp-host \{[^}]*z-index: 850;/)
  // hosted 是组件属性(页面传得进来)
  let def
  global.Component = (d) => { def = d }
  try { delete require.cache[require.resolve('../../components/cy/modal-host/index.js')]; require('../../components/cy/modal-host/index.js') } finally { delete global.Component }
  assert.equal(def.properties.hosted, Boolean)
})

test('类 1:轻提示在 Skyline 下字面 z 950(var() 写 z-index 在 Skyline 不生效),两种条都挂;WebView 不挂 is-sky', () => {
  const wxml = read('components/cy/toast/index.wxml')
  assert.equal((wxml.match(/\{\{_sky \? 'is-sky' : ''\}\}/g) || []).length, 2)
  assert.match(read('components/cy/toast/index.wxss'), /\.ct\.is-sky\{z-index:950\}/)
  assert.match(read('components/cy/toast/index.js'), /behaviors: \[reducedMotionBehavior\]/, '_sky 来自 reduced-motion behavior')
})

test('类 2:故事流小地图 / 加载屏返回钮在 fixed 父层里、卡包页底挪出 scroll-view 后 —— Skyline 下 absolute', () => {
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.play--sky \.chfull \.story-map, \.play--sky \.play-loading \.play-back, \.play--sky \.fx-bg\{ position:absolute; \}/)
  const wxml = noComments(read('pages/play/index.wxml'))
  const chfull = wxml.indexOf('<view class="chfull '), map = wxml.indexOf('<view class="story-map"')
  assert.ok(chfull > 0 && map > chfull, '小地图仍在 .chfull 里')
  const load = wxml.indexOf('<view class="play-loading"'), lback = wxml.indexOf('play-back play-back--load')
  assert.ok(load > 0 && lback > load)
})

test('类 2:卡包首屏(mode 2)的返回钮与页底在 Skyline 下挂在 .fx scroll-view 外面;WebView 仍在里面', () => {
  const wxml = noComments(read('pages/play/index.wxml'))
  const open = wxml.indexOf('<scroll-view class="fx" wx:if="{{mode==2}}"')
  const close = wxml.indexOf('</scroll-view>', open)
  const inner = wxml.slice(open, close)
  assert.match(inner, /<view class="play-back cyb cyb--at \{\{lookClass\}\}" wx:if="\{\{!sky && !packOpen && !isPreview\}\}"/)
  assert.match(inner, /<view class="fx-bg [^"]*" wx:if="\{\{!sky && \(topicCover \|\| chapter\.cover\)\}\}">/)
  assert.ok(!/wx:if="\{\{sky /.test(inner), 'Skyline 那份不在 scroll-view 里')
  const after = wxml.slice(close, close + 600), before = wxml.slice(open - 700, open)
  assert.match(after, /<view class="play-back cyb cyb--at \{\{lookClass\}\}" wx:if="\{\{sky && mode==2 && !packOpen && !isPreview\}\}"[^>]*bindtap="goBackDetail"/)
  assert.match(before, /<view class="fx-bg [^"]*" wx:if="\{\{sky && mode==2 && \(topicCover \|\| chapter\.cover\)\}\}">/)
})
