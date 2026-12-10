'use strict'
/* MOTION-FINALE 1210:通关纪念卡的动效对原型 finale.js(prototype/web/src/world/finale.js + v4.css .sc*)。
 * 负责人在开发者工具慢放逐帧里看到「卡出来以后一动不动」:card.wxs 的弹簧按墙钟跑完 1.3s 就停帧,
 * 慢放 ×10 时卡还没淡完就转完了;落定后也没有原型那种跟着倾斜的微动。
 * 这里在 Node 里跑真 card.wxs(可控时钟 + 假视图层),并核对 wxml / wxss 的慢放、错开与减动效。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const DIR = path.join(ROOT, 'pages/playkit/components/chapter-flip')
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8')
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')

function harness(dataset) {
  const clock = { t: 0 }, module = { exports: {} }
  vm.runInNewContext(read('card.wxs'), { module, Math, getDate: () => ({ getTime: () => clock.t }) })
  const card = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const foil = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const frames = [], state = {}
  const ins = { getState: () => state, selectComponent: () => card, selectAllComponents: () => [foil], requestAnimationFrame: (f) => frames.push(f), callMethod() {} }
  const C = module.exports
  C.arm(true, false, ins, { getDataset: () => dataset })
  const run = (ms) => { const end = clock.t + ms; while (frames.length && clock.t < end) { clock.t += 16; frames.shift()() } }
  const nums = () => (card.style.transform.match(/-?[\d.]+(?=deg|px)/g) || []).map(Number)   // [fy, rx, ry, sway]
  const touch = (x) => ({ touches: [{ clientX: x, clientY: 300 }], currentTarget: { dataset }, instance: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 420 }) } })
  return { C, ins, card, foil, frames, state, clock, run, nums, touch }
}

test('慢放:data-ms = 10 时弹簧按物理时间走,1.3s 墙钟后卡还在转进来;原速 1.3s 内已转完', () => {
  const fast = harness({ rm: false, ms: 1 }); fast.run(1600)
  assert.ok(Math.abs(fast.nums()[2] + 16) < 1, '原速落到正面(REST_Y -16),实际 ' + fast.nums()[2])
  const slow = harness({ rm: false, ms: 10 }); slow.run(1300)
  assert.ok(slow.nums()[2] < -200, '×10 慢放下 1.3s 时仍在 -540° 转进来的路上,实际 ' + slow.nums()[2])
  slow.run(16000)
  assert.ok(Math.abs(slow.nums()[2] + 16) < 1, '慢放最后仍落到正面')
})

test('落定后不停帧:卡上下浮、绕 Y 微摆、光箔跟着漂(原型卡一直跟倾斜动)', () => {
  const h = harness({ rm: false }); h.run(3000)
  const seen = []
  for (let i = 0; i < 12; i++) { h.run(500); seen.push(h.card.style.transform) }
  assert.equal(h.frames.length, 1, '一直在跑帧')
  assert.ok(new Set(seen).size >= 10, '每半秒卡的姿态都不同')
  const sway = seen.map((s) => Number(/rotateY\((-?[\d.]+)deg\)$/.exec(s)[1])), fy = seen.map((s) => Number(/translateY\((-?[\d.]+)px\)/.exec(s)[1]))
  assert.ok(Math.max(...sway) > 3 && Math.min(...sway) < -3 && Math.max(...sway.map(Math.abs)) <= h.C.IDLE_RY, '摆角 ±' + h.C.IDLE_RY + '° 内')
  assert.ok(Math.max(...fy) > 3 && Math.min(...fy) < -3 && Math.max(...fy.map(Math.abs)) <= h.C.IDLE_FY, '上下浮 ±' + h.C.IDLE_FY + 'px 内')
  assert.match(h.foil.style['background-position'], /% /)
})

test('漂浮不抢手:按下时摆角并进卡角不跳、拖动中不漂、松手后按惯性落面再渐起漂浮', () => {
  const h = harness({ rm: false }); h.run(5000)
  const before = h.nums(), seen = before[2] + before[3]
  h.C.start(h.touch(100), h.ins); h.run(16)
  const during = h.nums()
  assert.ok(Math.abs(during[2] + during[3] - seen) < 1.5, '按下瞬间可见角连续')
  assert.equal(during[3], 0, '拖动中不摆'); assert.equal(during[0], 0, '拖动中不浮')
  h.clock.t += 16; h.C.move(h.touch(220), h.ins); h.C.end(h.touch(220), h.ins)
  h.run(400); assert.equal(h.nums()[3], 0, '松手 1s 内不漂')
  h.run(4000)
  assert.equal(Math.round((h.nums()[2] + 16) % 180), 0, '落到某一面')
  assert.notEqual(h.nums()[3], 0, '再漂起来')
})

test('减动效:不转、不漂、不跑帧;轻点直接翻面', () => {
  const h = harness({ rm: true })
  assert.equal(h.frames.length, 0)
  assert.deepEqual(h.nums().slice(0, 4), [0, 4, -16, 0])
  h.C.start(h.touch(100), h.ins); h.C.end(h.touch(100), h.ins)
  assert.equal(h.nums()[2], 164, '直接到背面')
  assert.equal(h.frames.length, 0)
})

test('wxs 数字写成 0.x;只写 transform / background-position', () => {
  const code = strip(read('card.wxs'))
  assert.doesNotMatch(code, /(^|[^\w.])\.\d/m, 'wxs 里不写 .5 这种省略 0 的小数')
  assert.deepEqual([...new Set([...code.matchAll(/setStyle\(\{ '?([\w-]+)'?:/g)].map((m) => m[1]))].sort(), ['background-position', 'transform'])
})

test('慢放接到视图层:卡拿 data-ms、根节点 --ms;进场落下 / 标题 / 钮的时长都乘 var(--ms,1);计时走 utils/motion-scale', () => {
  const wxml = read('index.wxml'), css = strip(read('index.wxss')), js = read('index.js')
  assert.match(wxml, /class="cfs [^"]*" wx:if="\{\{souvenir\}\}"[^>]*style="\{\{ms > 1 \? '--ms:' \+ ms : ''\}\}"/)
  assert.match(wxml, /class="cfs__wrap[^>]*data-rm="\{\{reducedMotion\}\}" data-ms="\{\{ms\}\}" prop="\{\{souvenirIn\}\}" change:prop="\{\{cardx\.arm\}\}"/)
  assert.match(css, /\.cfs__wrap \{[^}]*transition: opacity calc\(\.6s\*var\(--ms,1\)\) ease, transform calc\(1\.2s\*var\(--ms,1\)\)/)
  assert.match(css, /\.cfs__top \{[^}]*transition: opacity calc\(\.9s\*var\(--ms,1\)\) calc\(\.4s\*var\(--ms,1\)\)/)
  assert.match(js, /require\('\.\.\/\.\.\/utils\/motion-scale\.js'\)/)
  assert.match(js, /ms: motionScale\(\)/)
  for (const n of [60, 600, 900]) assert.match(js, new RegExp('msScaled\\(' + n + '\\)'))
})

test('三颗钮依次浮上(0 / 80 / 160ms),出来前点不到;减动效只淡入', () => {
  const wxml = read('index.wxml'), css = strip(read('index.wxss'))
  assert.match(wxml, /<view class="cfs__acts \{\{cta \? 'is-on' : ''\}\}">/)
  assert.match(css, /\.cfs__acts \.cfs__btn \{ opacity: 0; transform: translateY\(19rpx\);/)
  assert.match(css, /\.cfs__acts \{ pointer-events: none; \}/)
  assert.match(css, /\.cfs__acts\.is-on \.cfs__btn:nth-child\(2\) \{ transition-delay: calc\(80ms\*var\(--ms,1\)\); \}/)
  assert.match(css, /\.cfs__acts\.is-on \.cfs__btn:nth-child\(3\) \{ transition-delay: calc\(160ms\*var\(--ms,1\)\); \}/)
  assert.match(css, /\.cf--reduced \.cfs__top, \.cf--reduced \.cfs__wrap, \.cf--reduced \.cfs__acts \.cfs__btn:nth-child\(n\) \{ transform: none; transition: opacity calc\(\.3s\*var\(--ms,1\)\); transition-delay: 0s; \}/)
  assert.doesNotMatch(css, /@keyframes/)
})

test('到场:900ms(×慢放)处一轻一中两下震动,对原型 vibrate([10, 40, 20]);减动效不震', () => {
  const js = read('index.js')
  assert.match(js, /if \(!this\.data\.reducedMotion\) \{\s*this\._at\(\(\) => wx\.vibrateShort\(\{ type: 'light' \}\), msScaled\(900\)\);\s*this\._at\(\(\) => wx\.vibrateShort\(\{ type: 'medium' \}\), msScaled\(950\)\);/)
})
