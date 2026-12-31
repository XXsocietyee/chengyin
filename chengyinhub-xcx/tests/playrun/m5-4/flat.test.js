'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { stage } = require('../../../pages/playrun/components/q-kit/stage.js')
const { open } = require('../../../pages/playrun/components/q-image/engine/run.js')
const ahead = require('../../../pages/playrun/components/q-image/engine/ahead.js')
const tick = () => new Promise(resolve => setImmediate(resolve))

// 主画布只认自己创建的图片，跨画布贴图不抛错、也没有像素。
function screen(t, look, fail = () => false, offscreen = true) {
  const visible = new Map(), requests = [], cards = [], loaded = [], strokes = []
  let frame, late, closed
  function canvas(main) {
    const ctx = new Proxy({
      globalAlpha: 1,
      drawImage(img, ...box) { if (main && img.owner === this && img.src) visible.set(img.src, box) },
      fillText(text) { if (main) cards.push(text) },
      stroke() { strokes.push(this.strokeStyle) },
    }, { get: (o, k) => k in o ? o[k] : () => {} })
    return { getContext: () => ctx, createImage() {
      return { owner: ctx, width: 640, height: 480,
        set src(url) {
          this.url = url
          if (!url) return
          if (main) requests.push(this)
          const bad = main && fail(url, requests.length)
          if (bad !== 'hold') queueMicrotask(() => bad ? this.onerror() : this.onload())
        },
        get src() { return this.url },
      }
    } }
  }
  const was = global.wx
  global.wx = offscreen ? { createOffscreenCanvas: () => canvas(false) } : {}
  const st = stage(canvas(true), { w: 390, h: 600 })
  const clock = { now: () => 0, kick(f) { frame = f }, after(sec, f) { late = f } }
  const options = ['a', 'b', 'c'].map(img => ({ img, alt: img }))
  ahead.want(['a'])
  const r = open({ st, clock, W: 390, H: 600, look, dice: true, options, seed: 0, loaded: d => loaded.push(d), feel() {}, step() {}, answer() {} })
  const close = () => { if (!closed) { closed = true; r.free(); st.free() } }
  t.after(() => { close(); ahead.stop(); global.wx = was })
  return { requests, visible, cards, loaded, close, late, strokes, model: r.m, paint() { visible.clear(); frame(.03, .3) } }
}

for (const look of ['stardust', 'paper', 'survival', 'cyber']) test(look + ' 二维：预取过也由本画布画三张，首取失败重试，重绘仍有图', async t => {
  const s = screen(t, look, (url, n) => n === 2)
  await tick()
  for (let i = 0; i < 2; i++) {
    s.paint()
    assert.deepEqual([...s.visible.keys()], ['a', 'b', 'c'])
    assert.ok([...s.visible.values()].every(box => box.length === 8))
  }
  assert.equal(s.requests.length, 4)
  assert.equal(s.requests[3].src, 'b')
  s.model.choose(1)
  s.paint()
  assert.ok(s.strokes.length)
  for (const color of s.strokes) assert.match(color, /^#[0-9a-f]{6}$/i)
  s.close()
  assert.ok(s.requests.every(im => im.src === ''))
})

test('二维没有离屏画布：一张连败两次画文字，另一张迟回只换自己，位置不动', async t => {
  const s = screen(t, 'paper', url => url === 'a' ? true : url === 'b' ? 'hold' : false, false)
  await tick()
  s.late()
  s.paint()
  assert.equal(s.requests.length, 4)
  assert.ok(s.cards.includes('a'))
  assert.deepEqual([...s.visible.keys()], ['c'])
  s.requests[1].onload()
  await tick()
  s.paint()
  assert.deepEqual([...s.visible.keys()], ['b', 'c'])
  assert.deepEqual(s.loaded[1].R, s.loaded[0].R)
})

test('二维：离开题目后失败不重试，不再回填', async t => {
  const s = screen(t, 'cyber', () => true)
  s.close()
  await tick()
  assert.equal(s.requests.length, 3)
  assert.equal(s.loaded.length, 0)
})

test('二维：成品图从本画布按像素裁出，不借离屏画布', async t => {
  const was = global.wx
  t.after(() => { global.wx = was })
  const { openFlat } = require('../../../pages/playrun/components/q-image/engine/draw.js')
  const canvas = { width: 780, height: 1200 }
  const ctx = { save() {}, restore() {}, setTransform() {}, fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }) }
  let request
  global.wx = { canvasToTempFilePath(o) { request = o; o.success({ tempFilePath: 'result.png' }) } }
  const pen = openFlat({ canvas, ctx, dpr: 2 }, 'paper', 'default', 40, true)
  assert.equal(await pen.shot(null, { x: 10, y: -5, w: 120, h: 100 }), 'result.png')
  assert.equal(request.canvas, canvas)
  assert.deepEqual([request.x, request.y, request.width, request.height], [20, 70, 240, 200])
})
