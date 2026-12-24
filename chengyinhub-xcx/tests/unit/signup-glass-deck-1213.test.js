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

// 2026-12-14 业主「线上还是有点卡」:封面没到时不空转 60 帧;同一张封面只读一次;视野外的卡面字停下来再画;背景同图不过桥
function lagDeck(n, img) {
  const clock = { t: 0 }, frames = [], loads = [], canvases = []
  const deck = new GlassDeck({
    gl: fakeGl(), width: 375, height: 812, dpr: 2,
    card: { x: 43, y: 200, w: 288, h: 432, r: 27 }, gap: 12,
    loadImage: (src, cb) => loads.push({ src, cb }),
    makeCanvas: (w, h) => { canvases.push([w, h]); return fakeCanvas(w, h) },
    requestFrame: (fn) => frames.push(fn), now: () => clock.t
  })
  deck.setCards(Array.from({ length: n }, (_, i) => ({ wKey: 'k' + i, wTitle: '票 ' + i, wSub: '城市定向 · 剩 3 天', wImg: img(i) })), 0)
  const step = () => { clock.t += 16; frames.splice(0).forEach((fn) => fn()) }
  return { deck, frames, loads, canvases, step }
}

test('封面还在路上:画完一帧就停,不按帧空转;图到了再画一帧', () => {
  const h = lagDeck(3, (i) => 'https://x/c' + i + '.jpg')
  for (let i = 0; i < 20; i++) h.step()
  assert.equal(h.deck.pending, 3)
  assert.equal(h.frames.length, 0, 'idle while covers load')
  h.loads[0].cb({ width: 586, height: 820 })
  assert.equal(h.frames.length, 1)
})

test('多张票同一张封面:只读一次,换掉的封面释放', () => {
  const h = lagDeck(16, () => 'https://x/rk-107.jpg')
  assert.equal(h.loads.length, 1)
  assert.equal(Object.keys(h.deck.imgs).length, 1)
  h.deck.setCards([{ wKey: 'k0', wTitle: '票 0', wSub: '', wImg: 'https://x/other.jpg' }], 0)
  assert.deepEqual(Object.keys(h.deck.imgs), ['https://x/other.jpg'])
})

test('卡面字:进页只画看得见的几张,其余停下来后一帧一张补齐;拖动时让路', () => {
  const h = lagDeck(16, () => '')
  assert.equal(h.canvases.length, 0, 'setCards draws nothing up front')
  h.step()
  const first = h.canvases.length
  assert.ok(first > 0 && first <= 5, 'visible only: ' + first)
  h.deck.touchStart(200, 400, 16)
  for (let i = 0; i < 5; i++) h.step()
  assert.equal(h.canvases.length, first, 'no warm-up during a touch')
  h.deck.touchEnd(200, 400, 120, false)
  for (let i = 0; i < 40; i++) h.step()
  assert.equal(h.canvases.length, 16)
  assert.equal(h.frames.length, 0)
})

test('页面:背景两层同一封面或比例没变时不 setData', () => {
  const js = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8')
  const body = js.slice(js.indexOf('  _glassBg(lo, hi, mix) {'), js.indexOf('  _glassReveal() {'))
  const calls = []
  const page = { data: { ticketList: [{ wImg: 'a' }, { wImg: 'a' }, { wImg: 'b' }], gbgA: '', gbgB: '', gbgMix: 0 }, setData(p) { calls.push(p); Object.assign(this.data, p) } }
  const fn = new Function('return {' + body + '}')()._glassBg
  fn.call(page, 0, 1, 0.3); fn.call(page, 0, 1, 0.5); fn.call(page, 0, 1, 0.9)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0], { gbgA: 'a', gbgB: 'a', gbgMix: 0 })
  fn.call(page, 1, 2, 0.4); fn.call(page, 1, 2, 0.4)
  assert.equal(calls.length, 2)
})

