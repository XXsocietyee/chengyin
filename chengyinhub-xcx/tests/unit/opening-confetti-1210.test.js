// proto/motion-confetti-1210:开场彩纸(原型 prototype/web/mp.html celebrate(fx, glow),themeOpening / op2 拉回全线后、介绍卡之前)。
// 粒子物理在 pages/playkit/utils/confetti.js(第六轮从 pages/play 挪过去,route-fly 按需 require.async)(canvas-confetti 的 randomPhysics / updateFetti 搬过来,不引库);
// route-fly 在拉回全线结束(tweenEnd)放一次,开场视频播完出卡时由 cardOn 补放;减弱动效、章间、对照截图不放。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const CF = require('../../pages/playkit/utils/confetti.js')

function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } }
function fakeCtx() {
  const ops = []
  return { ops, fills: 0, set fillStyle(v) { ops.push(['fillStyle', v]) }, setTransform(...a) { ops.push(['setTransform', a]) }, clearRect(...a) { ops.push(['clearRect', a]) },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, ellipse() {}, fill() { this.fills++ } }
}

test('三发参数逐值对齐原型 celebrate', () => {
  const s = CF.shots('#12AB34')
  assert.equal(s.length, 3)
  assert.deepEqual(s.map((x) => x.particleCount), [90, 50, 50])
  assert.deepEqual([s[0].spread, s[0].startVelocity, s[0].scalar, s[0].ticks], [70, 48, 1.1, 260])
  assert.deepEqual(s[0].origin, { x: 0.5, y: 0.62 })
  assert.deepEqual(s.map((x) => x.at), [0, 260, 260])
  assert.deepEqual([s[1].angle, s[1].spread, s[1].origin], [60, 55, { x: 0, y: 0.7 }])
  assert.deepEqual([s[2].angle, s[2].spread, s[2].origin], [120, 55, { x: 1, y: 0.7 }])
  assert.deepEqual(s[0].colors, [{ r: 0x12, g: 0xAB, b: 0x34 }, { r: 255, g: 255, b: 255 }, { r: 255, g: 0xD6, b: 0x6B }, { r: 0x7F, g: 0xD1, b: 255 }])
  assert.deepEqual(CF.shots('not-a-colour')[0].colors[0], CF.rgb('#5AB8FF'), '认不出的 glow 退原型 vmColor 兜底')
})

test('一片的物理 = canvas-confetti randomPhysics / updateFetti', () => {
  const [p] = CF.fire({ particleCount: 1, angle: 90, spread: 0, startVelocity: 40, origin: { x: 0.5, y: 0.5 }, colors: [CF.rgb('#fff')] }, 780, 1688, () => 0.5)
  assert.equal(p.x, 390); assert.equal(p.y, 844)
  assert.equal(p.velocity, 40) // 0.5v + 0.5·v
  assert.equal(p.gravity, 3); assert.equal(p.decay, 0.9); assert.equal(p.totalTicks, 200)
  CF.step(p, () => 0.5)
  assert.ok(Math.abs(p.x - 390) < 1e-9)
  assert.ok(Math.abs(p.y - (844 - 40 + 3)) < 1e-9, '向上 40 + 重力 3')
  assert.ok(Math.abs(p.velocity - 36) < 1e-9)
})

test('时序:0ms 中间 90 片,260ms 后左右各 50;约 260 拍后全部落完', () => {
  const sc = CF.scene({ w: 390, h: 844, glow: '#5AB8FF', rand: seeded(7) })
  assert.equal(sc.advance(0), true); assert.equal(sc.particles().length, 90)
  sc.advance(250); assert.equal(sc.particles().length, 90)
  sc.advance(280); assert.equal(sc.particles().length, 190)
  const side = sc.particles().filter((p) => p.totalTicks === 200)
  assert.equal(side.length, 100)
  assert.ok(side.every((p) => p.tick <= 1), '晚发的从放出那一拍才开始走')
  sc.advance(210 * CF.TICK_MS + 1); assert.equal(sc.particles().length, 190, '210 拍:中间(260 拍)与侧发(第 16 拍放出,200 拍)都还在')
  sc.advance(230 * CF.TICK_MS + 1); assert.equal(sc.particles().length, 90, '侧发落完')
  assert.equal(sc.advance(261 * CF.TICK_MS), false)
  assert.equal(sc.particles().length, 0)
})

test('慢放:scale=4 时同一拍晚 4 倍', () => {
  const a = CF.scene({ w: 390, h: 844, glow: '#5AB8FF', rand: seeded(1) })
  const b = CF.scene({ w: 390, h: 844, glow: '#5AB8FF', rand: seeded(1), scale: 4 })
  a.advance(500); b.advance(500)
  assert.equal(a.particles().length, 190); assert.equal(b.particles().length, 90)
  b.advance(2000)
  assert.deepEqual(b.particles().map((p) => [p.x, p.y]), a.particles().map((p) => [p.x, p.y]))
})

test('画:按 dpr/2 缩回设备像素,清屏后每片画一次,透明度随拍数淡出', () => {
  const sc = CF.scene({ w: 390, h: 844, glow: '#5AB8FF', rand: seeded(3) })
  sc.advance(0); sc.advance(100)
  const ctx = fakeCtx(); sc.render(ctx, 3)
  assert.deepEqual(ctx.ops[0], ['setTransform', [1.5, 0, 0, 1.5, 0, 0]])
  assert.deepEqual(ctx.ops[1], ['clearRect', [0, 0, 780, 1688]])
  assert.equal(ctx.fills, 90)
  assert.match(ctx.ops[2][1], /^rgba\(\d+, \d+, \d+, 0\.9\d+\)$/)
})

