'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { shell } = require('./shell')
const fake = require('../../run-die/test/fake')

test('城市首掷直接画立体骰，退出即还缓冲和贴图，不依赖系统收走上下文', async t => {
  const info = t.mock.method(console, 'info', () => {})
  const cv = fake.canvas(), gl = cv.getContext()
  let draws = 0, attrs, release = 0
  cv.getContext = (type, options) => {
    assert.equal(type, 'webgl')
    attrs = options
    return new Proxy(gl, { get(g, k) {
      return k === 'drawArrays' || k === 'drawElements' ? () => { draws++ } : g[k]
    } })
  }
  const m = shell({ name: 'first-win', props: { look: 'cyber' }, before(c) {
    c.createSelectorQuery = () => ({
      select(s) { this.s = s; return this }, boundingClientRect() { return this }, fields() { return this },
      exec(fn) { setTimeout(() => fn([this.s === '.dz__cv' ? { node: cv } : { width: 390, height: 844, top: 0, left: 0 }]), 16) }
    })
  } })
  t.after(() => m.w.end())
  const pen = { measureText: () => ({ width: 64 }), getImageData: (x, y, w, h) => ({ data: new Uint8Array(w * h * 4).fill(255) }) }
  wx.createOffscreenCanvas = () => ({ getContext: () => new Proxy(pen, { get: (o, k) => o[k] || (() => {}) }) })
  await m.go(120)
  assert.ok(m.c._s?.scene.gl && !m.c._s.flat && !m.data.flat && draws, '能画三维却退成平面或未出帧')
  assert.deepEqual(info.mock.calls.at(-1).arguments, ['[dice-render] webgl own'])
  assert.ok(!('preserveDrawingBuffer' in attrs))
  assert.ok(cv.live.Texture && cv.live.Buffer)
  assert.ok(cv.height < 844 * 3)
  m.c._lettersOut = new Set([{ free() { release++ } }])
  m.detach()
  const count = draws
  await m.go(1700)
  assert.equal(draws, count)
  assert.deepEqual([cv.width, cv.height, release], [1, 1, 1])
  assert.ok(Object.values(cv.live).every(n => !n), JSON.stringify(cv.live))
  assert.equal(m.c.data.body, null)
  assert.equal(m.c.data.sky, '')
})

for (const ask of ['null', 'mute-cv', 'late']) test('首掷拿不到 WebGL 节点才走二维，迟到的不能接管 ' + ask, async t => {
  const info = t.mock.method(console, 'info', () => {})
  const m = shell({ name: 'first-win', ask })
  t.after(() => { m.detach(); m.w.end() })
  await m.go(1900)
  assert.ok(m.c._s.flat && m.data.flat && !m.c._cv)
  assert.deepEqual(info.mock.calls.at(-1).arguments, ['[dice-render] flat-no-canvas'])
  for (const c of m.cvs) assert.deepEqual([c.width, c.height], [1, 1])
})

test('首掷能取到节点但 WebGL 不可用时记录二维退路', async t => {
  const info = t.mock.method(console, 'info', () => {})
  const create = fake.canvas
  t.mock.method(fake, 'canvas', () => ({ ...create(), getContext: () => null }))
  const m = shell({ name: 'first-win' })
  t.after(() => { m.detach(); m.w.end() })
  await m.go(1900)
  assert.ok(m.c._s.flat && m.data.flat)
  assert.deepEqual(info.mock.calls.at(-1).arguments, ['[dice-render] flat-gl'])
})
