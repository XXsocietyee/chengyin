'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createBook } = require('./book.js')
const { phone, mount, NAME, RUN } = require('./parts.js')
const { rest } = require('./allow.js')
const { stage } = require('../../../pages/playrun/components/q-kit/stage.js')
const { openGl } = require('../../../pages/playrun/components/q-image/engine/draw.js')
const ahead = require('../../../pages/playrun/components/q-image/engine/ahead.js')
const boot = require('../../../pages/play/utils/play-boot.js')
const story = require('../../../pages/playrun/story/quiz.js')
const main = require('../../../pages/play/utils/play-quiz.js')

const { KITS, clone } = require('../m5-0/kits.js')
const contract = require('../../../pages/playrun/components/q-shell/contract.js')
const tick = () => new Promise(resolve => setImmediate(resolve))
phone(createBook())
for (const kind of ['image', 'choice', 'match', 'sorting', 'spell', 'story']) {
  test(kind + ' 换色仍能画，先收题面再拆组件也还 GL', async () => {
    const b = createBook()
    wx.createOffscreenCanvas = o => b.canvas(o)
    const kit = clone(KITS[kind].kit), data = contract.question(kit, 'paper')
    const area = { w: 390, h: 844, top: 200, bottom: 700, dpr: 3 }
    const c = mount(b, RUN + NAME[kind] + '/index', { show: true, data, look: 'paper', area, receipt: contract.receipt(kit, data) })
    try {
      await tick(); await tick()
      assert.ok(b.left().some(x => x.startsWith('WebGL')))
      const gl = c._canvasNode.getContext('webgl')
      c.setData({ pal: 'red' })
      await tick(); await tick()
      assert.ok(gl && !gl.isContextLost(), '换色须复用同一画笔')
      c.setData({ show: false })
    } finally { c.gone() }
    await tick()
    assert.deepEqual(b.used, [])
    assert.deepEqual(rest(b.left()), [])
  })
}

test('没有主动丢上下文扩展，第三次上传失败也删掉已分配的纹理、程序和缓冲', () => {
  const b = createBook(), canvas = b.canvas({ type: 'webgl' })
  const raw = canvas.getContext('webgl')
  let uploads = 0
  const gl = new Proxy(raw, { get(o, k) {
    if (k === 'getExtension') return () => null
    if (k === 'texImage2D') return (...a) => {
      if (++uploads === 3) throw new Error('upload')
      o.texImage2D(...a)
    }
    return o[k]
  } })
  canvas.getContext = () => gl
  const st = stage(canvas, { type: 'webgl', w: 320, h: 480 })
  assert.throws(() => openGl(st, 'paper', 'default', 0, 0, true), /upload/)
  st.free(true)
  assert.deepEqual(b.left().filter(s => !s.startsWith('WebGL')), [])
})

function net(t) {
  const images = []
  t.mock.method(wx, 'createOffscreenCanvas', () => ({ createImage() { const im = {}; images.push(im); return im } }))
  t.after(() => ahead.stop())
  return () => images.map(i => i.src).filter(Boolean)
}
test('换站撤下未接手的旧预取，重叠地址沿用，已交给题的仍归题', async t => {
  const live = net(t)
  ahead.want(['a', 'b', 'c', 'd'])
  const a = ahead.take('a')
  ahead.want(['b', 'e'])
  await tick()
  assert.deepEqual(live(), ['a', 'b', 'e'])
  ahead.stop()
  assert.deepEqual(live(), ['a'])
  a.quit()
  assert.deepEqual(live(), [])
})

function page() {
  return { ...main.methods(), ...story.methods({ untilLeft: boot.untilLeft, passed: () => false }), data: { dice: { on: true, scene: 'story' }, chapterFull: true }, _clearDiceReview() {} }
}
test('旧页退场后收到题目不重启预取，旧页卸载不清新页的图', t => {
  const live = net(t), p = page(), next = page()
  const pics = (v, id) => v._quizPics(null, { options: [1, 2].map(i => ({ img: id + i })) })
  pics(p, 'a')
  boot.left(p)
  pics(next, 'b')
  p._quizFree()
  pics(p, 'c')
  assert.deepEqual(live(), ['b1', 'b2'])
})
test('退页清掉正文追滚和测量保护钟，原生回调迟到也不写旧页', t => {
  const p = page(), ids = new Set()
  t.mock.method(global, 'setTimeout', f => { ids.add(f); return f })
  t.mock.method(global, 'clearTimeout', f => ids.delete(f))
  let reply, calls = 0
  p.createSelectorQuery = () => ({ select() { return this }, fields() { return this }, exec(f) { reply = f } })
  p._quizLed = { at: 1 }
  p._dice = { touched: () => 0 }
  p._quizAhead = () => ({})
  p._quizAheadAt = (_, cb) => cb(null)
  p._quizLead()
  p._quizRects([], () => calls++)
  assert.equal(ids.size, 2)
  boot.left(p)
  p._quizFree()
  reply([])
  assert.deepEqual([ids.size, calls], [0, 0])
})

test('成品图读回失败，临时离屏画布也要归还', () => {
  const b = createBook()
  wx.createOffscreenCanvas = o => b.canvas(o)
  const st = { dpr: 2, canvas: { width: 640, height: 800 }, gl: { readPixels() { throw new Error('read') } } }
  const { shot } = require('../../../pages/playrun/components/q-kit/shot.js')
  assert.throws(() => shot(st, { x: 0, y: 0, w: 300, h: 350 }), /read/)
  assert.deepEqual(b.left(), [])
})

test('已交给题的预取还在路上，停预取不能吞掉下载结果', async t => {
  const img = {}
  t.mock.method(wx, 'createOffscreenCanvas', () => ({ createImage: () => img }))
  ahead.want(['a'])
  const a = ahead.take('a')
  ahead.stop()
  img.onload()
  assert.equal(await a, img)
  a.quit()
  assert.equal(img.src, '')
})

test('同页关掉掷骰玩法，不等页面卸载就停掉预取', t => {
  const live = net(t), p = page()
  const dice = require('../../../pages/play/utils/dice-run.js').methods()
  Object.assign(p, dice, { _plainStop() {}, _dicePanels() {}, _orderDone() {}, _quizMove() {}, setData(d) { Object.assign(this.data, d) } })
  p._quizPics(null, { options: [{ img: 'a' }, { img: 'b' }] })
  assert.equal(live().length, 2)
  p._diceOff()
  assert.deepEqual(live(), [])
})
