// 2026-12-14 业主(开发者工具截图,圣诞颂歌「第 2 章完成」):「这一页不好,一点圣诞感都没有,背景还被切成两半」。
// 星尘 · 圣诞外观的章节完成屏:整屏一张底(本章插画虚化 + 夜蓝罩)· 收尾页同一张 Figma 花环 · 金环挂球里的本章插画 · 章序 / 章名 / 读数;
// 不出圆点章节号、不出「下一站」那行、不吹粉尘。其余外观不变。全部在 pages/playkit(pages/play 不增)。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const DIR = 'pages/playkit/components/chapter-flip/'
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadFlip() {
  let def = null
  const prev = global.Component
  global.Component = (d) => { def = d }
  const file = path.join(ROOT, DIR + 'index.js')
  delete require.cache[require.resolve(file)]
  require(file)
  global.Component = prev
  return def
}
function flipInstance(def, props) {
  const timers = []
  const inst = {
    data: Object.assign({}, def.data, { mode: 'gate', faces: [], endInfo: null, info: { number: '03', title: '现在之灵' }, reducedMotion: false }, props),
    setData(patch) { Object.keys(patch).forEach((k) => { const m = /^(\w+)\.(\w+)$/.exec(k); if (m) this.data[m[1]] = Object.assign({}, this.data[m[1]], { [m[2]]: patch[k] }); else this.data[k] = patch[k] }) },
    triggerEvent() {},
  }
  Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k].bind(inst) })
  inst._at = (fn) => { timers.push(fn) }
  inst._decode = () => {}
  inst._gateIntro = () => {}
  inst._scatter = () => { inst.scattered = (inst.scattered || 0) + 1 }
  inst._assemble = (o) => { inst.assembled = (inst.assembled || []).concat(o.text) }
  inst._spawnFineDust = () => { inst.dusted = (inst.dusted || 0) + 1 }
  inst._ctx = {}; inst._S = 1; inst._timers = []
  inst.flush = () => { while (timers.length) timers.shift()() }
  return inst
}
const endInfo = { number: '02', kicker: '第 2 章完成', title: '过去之灵', cover: 'https://x/rk-079.jpg', rows: [{ k: '用时', v: '04:04' }, { k: '站', v: '1/1' }], next: '半岛酒店圣诞树' }
function withApp(globalData, fn) {
  const prev = global.getApp
  global.getApp = () => ({ globalData })
  try { return fn() } finally { global.getApp = prev }
}