/* ---------- route-fly 组件接线(行为) ---------- */
function loadRouteFly(props) {
  let def = null
  const calls = { queries: 0 }
  const ctx = { Component: (d) => { def = d }, getApp: () => ({ globalData: {} }), console, Date, Math, JSON, Number, String, Object, Array, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    wx: { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), nextTick: (f) => f(), vibrateShort() {} },
    require: Object.assign((p) => {
      if (p.endsWith('confetti.js')) return CF
      if (p.endsWith('motion-scale.js')) return require('../../utils/motion-scale.js')
      if (p.endsWith('timeline.js')) return require('../helpers/route-fly.js')
      if (p.endsWith('deckle.js')) return {}
      if (p === './beside.js' || p === '../../utils/far.js') return require(p === './beside.js' ? '../../pages/playkit/components/route-fly/beside.js' : '../../pages/playkit/utils/far.js')
      if (p === '../../utils/film.js') return require('../../pages/playkit/utils/film.js')
      if (p.endsWith('fly-sky.js')) return { ok: () => false, start: () => null, stop() {} }   // sky-d 1220 Skyline worklet 路径;此处是 WebView 行为
      throw new Error('unexpected require ' + p)
    }, { async: (p) => { assert.equal(p, '../../utils/confetti.js'); return { then(f) { f(CF); return { catch() {} } } } } }) }
  vm.runInNewContext(read('pages/playkit/components/route-fly/index.js'), ctx)
  const inst = Object.assign({}, def.methods, {
    data: Object.assign({}, def.data, { glow: '#5AB8FF', reducedMotion: false, card: { city: 'c' }, look: 'stardust' }, props),
    sets: [],
    setData(d, cb) { this.sets.push(d); Object.assign(this.data, d); if (cb) cb() },
    createSelectorQuery() { calls.queries++; return { select: () => ({ fields: () => ({ exec: () => {} }), boundingClientRect: () => ({ exec: () => {} }) }) } },
  })
  return { def, inst, calls }
}

test('组件:放一次;减弱动效 / 章间 / 对照截图不放', () => {
  const { def, inst } = loadRouteFly()
  def.observers.cardOn.call(inst, true)
  def.observers.cardOn.call(inst, true)
  assert.equal(inst.sets.filter((d) => d.fx === true).length, 1, '卡浮上补放,只一次')

  const rm = loadRouteFly({ reducedMotion: true }).inst
  rm._celebrate(); assert.equal(rm.sets.length, 0, '减弱动效:不放')

  const leg = loadRouteFly({ card: { leg: true } }).inst
  leg._celebrate(); assert.equal(leg.sets.length, 0, '章间:不放')

  const shot = loadRouteFly().inst
  shot._tl = { frameAt() {} }; shot._safeRender = () => {}
  shot.seek(99999); shot._celebrate(); assert.equal(shot.sets.filter((d) => 'fx' in d).length, 0, 'seek 对照截图:不放')   // seek 会把路线改成按 --d 落定(litMode),那不是彩纸
})

test('组件:拉回全线结束(tweenEnd)那一帧放,在路线卡之前', () => {
  const src = read('pages/playkit/components/route-fly/index.js')
  assert.match(src, /if \(live && !leg && t >= tl\.tweenEnd\) this\._celebrate\(\)/)   // perf 第二轮:离散状态循环里判(live = 循环或动画在跑)
  assert.match(src, /scale: MS\.motionScale\(\)/, '慢放走 utils/motion-scale.js')
  assert.match(src, /require\('\.\.\/\.\.\/\.\.\/\.\.\/utils\/motion-scale\.js'\)/)
  const wxml = read('pages/playkit/components/route-fly/index.wxml')
  assert.match(wxml, /<canvas type="2d" id="flyFx" class="op2__fx" wx:if="\{\{fx\}\}"/)
  assert.ok(wxml.indexOf('id="flyFx"') < wxml.indexOf('class="op2__popw'), '画布在路线卡之下')
  assert.match(read('pages/playkit/components/route-fly/index.wxss'), /\.op2__fx \{[^}]*z-index:3; pointer-events:none;/)
  const pkg = JSON.parse(read('package.json'))
  assert.ok(!Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies)).some((k) => /confetti/i.test(k)), '不引 canvas-confetti')
})

for (const exit of ['放完', '中途走', '量框晚到']) test('路线卡彩纸还掉画布和帧回调：' + exit, t => {
  const { def, inst } = loadRouteFly()
  const ctx = fakeCtx()
  let query, next, cancelled, now = 0
  t.mock.method(Date, 'now', () => now)
  const cv = {
    width: 1, height: 1, getContext: () => ctx,
    requestAnimationFrame(f) { next = f; return 7 },
    cancelAnimationFrame(k) { cancelled = k }
  }
  const other = inst.createSelectorQuery
  inst.createSelectorQuery = () => ({
    select: key => key === '#flyFx' ? { fields: () => ({ exec(f) { query = () => f([{ node: cv, width: 390, height: 844 }]) } }) } : other().select(key)
  })
  def.observers.cardOn.call(inst, true)
  const leave = () => def.lifetimes.detached.call(inst)
  if (exit === '量框晚到') {
    leave()
    const count = inst.sets.length
    query()
    assert.equal(inst.sets.length, count)
    assert.equal(next, undefined)
  } else {
    query()
    assert.deepEqual([cv.width, cv.height], [780, 1688])
    now = 10000
    if (exit === '放完') {
      next()
      assert.equal(inst.data.fx, false)
    } else {
      leave()
      assert.equal(cancelled, 7)
      const count = inst.sets.length
      next()
      assert.equal(inst.sets.length, count)
    }
  }
  assert.deepEqual([cv.width, cv.height], [1, 1])
})
