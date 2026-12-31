'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { shell } = require('./shell')
const board = require('../../q-kit/board')
const { stage } = require('../../q-kit/stage')

test('首掷退出后题面沿用空画布，旧贴图和缓冲全还，退出页面才丢上下文', async () => {
  let picks = 0, calls = 0, lost = 0, attrs
  const cv = require('../../run-die/test/fake').canvas()
  const gl = new Proxy(cv.getContext(), { get(g, k) {
    if (k === 'getExtension') return n => n === 'WEBGL_lose_context' ? { loseContext() { lost++ } } : {}
    return g[k]
  } })
  cv.getContext = (_, a) => { calls++; attrs = a; return gl }
  const owner = { data: { rolling: true }, _ready: true, _kid: () => kid,
    createSelectorQuery() { return { select() { return this }, fields() { return this }, exec(fn) { picks++; fn([{ node: cv }]) } } } }
  const kid = { data: {}, selectOwnerComponent: () => owner }
  const m = shell({ name: 'first-win', props: { hosted: true }, before(c) {
    c.selectOwnerComponent = () => ({ selectComponent: () => owner })
  } })
  try {
    await m.go(120)
    assert.equal(m.c._cv, cv)
    assert.equal(attrs.preserveDrawingBuffer, true)
    assert.ok(cv.live.Texture > 0)
    m.set({ show: false })
    await m.go(32)
    assert.equal(m.c.data.live, false)
    assert.deepEqual([cv.width, cv.height, lost], [1, 1, 0])
    assert.ok(Object.values(cv.live).every(n => !n), JSON.stringify(cv.live))
    owner.data.rolling = false
    const s = await board.take(kid)
    const q = stage(s.canvas, { w: 280, h: 240, dpr: 2, type: 'webgl' })
    assert.equal(q.gl, gl)
    assert.deepEqual([picks, calls], [1, 1])
    q.free()
    assert.deepEqual([cv.width, cv.height, lost], [1, 1, 0])
    board.drop(owner)
    assert.equal(lost, 1)
  } finally { m.detach(); m.w.end() }
})

test('开场先离开，迟到的节点不接管，导出中的字图立即释放', async () => {
  let reply, releases = 0
  const owner = { data: { rolling: true }, _ready: true,
    createSelectorQuery() { return { select() { return this }, fields() { return this }, exec(fn) { reply = fn } } } }
  const m = shell({ name: 'first-win', props: { hosted: true }, before(c) {
    c.selectOwnerComponent = () => ({ selectComponent: () => owner })
  } })
  try {
    await m.go(32)
    m.c._lettersOut = new Set([{ free() { releases++ } }])
    m.set({ show: false })
    assert.equal(releases, 1)
    reply([{ node: require('../../run-die/test/fake').canvas() }])
    await m.go(2000)
    assert.equal(owner.surface, undefined)
    assert.equal(m.c._s, null)
    assert.equal(m.c.data.body, null)
    assert.equal(m.c.data.sky, '')
  } finally { m.detach(); m.w.end() }
})

for (const mode of ['late', 'empty', 'zero', 'silent', 'missing']) test('城市首掷能用 WebGL 必须画立体骰，题壳 ' + mode, async t => {
  const cv = require('../../run-die/test/fake').canvas()
  let picks = 0, draws = 0, reply
  const gl = cv.getContext()
  cv.getContext = () => new Proxy(gl, { get(g, k) {
    return k === 'drawArrays' || k === 'drawElements' ? () => { draws++ } : g[k]
  } })
  const owner = { data: { rolling: true }, _ready: mode !== 'late',
    createSelectorQuery() { return { select() { return this }, fields() { return this }, exec(fn) {
      picks++
      if (mode === 'silent') { reply = fn; return }
      fn(mode === 'empty' && picks === 1 ? [] : [{ node: cv, width: mode === 'zero' && picks === 1 ? 0 : 390, height: 844 }])
    } } } }
  const m = shell({ name: 'first-win', props: { hosted: true, look: 'cyber' }, before(c) {
    c.selectOwnerComponent = () => ({ selectComponent: () => mode === 'missing' ? null : owner })
  } })
  t.after(() => { m.detach(); board.drop(owner); m.w.end() })
  const pen = { measureText: () => ({ width: 64 }), getImageData: (x, y, w, h) => ({ data: new Uint8Array(w * h * 4).fill(255) }) }
  wx.createOffscreenCanvas = () => ({ getContext: () => new Proxy(pen, { get: (o, k) => o[k] || (() => {}) }) })
  await m.go(80)
  owner._ready = true
  await m.go(1700)
  reply?.([{ node: cv }])
  await m.go(64)
  const shared = mode === 'late' || mode === 'empty' || mode === 'zero'
  assert.ok(m.c._s?.scene.gl && !m.c._s.flat && !m.data.flat, '能画三维却退成平面')
  assert.equal(m.c._cv, shared ? cv : m.cvs[0])
  if (mode === 'zero') assert.equal(picks, 2)
  if (shared) assert.ok(draws > 0, '画布到手但没画')
  else assert.equal(owner.surface, undefined)
})

test('首掷共用和独立节点都拿不到，仍能走二维并记录原因', async t => {
  const info = t.mock.method(console, 'info', () => {})
  const m = shell({ name: 'first-win', ask: 'null', props: { hosted: true }, before(c) {
    c.selectOwnerComponent = () => ({ selectComponent: () => null })
  } })
  t.after(() => { m.detach(); m.w.end() })
  await m.go(1700)
  assert.ok(m.c._s.flat && m.data.flat)
  assert.deepEqual(info.mock.calls.at(-1).arguments.slice(0, 5), ['[dice-render]', 'first', 'flat-no-canvas', 'own', 'own-empty'])
})