test('圣诞外观的章节完成屏:花环走 OSS xmas-end(harness 可换基址),不出圆点章节号 / 下一站 / 粉尘;点一下整屏淡出再到下一章', () => {
  const def = loadFlip()
  withApp({}, () => {
    const c = flipInstance(def, { endInfo }); c._v = 'knit'
    c._gate()
    assert.equal(c.data.endCard.xm, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-end/card-garland.png')
    assert.equal(c.data.endCard.cover, 'https://x/rk-079.jpg', '本章插画:虚化的底 + 挂球里那张')
    assert.equal(c.data.endCard.next, '', '只留章序 / 章名 / 读数')
    assert.deepEqual(c.data.endStats.map((s) => s.k + ' ' + s.v), ['用时 04:04', '站 1/1'])
    assert.equal(c.assembled, undefined, '花环下面不再叠圆点章节号')
    c.onXmArt(); assert.equal(c.data.endCard.lit, true, '花环图到了才落下')
    c.onXmCoverErr(); assert.equal(c.data.endCard.cover, '', '插画载不到:退回纯夜蓝 + 金星')
    c.onTap()
    assert.equal(c._stage, 'dissolve'); assert.equal(c.data.endOut, true)
    assert.ok(!c.dusted && !c.scattered, '没有顶部照片和圆点可吹散')
    c.flush()
    assert.equal(c.data.endCard, null)
    c.onXmArt(); c.onXmCoverErr()
    assert.equal(c.data.endCard, null, '离开完成屏以后图片回调不把它叫回来')
  })
  withApp({ xmasEndBase: 'http://127.0.0.1:8765/xmas-end' }, () => {
    const c = flipInstance(def, { endInfo }); c._v = 'knit'
    c._gate()
    assert.equal(c.data.endCard.xm, 'http://127.0.0.1:8765/xmas-end/card-garland.png')
  })
})

test('其余外观的章节完成屏不变:圆点章节号、下一站、粉尘照旧,不取花环', () => {
  const def = loadFlip()
  const prev = global.getApp
  global.getApp = () => { throw new Error('非圣诞外观不该读花环基址') }
  try {
    for (const v of ['pyramid', 'dots', 'board', 'brush', 'fog']) {
      const c = flipInstance(def, { endInfo }); c._v = v
      c._gate()
      assert.equal(c.data.endCard.xm, '', v)
      assert.equal(c.data.endCard.next, '半岛酒店圣诞树', v)
      assert.deepEqual(c.assembled, ['02'], v)
      c.onTap()
      assert.equal(c.dusted, 1, v); assert.equal(c.scattered, 1, v)
    }
  } finally { global.getApp = prev }
})

test('WXML:圣诞这一屏 = 底 + 花环 + 挂球 + 文字;徽章圆章 / 对勾只留给其余外观', () => {
  const w = read(DIR + 'index.wxml')
  assert.match(w, /<view class="cf__end \{\{endCard\.xm \? 'cf__end--xm' : ''\}\} /)
  assert.match(w, /<image wx:if="\{\{endCard\.xm\}\}" class="cf__xg \{\{endCard\.lit \? 'is-on' : ''\}\}" src="\{\{endCard\.xm\}\}" mode="widthFix" bindload="onXmArt" aria-hidden="true" \/>/)
  assert.match(w, /<view class="cf__xb" wx:if="\{\{endCard\.xm\}\}" aria-hidden="true">[\s\S]*class="cf__xb-img" src="\{\{endCard\.cover\}\}" mode="aspectFill" binderror="onXmCoverErr"[\s\S]*<block wx:else>\s*<view class="cf__medal" wx:if="\{\{endCard\.badge\}\}"[\s\S]*<view class="cf__ok" wx:else[\s\S]*<\/block>/)
})

test('WXSS:整屏一张不透明的底(没有接缝);只用过渡与既有曲线 token;减少动态效果直接落定', () => {
  const css = read(DIR + 'index.wxss')
  const xm = css.slice(css.indexOf('/* 2026-12-14 业主「这一页不好'))
  assert.ok(xm.length > 500)
  assert.match(css, /\.cf__end \{ position: absolute; (?:inset: 0;|top:0; right:0; bottom:0; left:0;)/, '完成屏本来就铺满整屏')
  assert.match(xm, /\.cf__end--xm \{ overflow: hidden; background: #001028; \}/, '自己带整屏底色,不靠门的底色与外观底色拼')
  assert.match(xm, /\.cf__end--xm \.cf__cover \{[^}]*height: calc\(100% \+ 240rpx\);[^}]*filter: blur\(64rpx\)/, '本章插画虚化铺满(不再是顶上 660rpx 一截)')
  assert.match(xm, /\.cf__end--xm \.cf__fade \{ height: auto; bottom: 0;/, '罩子也铺满')
  assert.ok(!/@keyframes|animation\s*:/.test(xm), '不加关键帧')
  assert.ok(!/cubic-bezier\(/.test(xm), '曲线只用 --cy-ease-* / --cy-spring-* token')
  assert.ok(!/transition:\s*all/.test(xm))
  assert.match(xm, /\.cf--reduced \.cf__xg, \.cf--reduced \.cf__xb-glow, \.cf--reduced \.cf__xb-o, \.cf--reduced \.cf__xb-s,[^{]*\{ transition: none; \}/)
  for (const line of xm.split('\n')) if (/#[0-9A-Fa-f]{3,8}\b|rgba?\(/.test(line.replace(/\/\*.*$/, ''))) assert.match(line, /\/\* ds-ok /, line.slice(0, 60))
})

test('体积:改动都在 pages/playkit,pages/play 的文件一个没动', () => {
  const js = read(DIR + 'index.js')
  assert.ok(!/require\(['"][^'"]*pages\/play\//.test(js))
  assert.match(js, /const xm = this\._v === 'knit' \? xmGarland\(\) : '';/)
})
