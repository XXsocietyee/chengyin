'use strict'
// 业主 2026-12-13:票夹改玻璃卡带(参考 rit3zh/expo-glass-carousel)。glass-deck.js 的运动与点按在 Node 里用假 WebGL 驱动:
// 拖过 / 甩过翻一张、换票只回调一次、点居中卡 / 两侧的落点、翻面时不能拖、两行小字拆法、页面在没有离屏画布时留在 WXML 卡带。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const { GlassDeck, subLines } = require('../../subpackageMember/signup/glass-deck.js')

function fakeGl() {
  const consts = { COMPILE_STATUS: 1, LINK_STATUS: 2, FRAMEBUFFER_COMPLETE: 3 }
  return new Proxy({}, {
    get(_, k) {
      if (k in consts) return consts[k]
      if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => true
      if (k === 'checkFramebufferStatus') return () => 3
      if (typeof k === 'string' && /^[A-Z_0-9]+$/.test(k)) return 0
      return () => ({})
    }
  })
}
function fakeCanvas(w, h) {
  const ctx = new Proxy({ measureText: (t) => ({ width: String(t).length * 10 }), getImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }) }, {
    get(o, k) { return k in o ? o[k] : () => {} }, set() { return true }
  })
  return { width: w, height: h, getContext: () => ctx }
}
function makeDeck(n) {
  const clock = { t: 0 }, frames = [], seen = [], taps = [], bgs = []
  const deck = new GlassDeck({
    gl: fakeGl(), width: 375, height: 812, dpr: 2,
    card: { x: 43, y: 200, w: 288, h: 432, r: 27 }, gap: 12,
    loadImage: (src, cb) => cb(null), makeCanvas: fakeCanvas,
    requestFrame: (fn) => frames.push(fn), now: () => clock.t,
    onIndex: (i) => seen.push(i), onTap: (w) => taps.push(w), onBg: (lo, hi, mix) => bgs.push([lo, hi, mix])
  })
  const list = Array.from({ length: n }, (_, i) => ({ wKey: 'k' + i, wTitle: '票 ' + i, wSub: '城市定向 · 剩 3 天', wImg: '' }))
  deck.setCards(list, 0)
  const run = (ms) => { const end = clock.t + ms; while (clock.t < end) { clock.t += 16; const f = frames.splice(0); f.forEach((fn) => fn()) } }
  return { deck, clock, seen, taps, bgs, run }
}
function drag(h, dx, ms) {
  const { deck, clock } = h
  deck.touchStart(200, 400, clock.t)
  const steps = Math.max(2, Math.round(ms / 16))
  for (let i = 1; i <= steps; i++) { clock.t += 16; deck.touchMove(200 + dx * i / steps, 400, clock.t); h.run(0) }
  deck.touchEnd(200 + dx, 400, clock.t, false)
}

test('慢拖过半张翻到下一张,换票只回调一次', () => {
  const h = makeDeck(3)
  drag(h, -180, 600)
  h.run(1500)
  assert.equal(h.deck.index, 1)
  assert.deepEqual(h.seen, [1])
})

test('快甩一小段也翻一张,但一次最多一张', () => {
  const h = makeDeck(5)
  drag(h, -60, 60)
  h.run(1500)
  assert.equal(h.deck.index, 1)
  const h2 = makeDeck(5)
  drag(h2, -700, 80)
  h2.run(1500)
  assert.equal(h2.deck.index, 1)
})

test('拖一点就松手弹回原票', () => {
  const h = makeDeck(3)
  drag(h, -40, 600)
  h.run(1500)
  assert.equal(h.deck.index, 0)
  assert.deepEqual(h.seen, [])
})

test('三张以上首尾相接,两张不接、到头阻尼弹回', () => {
  const h = makeDeck(3)
  drag(h, 180, 600)
  h.run(1500)
  assert.equal(h.deck.index, 2)
  const h2 = makeDeck(2)
  drag(h2, 180, 600)
  h2.run(1500)
  assert.equal(h2.deck.index, 0)
})

test('点居中卡交给页面翻面;点两侧露出的卡换过去', () => {
  const h = makeDeck(3)
  h.deck.touchStart(180, 400, 0); h.deck.touchEnd(181, 401, 80, false)
  assert.deepEqual(h.taps, ['center'])
  h.deck.touchStart(360, 400, 200); h.deck.touchEnd(360, 400, 260, false)
  h.run(1500)
  assert.equal(h.deck.index, 1)
})

test('翻到背面时左右拖不动', () => {
  const h = makeDeck(3)
  h.deck.setFlipped(true, false)
  drag(h, -200, 400)
  h.run(1000)
  assert.equal(h.deck.index, 0)
})

test('背景跟着拖动在两张封面之间渐变,落定后只剩一张', () => {
  const h = makeDeck(3)
  h.deck.touchStart(300, 400, h.clock.t)
  for (let i = 1; i <= 8; i++) { h.clock.t += 16; h.deck.touchMove(300 - i * 20, 400, h.clock.t); h.run(16) }
  const mid = h.bgs[h.bgs.length - 1]
  assert.equal(mid[0], 0); assert.equal(mid[1], 1)
  assert.ok(mid[2] > 0.2 && mid[2] < 0.8, 'mid-drag mix ' + mid[2])
  assert.ok(h.bgs.length < 12, 'throttled: ' + h.bgs.length)
  h.deck.touchEnd(140, 400, h.clock.t + 200, false)
  h.run(1500)
  assert.deepEqual(h.bgs[h.bgs.length - 1], [1, 1, 0])
})

test('卡面两行小字在第一个「 · 」处拆开', () => {
  assert.deepEqual(subLines('城市定向 · 剩 12 天'), ['城市定向', '剩 12 天'])
  assert.deepEqual(subLines('12月20日 19:00 · 多伦路 · 已核销 1/3 家'), ['12月20日 19:00', '多伦路 · 已核销 1/3 家'])
  assert.deepEqual(subLines('场次'), ['场次', ''])
})

test('页面:减动效或没有离屏画布时不挂 WebGL 画布,WXML 卡带照旧', () => {
  const js = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.wxml'), 'utf8')
  assert.match(js, /if \(this\.data\.reduced\) \{ this\._glassDown\(\); return; \}/)
  assert.match(js, /typeof wx\.createOffscreenCanvas !== 'function'/)
  assert.match(wxml, /<canvas wx:if="\{\{glassWant\}\}" type="webgl" id="gdeck"/)
  // 2026-12-14:画布在等封面读完的那 1.5 秒里也不露 WXML 卡带(它的倒影在 iOS 上丢圆角,看着像闪一下)
  assert.match(wxml, /<view class="deck [^"]*" wx:if="\{\{!glassWant\}\}"/)
})
