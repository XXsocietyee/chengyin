'use strict'
// 进场 · 城市。画布在 node 里没有，这里用一个只记账的假 WebGL：看两半交接那一格发出去的数是不是一模一样，不看像素。
// 像素逐点比在 artifacts-enter/cyber/看/run.js（same），真画布。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ENTER = path.resolve(__dirname, '../../subpackagePass/enter')
const CY = require(path.join(ENTER, 'cyber.js'))
const RUN = require(path.join(ENTER, 'run.js'))
const { street } = require(path.join(ENTER, 'cyber-town.js'))
const { slicer } = require(path.join(ENTER, 'cyber-math.js'))

function fakeGL() {
  const log = [], own = { getExtension: (n) => (n === 'OES_standard_derivatives' ? {} : null), isContextLost: () => false, canvas: { width: 0, height: 0 } }
  let prog = null
  own.createProgram = () => ({ src: [], loc: {} })
  own.createShader = () => ({})
  own.shaderSource = (s, x) => { s.src = x }
  own.attachShader = (p, s) => p.src.push(s.src)
  const names = (p) => [...new Set([...p.src.join('\n').matchAll(/uniform \w+ ([^;]+);/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())))]
  own.getProgramParameter = (p, k) => (k === 'ACTIVE_UNIFORMS' ? names(p).length : true)
  own.getActiveUniform = (p, i) => ({ name: names(p)[i] })
  own.getUniformLocation = (p, n) => n
  own.useProgram = (p) => { prog = p.src[1].length }
  own.readPixels = () => {}
  for (const t of ['Texture', 'Buffer', 'Framebuffer', 'Renderbuffer']) { own['create' + t] = () => ({ t }); own['delete' + t] = (x) => { x.gone = (x.gone || 0) + 1; own.freed += 1 } }
  own.freed = 0
  const gl = new Proxy(own, { get(o, k) {
    if (k in o) return o[k]
    if (/^[A-Z0-9_]+$/.test(k)) return k
    return (...a) => { if (/^(uniform|draw|blend)/.test(k)) log.push([prog, k, ...a.map((x) => (ArrayBuffer.isView(x) ? Array.from(x) : x))]) }
  } })
  return { gl, log }
}
const ctx = () => new Proxy({ getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true })
const make = (width, height) => { const c = ctx(); return { width, height, getContext: () => c } }
const boxes = [{ id: 'card0', x: 45, y: 206, w: 300, h: 450 }]
const env = () => { const f = fakeGL(); return { ...f, o: { gl: f.gl, w: 390, h: 844, dpr: 1, make, rest: () => new Promise((r) => setImmediate(r)), page: { boxes } } } }

test('交接那一格：前半最后一格和后半第一格发给显卡的数一模一样', async () => {
  const a = env(), b = env()
  const front = await CY.front(a.o), back = await CY.back(b.o)
  a.log.length = 0; b.log.length = 0
  front.draw(CY.HAND, 999); back.draw(CY.HAND, 5)
  assert.ok(a.log.length > 60)
  // 每一笔画下去那一刻，这个着色器手上的数。先设哪个后设哪个不算
  const zero = new Set(['neon', 'wet', 'pool', 'p1', 'p2', 'uD1', 'uD2'])   // 交接时灯和阿蓬还没显出来（系数是 0），后半多传的这几样不影响画面，下面单独核
  const strokes = (l) => { const have = {}; return l.flatMap((x) => { const [p, k, ...r] = x, h = have[p] = have[p] || {}; if (/^uniform/.test(k)) { if (!zero.has(r[0])) h[r[0]] = r.slice(1); return [] } return [[p, k, r, Object.entries(h).sort((m, n) => (m[0] < n[0] ? -1 : 1))]] }) }
  assert.deepEqual(strokes(b.log), strokes(a.log))
  const last = (l, n) => l.filter((x) => x[2] === n).pop()
  assert.equal(last(b.log, 'neon')[3], 0)
  assert.equal(last(b.log, 'pool')[3], 0)
  assert.equal(last(b.log, 'uD1')[6], 0)
  assert.equal(last(b.log, 'uD2')[6], 0)
  front.off(); back.off()
})

