'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { canvasClock, fakeClock } = require('../../pages/playrun/core/clock.js')
const { Clock } = require('../../pages/playrun/components/q-kit/clock.js')
const { makePlayer } = require('../../pages/playrun/components/run-feel/engine/player.js')

test('core/clock: canvasClock 提供 later 并在 free 时取消；fakeClock 不提供 later 保持兼容', () => {
  const fc = fakeClock(16)
  assert.equal(fc.later, undefined)
  const cc = canvasClock(null)
  assert.equal(typeof cc.later, 'function')
  let fired = false
  const cancel = cc.later(5000, () => { fired = true })
  assert.equal(typeof cancel, 'function')
  cc.free()
  assert.equal(fired, false)
})

test('q-kit/clock: 只有定时器时 5 秒内 raf=0、later=1；kick 立即切回 raf', () => {
  let t = 0, rafs = 0, laters = 0, canceled = 0, fired = 0
  let savedLater = null
  const base = {
    now: () => t,
    raf(fn) { rafs += 1; return rafs },
    caf() {},
    later(ms, fn) { laters += 1; savedLater = { ms, fn }; return () => { canceled += 1 } },
    free() {},
  }
  const clk = Clock({ clock: base })
  clk.after(5, () => { fired += 1 })
  assert.equal(rafs, 0, 'waiting for due timer must not request rAF')
  assert.equal(laters, 1, 'should schedule a single later timer')
  assert.equal(savedLater.ms, 5000)

  // 到点触发
  t = 5000
  savedLater.fn()
  assert.equal(fired, 1)
  assert.equal(rafs, 0)

  // kick 立即请求 rAF 并取消等待中的 later
  clk.after(5, () => {})
  assert.equal(laters, 2)
  clk.kick(() => false)
  assert.equal(canceled, 1)
  assert.equal(rafs, 1)
  clk.stop()
})

test('q-kit/clock: 无 later 的假时钟照旧一格一格推进', () => {
  const clk = Clock()
  let fired = 0
  clk.after(1, () => { fired += 1 })
  clk.adv(0.5)
  assert.equal(fired, 0)
  clk.adv(0.6)
  assert.equal(fired, 1)
  clk.stop()
})

test('run-feel/engine/player: 有 clock.later 时 after 不轮询 raf', () => {
  let rafs = 0, laters = 0
  const clock = {
    now: () => 0,
    raf() { rafs += 1; return rafs },
    caf() {},
    later(ms, fn) { laters += 1; return () => {} },
  }
  const p = makePlayer({
    clock,
    out: { row() {}, icon() {}, last() {}, bye() {}, hit() {}, feel() {}, done() {}, open() {}, close() {} },
    view: { H: 844, right: 90, top: 44 },
    skin: { own: '#fff', tint: '#000' },
    reduced: true,
  })
  p.set({ show: true })
  p.push({ id: 'e1', type: 'lose', k: 'hp', n: 1, max: 5, to: 4 })
  assert.equal(rafs, 0, 'reduced player after() should not poll raf when clock.later exists')
  assert.equal(laters > 0, true, 'should use clock.later for timed waits')
  p.free()
})

test('run-feel/index.js 与 run-points/engine/flow.js 停着不空转', () => {
  const feelSrc = fs.readFileSync(path.join(__dirname, '../../pages/playrun/components/run-feel/index.js'), 'utf8')
  assert.match(feelSrc, /typeof slow\.later === 'function'/)
  assert.match(feelSrc, /if \(r\.off\) r\.off\(\)/)

  const flowSrc = fs.readFileSync(path.join(__dirname, '../../pages/playrun/components/run-points/engine/flow.js'), 'utf8')
  assert.match(flowSrc, /IDLE_NAP_MS = 12000/)
  assert.match(flowSrc, /const canNap = st === 'free' && dust\.quiet && !walk && !hintActive && \(n - lastAct\) >= IDLE_NAP_MS/)
  assert.match(flowSrc, /if \(!canNap\) raf = clock\.raf\(loop\)/)
  assert.match(flowSrc, /if \(dust && !raf\) run\(\); else lastAct = clock\.now\(\);/)
})
