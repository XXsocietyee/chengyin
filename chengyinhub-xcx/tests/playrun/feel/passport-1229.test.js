'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')
const { createBook } = require('../../../subpackagePass/run-passport/book')
const { createFilm } = require('../../../subpackagePass/run-passport/film')
const kit = require('../../../subpackagePass/run-passport/kit')
const times = require('../../../subpackagePass/run-passport/times')

// 走护照实际绑定和两种翻页逻辑，只省掉纹理绘制和声音。
async function passport(t, look, reduced, scene) {
  const env = createEnv({ root: path.resolve(__dirname, '../../..') })
  const c = env.make('subpackagePass/run-passport/index', {})
  const Z = kit.measure(390, 844), F = kit.fit(Z, kit.FOOT)
  const mid = 422 + F.open[1]
  let raf, now = 0, exits = 0
  const clock = { now: () => now, raf(f) { raf = f; return 1 }, caf() { raf = null }, wait: async () => true }
  const job = { gone: true, seen: true, still: reduced, clock }
  if (scene) {
    const book = { Z, F, sheets: 1, ms: times.long(look, reduced), scene() {}, shot() {}, pace() {}, load: async () => {}, drop() {} }
    job.film = createFilm({ book, clock, still: reduced, stiff: look === 'cyber', seen: true, open: true, on: {
      frame() {}, button() {}, title() {}, wallet() {}, feel() {}, time() {}, done() { exits++ }
    } })
    job.film.run()
  } else {
    job.flat = true
    job.box = { top: 0, mid, ph: 300 }
    job.sound = { play() {} }
    job.book = createBook(8, 1)
    c.self._lay = (job, done) => done()
  }
  c.self._job = job
  t.after(() => { c.self._job = null; c.destroy() })
  c.self.setData({ look, on: true, seen: true, ready: true, scene, reduced, box: job.box || {} })
  const advance = async ms => {
    for (let i = 0; i < ms; i += 16) {
      now += 16
      if (raf) { const f = raf; raf = null; f() }
      await env.clock.wait(16)
    }
  }
  await advance(1000)
  const fire = (type, x, y = 90) => {
    const layer = c.find(n => n.at.catchtouchstart === 'onDown')[0]
    assert.ok(c.fire(layer, 'touch' + type, { x, y: mid + y }))
  }
  const book = scene ? job.film.hand : job.book
  assert.equal(book.at, 1)
  return { c, book, advance, fire, exits: () => exits }
}

for (const scene of [false, true]) for (const reduced of [false, true]) {
  test('护照横向松手不算轻点，下一次仍可翻页，整屏 ' + scene + ' 减弱动态 ' + reduced, async t => {
    const { book, fire, advance, c } = await passport(t, 'paper', reduced, scene)
    for (const jitter of [0, 3]) {
      fire('start', 60)
      if (jitter) fire('move', 60 + jitter)
      fire('end', 250)
      await advance(1000)
      assert.equal(book.at, 1, '抬起才报横移，不能翻页')
      assert.equal(c.events.length, 0, '不能触发点击反馈或退出')
    }
    fire('start', 160)
    fire('end', 163)
    await advance(1100)
    assert.equal(book.at, 2, '轻点下半页正常前进')
    fire('start', 160, -90)
    fire('end', 160, -90)
    await advance(1100)
    assert.equal(book.at, 1, '轻点上半页正常返回')
  })
}

for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const reduced of [false, true]) {
  test(look + ' 护照快反向、长按、连点与返回，减弱动态 ' + reduced, async t => {
    const { c, book, advance, fire, exits } = await passport(t, look, reduced, true)
    const tap = y => { fire('start', 165, y); fire('end', 165, y) }
    const settled = async () => {
      await advance(2000)
      assert.ok(book.still && !book.held && !book.owed)
      assert.equal(exits(), 0, '翻页不能关掉护照')
    }
    // 正常收到 move 的横划保留原有翻页语义。
    fire('start', 255)
    fire('move', 110)
    fire('end', 110)
    await settled()
    assert.equal(book.at, 2)
    tap(-90)
    await advance(96)
    fire('start', 165, 90)
    fire('move', 165, 40)
    await advance(32)
    fire('move', 165, -90)
    fire('end', 165, -90)
    await settled()
    assert.equal(book.at, 2, '反向后停在下一页')
    fire('start', 160, -90)
    await advance(1600)
    assert.ok(book.held)
    fire('end', 160, -90)
    await settled()
    assert.equal(book.at, 1)
    tap(90)
    await advance(64)
    tap(90)
    await settled()
    assert.equal(book.at, 2)
    const back = c.find(n => n.at.catchtap === 'onAct' && n.at['data-type'] === 'back')[0]
    assert.ok(back)
    c.tap(back)
    c.tap(back)
    await advance(3500)
    assert.equal(exits(), 1, '返回只收尾一次')
  })
}

test('减弱动态平页：同处连点只前进一页，反向轻点立即后退', async t => {
  const { fire, book, advance } = await passport(t, 'cyber', true, false)
  const tap = async y => { fire('start', 168, y); fire('end', 168, y); await advance(64) }
  await tap(90)
  await tap(90)
  assert.equal(book.at, 2)
  await tap(-90)
  assert.equal(book.at, 1)
  await tap(90)
  assert.equal(book.at, 2)
  await advance(800)
  await tap(90)
  assert.equal(book.at, 3)
})