test('街一栋不少：三角形和网页一样多，切得开（三百块以上），每一段接着上一段', async () => {
  let rests = 0
  const M = await street({ tick: slicer(() => { rests += 1 }, () => performance.now(), 0) })
  assert.equal(M.tris, 24074)
  assert.equal(M.V.length / 15, 48148)
  assert.ok(rests > 300)
  const all = [...M.solid, ...M.glass]
  let at = 0
  all.forEach((s) => { assert.equal(s.a, at); at += s.n })
  assert.equal(at, M.tris * 3)
})

test('等骰子：一直往前飘，不倒退，第 8 秒停；放行以后接着走', async () => {
  const b = env(), back = await CY.back(b.o)
  const eye = () => { const l = b.log.filter((x) => x[2] === 'uE').pop(); return l[4] }
  let was = -1e9
  back.draw(CY.HOLD, 0); was = eye()
  for (const ms of [0, 200, 1000, 3000, 7900]) { back.wait(ms, ms); assert.ok(eye() >= was - 1e-9, String(ms)); was = eye() }
  back.wait(8000, 8000); const stop = eye(); back.wait(12000, 12000); assert.equal(eye(), stop)
  let last = stop
  for (let t = CY.HOLD; t < 4274; t += 50) { back.draw(t, t); assert.ok(eye() >= last - 1e-6, String(t)); last = eye() }
  back.off()
})

test('底下还没画出来、停在一刻不动时，雨照下', async () => {
  const b = env(), back = await CY.back(b.o), rain = () => b.log.filter((x) => x[2] === 'uT').pop()[3]
  back.draw(CY.LAND + 100, 1000); const a = rain()
  back.draw(CY.LAND + 100, 1040)
  assert.ok(rain() > a)
  back.off()
})

test('降档只降不升，收掉以后不再画，东西还给显卡', async () => {
  const a = env(), f = await CY.front(a.o)
  f.grade(2); assert.equal(f.q, 2); f.grade(1); assert.equal(f.q, 2); f.grade(99); assert.equal(f.q, CY.GRADES)
  f.off(); assert.ok(a.gl.freed > 5)
  a.log.length = 0; f.draw(500); assert.equal(a.log.length, 0)
})

test('盖布：手边没有前半也画得出来，和画布一样大', async () => {
  const a = env(), c = await CY.cover(a.o)
  assert.deepEqual([c.width, c.height], [390, 844])
  assert.ok(a.log.length > 60)
})

test('画布半路没了：备的时候就报错，不留半成品', async () => {
  const a = env(); a.gl.isContextLost = () => true
  await assert.rejects(CY.front(a.o))
})

test('没开掷骰的不走这里：没有外观名就没有这一套，别的页面也没有直接引它', () => {
  assert.equal(RUN.kit(undefined), null)
  assert.equal(RUN.kit('CAROL'), null)
  assert.equal(RUN.kit('CYBER'), CY)
  const root = path.resolve(__dirname, '../..')
  for (const d of ['pages/play', 'pages/playrun', 'subpackageMember/signup']) {
    const walk = (p) => fs.readdirSync(p, { withFileTypes: true }).forEach((e) => { const q = path.join(p, e.name); if (e.isDirectory()) walk(q); else if (q.endsWith('.js')) assert.ok(!/enter\/cyber/.test(fs.readFileSync(q, 'utf8')), q) })
    walk(path.join(root, d))
  }
})

test('减弱动态：0.4 秒淡进去，一格都不画这一套', () => {
  let t = 0, done = 0
  const q = [], seen = []
  RUN.fade({ set: (k) => seen.push(k), raf: (f) => q.push(f), now: () => t, then: () => { done = t } })
  while (q.length) { t += 16; q.shift()() }
  assert.equal(seen[0], 0); assert.equal(seen[seen.length - 1], 1)
  assert.ok(done >= RUN.FADE && done < RUN.FADE + 20)
})

test('不碰 wx，时间表没动过', () => {
  fs.readdirSync(ENTER).filter((f) => /^cyber/.test(f)).forEach((f) => assert.ok(!/\bwx\.|getApp\(/.test(fs.readFileSync(path.join(ENTER, f), 'utf8')), f))
  assert.deepEqual([CY.HAND, CY.HOLD, Math.round(CY.LAND), CY.SHOW, CY.MS], [2370, 2929, 3578, 4294, 4444])
})