// 组长字条 11:30：票变少了，停着的那一格不能留在屏外
const few = (n) => Array.from({ length: n }, (_, i) => ({ wKey: 'k' + i, wTitle: '票 ' + i, wSub: '', wImg: '' }))
const on = (h, n, why) => { const { deck } = h; assert.ok(Math.abs(deck.scroll - deck.index) < 0.01 && deck.target === deck.index && deck.index >= 0 && deck.index < n, why + ' ' + [deck.scroll, deck.target, deck.index]) }
test('票变少：2 张停在第 2 张变 1 张，3 张停在第 3 张变 1 张、2 张，都回到屏中间', () => {
  for (const [from, at, to] of [[2, 1, 1], [3, 2, 1], [3, 2, 2]]) for (const turns of from === 3 ? [0, 3, -3] : [0]) {
    const h = makeDeck(from); h.deck.jump(at + turns); h.run(200); h.deck.setCards(few(to), Math.min(at, to - 1)); h.run(1200); on(h, to, [from, at, to, turns].join())
  }
})
test('正在拖的时候票变少：停下来还在屏中间；没变少的刷新不打断拖过头的那一下', () => {
  const h = makeDeck(2); h.deck.jump(1); h.run(100); h.deck.touchStart(200, 400, h.clock.t); for (let i = 1; i <= 5; i++) { h.clock.t += 16; h.deck.touchMove(200 - i * 20, 400, h.clock.t); h.run(0) }
  h.deck.setCards(few(1), 0); h.run(100); h.deck.touchEnd(80, 400, h.clock.t, false); h.run(1500); on(h, 1, '拖着变少')
  const k = makeDeck(2); k.deck.touchStart(200, 400, k.clock.t); for (let i = 1; i <= 12; i++) { k.clock.t += 16; k.deck.touchMove(200 + i * 25, 400, k.clock.t); k.run(0) }
  const was = k.deck.scroll; assert.ok(was < 0); k.deck.setCards(few(2), 0); assert.equal(k.deck.scroll, was); assert.ok(k.deck.drag)
})
// 字条 112：走开的时候松手没收到、画下一格的回调也没来，回来卡停在两张中间，十几秒不动
test('走开再回来：手指按着、滑到一半、画布那一格没回话，都停回正中；停着的一动不动', () => {
  for (const how of ['按着', '滑着']) for (const lost of [false, true]) {
    const h = makeDeck(3); h.deck.touchStart(200, 400, h.clock.t); for (let i = 1; i <= 6; i++) { h.clock.t += 16; h.deck.touchMove(200 - i * 15, 400, h.clock.t); h.run(0) }
    if (how === '滑着') { h.deck.touchEnd(110, 400, h.clock.t, false); h.run(32) }
    if (lost) { h.deck.kick(); h.deck.o.requestFrame = (f) => { h.back = f }; h.run(16); h.deck.kick() }
    const more = []; if (lost) h.deck.o.requestFrame = (f) => more.push(f)
    h.deck.settle(); if (lost) { while (more.length) { h.clock.t += 16; more.shift()() } } else h.run(1500)
    on(h, 3, how + lost)
  }
  const s = makeDeck(3); s.run(3000); const was = [s.deck.scroll, s.deck.target, s.deck.index]; s.deck.settle(); assert.deepEqual([s.deck.scroll, s.deck.target, s.deck.index], was)
  assert.match(fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8'), /onShow\(\) \{[\s\S]{0,600}this\._glass\.settle\(\)/)
})
// 字条 13:20 第 3 条：有一张票 6 秒了还是灰板——封面那一次没取到，后来再也没人去取
test('封面没取到：隔 1、3、8 秒自己再取，取到了淡进来；一直取不到就停，不无限地取', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const h = makeDeck(2), asks = []; let ok = false; h.deck.attachImage = (r) => { r.hasImg = true }
  h.deck.o.loadImage = (src, cb) => { asks.push(src); cb(ok ? { width: 4, height: 6 } : null) }; h.deck.setCards([{ wKey: 'x', wTitle: '甲', wImg: 'x.jpg' }], 0); assert.equal(asks.length, 1); assert.equal(h.deck.pending, 0, '别的票不为它等')
  t.mock.timers.tick(1000); assert.equal(asks.length, 2); ok = true; t.mock.timers.tick(3000); assert.equal(asks.length, 3); assert.equal(h.deck.imgs['x.jpg'].hasImg, true); assert.ok(h.deck.imgs['x.jpg'].from >= 0); h.run(600); assert.ok(!h.deck.imgs['x.jpg'].from, '淡完了，和一开始就有的一样'); t.mock.timers.tick(20000); assert.equal(asks.length, 3)
  ok = false; h.deck.setCards([{ wKey: 'y', wTitle: '乙', wImg: 'y.jpg' }], 0); t.mock.timers.tick(1000); t.mock.timers.tick(3000); t.mock.timers.tick(8000); t.mock.timers.tick(60000); assert.equal(asks.filter((s) => s === 'y.jpg').length, 4)
})
