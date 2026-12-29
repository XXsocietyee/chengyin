'use strict'
// 同一个顶栏，有时第一次量框没有回，第二次才量到。两种亮度要分别复用。
const test = require('node:test')
const assert = require('node:assert/strict')
const { createAir } = require('../../../pages/playrun/story/air.js')
const { createBank } = require('../../../pages/playrun/story/bank.js')
const world = require('../../../pages/play/utils/proto-world.js')
const { createBook } = require('./book.js')
const RT = require('../m7-a/runtime.js')

test('雷暴进出 36 次，量框早晚交错，只做两张闪电，退出归还画布和样式', async t => {
  const before = global.wx, component = global.Component
  let def
  global.Component = d => { def = d }
  require('../../../pages/playrun/components/story-air/index.js')
  global.Component = component
  const bank = createBank(3), book = createBook(), files = new Set(), cvs = [], bindings = new Set()
  const look = { style: 'SURVIVAL', dice: true }, ink = [228, 231, 233]
  let exports = 0, serial = 0
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  t.after(() => { global.wx = before })
  global.wx = {
    worklet: { ...RT.worklet(), Easing: { linear: x => x }, sequence: (...a) => a.at(-1) },
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas(o) {
      assert.equal(o.type, '2d')
      const c = book.canvas(o)
      cvs.push(c)
      return c
    },
    canvasToTempFilePath(o) {
      const tempFilePath = 'wxfile://tmp/layer-' + ++exports
      files.add(tempFilePath)
      o.success({ tempFilePath })
    },
    getFileSystemManager: () => ({ access(o) { files.has(o.path) ? o.success() : o.fail() } }),
  }
  async function visit(late) {
    const replies = []
    const c = RT.make(def, { renderer: 'skyline', host: {
      applyAnimatedStyle(sel, up, opts, reply) {
        const styleId = ++serial
        bindings.add(styleId)
        const done = () => reply({ styleId })
        if (late) replies.push(done)
        else done()
      },
      clearAnimatedStyle(sel, ids) { ids.forEach(id => bindings.delete(id)) },
    } })
    const page = { data: { dice: { on: true } }, _diceSet({ air }) {
      this.data.dice.air = air
      c.data.air = air
      def.lifetimes.attached.call(c)
    } }
    const a = createAir({ page, world, bank })
    a.sync('storm', look, 'storm', ink)
    for (let i = 0; i < 90; i++) {
      if (i === (late ? 16 : 2)) a.ends({ top: 150, bottom: 0 })
      t.mock.timers.tick(50)
      await new Promise(resolve => setImmediate(resolve))
    }
    const air = page.data.dice.air
    assert.ok(c.data.list.find(x => x.k === 'flash').css.includes(air.flash.u))
    assert.ok(bindings.size >= 2)
    a.free()
    c.detach()
    replies.reverse().forEach(done => done())
    assert.equal(bindings.size, 0)
    assert.ok(cvs.every(cv => cv.width === 0 && cv.height === 0))
    return air
  }
  const early = await visit(false), late = await visit(true), n = cvs.length
  assert.notEqual(early.flash.u, late.flash.u)
  assert.deepEqual([early.bg, early.near.u, early.far.u], [late.bg, late.near.u, late.far.u])
  for (let i = 2; i < 36; i++) assert.deepEqual(await visit(!!(i % 2)), i % 2 ? late : early)
  assert.equal(exports, 5)
  assert.equal(cvs.length, n)
  files.delete(late.flash.u)
  const restored = await visit(true)
  assert.notEqual(restored.flash.u, late.flash.u)
  assert.equal(exports, 6)
  assert.deepEqual(await visit(false), early)
  assert.deepEqual(await visit(true), restored)
  assert.equal(exports, 6)
})
