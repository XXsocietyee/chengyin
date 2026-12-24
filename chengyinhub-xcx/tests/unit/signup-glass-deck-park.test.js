'use strict'
// 票夹停在哪都要收到最近那张：第二根手指、系统打断、切后台回来都不许停在两张中间。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { GlassDeck } = require('../../subpackageMember/signup/glass-deck.js')

function make(n) {
  const clock = { t: 0 }, frames = []
  const gl = new Proxy({}, { get: (_, k) => (k === 'getShaderParameter' || k === 'getProgramParameter' ? () => true : k === 'checkFramebufferStatus' ? () => 3 : k === 'FRAMEBUFFER_COMPLETE' ? 3 : /^[A-Z_0-9]+$/.test(String(k)) ? 0 : () => ({})) })
  const ctx = new Proxy({ measureText: (t) => ({ width: String(t).length * 10 }), getImageData: () => ({ data: new Uint8ClampedArray(4) }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true })
  const deck = new GlassDeck({ gl, width: 375, height: 812, dpr: 2, card: { x: 43, y: 200, w: 288, h: 432, r: 27 }, gap: 12, loadImage: (s, cb) => cb(null), makeCanvas: () => ({ getContext: () => ctx }), requestFrame: (f) => frames.push(f), now: () => clock.t })
  deck.setCards(Array.from({ length: n }, (_, i) => ({ wKey: 'k' + i, wTitle: '票' })), 0)
  const run = (ms) => { const end = clock.t + ms; while (clock.t < end) { clock.t += 16; frames.splice(0).forEach((f) => f()) } }
  run(100)
  const pull = (dx) => { deck.touchStart(200, 400, clock.t); for (let i = 1; i <= 8; i += 1) { clock.t += 16; deck.touchMove(200 + dx * i / 8, 400, clock.t); frames.splice(0).forEach((f) => f()) } }
  return { deck, clock, frames, run, pull }
}
const parked = (h, at) => { assert.equal(h.deck.scroll, at); assert.equal(h.deck.target, at) }

test('拖着时又落下一指、没挪就松开（或被取消）：0.3 秒里收到最近那张', () => {
  for (const cancelled of [false, true]) {
    const h = make(4)
    h.pull(-100)
    h.deck.touchStart(200, 400, h.clock.t)
    h.deck.touchEnd(200, 400, h.clock.t + 40, cancelled)
    h.run(300)
    parked(h, 0)
  }
})
test('多指：当场收掉这次拖动，之后的挪动不认', () => {
  const h = make(4)
  h.pull(-220)
  h.deck.interrupt()
  assert.equal(h.deck.touchMove(20, 400, h.clock.t), false)
  h.run(300)
  parked(h, 1)
})
test('拖过头时被系统取消：0.3 秒里回到头一张', () => {
  const h = make(4)
  h.pull(150)
  h.deck.touchEnd(350, 400, h.clock.t, true)
  h.run(300)
  parked(h, 0)
})
test('接住正在走的卡、原地松手：0.3 秒里停好', () => {
  const h = make(4)
  h.deck.go(1); h.run(60)
  h.deck.touchStart(200, 400, h.clock.t); h.deck.touchEnd(200, 400, h.clock.t + 30, false)
  h.run(300)
  parked(h, Math.round(h.deck.scroll))
})
test('切后台时手没抬、那一帧也丢了：回来照样收好，停好就不再要帧', () => {
  const h = make(4)
  h.pull(-220)
  h.deck.interrupt()
  h.frames.length = 0   // 后台把要过的帧丢掉
  h.run(1000)
  h.deck.resume()
  h.run(300)
  parked(h, 1)
  h.run(2000)
  assert.equal(h.frames.length, 0)
})
test('页面接线：多指和切后台都叫收，回来叫接着画', () => {
  const js = fs.readFileSync(path.join(__dirname, '../../subpackageMember/signup/index.js'), 'utf8')
  assert.match(js, /onGlassStart\(e\) \{[^\n]*e\.touches\.length > 1[^\n]*this\._glass\.interrupt\(\)/)
  assert.match(js, /onHide\(\) \{[\s\S]{0,200}this\._glass\.interrupt\(\)/)
  assert.match(js, /onShow\(\) \{[\s\S]{0,120}this\._glass\.resume\(\)/)
})
