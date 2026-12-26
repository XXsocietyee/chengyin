'use strict'
// 进场(subpackagePass/enter):交接两格一样、没开掷骰不走这里、减弱动态、点两下只算一次、返回倒着放、等骰子最多 8 秒。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('../helpers/ui-sandbox-vm.js')

const ROOT = path.resolve(__dirname, '../..')
const run = require('../../subpackagePass/enter/run.js')
const star = require('../../subpackagePass/enter/star.js')
const L = require('../../subpackagePass/enter/star-lens.js')

/** 记账的假显卡:每次绘制记下用的哪个程序、那一刻的参数 */
function fakeGl(ext = () => ({ HALF_FLOAT_OES: 36193 })) {
  const names = 'aP aC a aU uS uM uF uE uT uT2 uN uR uP uN1 uP1 uPn uQ uH uI uG uX uX2 uC uK uV uW uL uBg uInk uLit uA'.split(' '), log = [], vals = new Map()
  let cur = null, clear = null
  const base = {
    log, drawingBufferWidth: 585, drawingBufferHeight: 1266, getExtension: ext,
    createShader: (k) => ({ k }), shaderSource: (o, s) => { o.s = s }, createProgram: () => ({ s: '' }), attachShader: (p, o) => { p.s += o.s },
    getProgramParameter: (p, k) => (k === 'ACTIVE_UNIFORMS' || k === 'ACTIVE_ATTRIBUTES' ? names.length : true),
    getActiveUniform: (p, i) => ({ name: names[i] }), getActiveAttrib: (p, i) => ({ name: names[i] }), getUniformLocation: (p, n) => ({ p, n }), getAttribLocation: () => 0,
    useProgram: (p) => { cur = p; if (!vals.has(p)) vals.set(p, {}) }, checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
    clearColor: (...a) => { clear = a }, clear: () => log.push({ clear }), drawArrays: () => log.push({ s: cur.s, u: Object.assign({}, vals.get(cur)) }),
  }
  return new Proxy(base, { get(o, k) {
    if (k in o) return o[k]
    if (/^uniform/.test(k)) return (at, ...a) => { vals.get(at.p)[at.n] = a }
    if (/^[A-Z_0-9]+$/.test(k)) return k
    return () => ({})
  } })
}
const pen = (w, h) => { const c = new Proxy({ getImageData: (x, y, a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }), createImageData: (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }), createLinearGradient: () => ({ addColorStop() {} }), put: [], putImageData(d, x, y) { this.put.push([d, x, y]) } }, { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true }); return { width: w, height: h, getContext: () => c } }
const page = { canvas: pen(624, 1350), boxes: [{ id: 'card0', x: 45, y: 206.7, w: 300, h: 449.8 }] }
const size = { w: 390, h: 844, dpr: 1.5, make: pen, rest: () => Promise.resolve() }
const dotOf = (gl) => gl.log.filter((q) => q.u && q.u.uM && /exp\(-r\*r\*40/.test(q.s)).pop()

test('交接两格一样:都是纯黑,灯在同一个地方、同样大、同样亮', async () => {
  const a = fakeGl(), b = fakeGl()
  const f = await star.front(Object.assign({ gl: a, page }, size)), g = await star.back(Object.assign({ gl: b, at: f.at }, size))
  a.log.length = b.log.length = 0
  f.draw(star.HAND); g.draw(star.HAND)
  const hole = a.log.find((q) => q.u && q.u.uH)
  assert.equal(hole.u.uG[1], 0, '光盘收干净'); assert.equal(hole.u.uC[2], 0, '亮环收干净'); assert.equal(hole.u.uC[3], 0); assert.equal(hole.u.uE[3], 0, '整页已经不在')
  assert.equal(a.log.filter((q) => q.s && /aC;varying/.test(q.s)).length, 0, '星收干净')
  assert.deepEqual(b.log[0].clear.map(Number), [0, 0, 0, 1])
  assert.equal(b.log.filter((q) => q.s).length, 1, '后半那一格只有灯')
  const p = dotOf(a).u, q = dotOf(b).u
  ;['uS', 'uM'].forEach((k) => p[k].forEach((v, i) => assert.ok(Math.abs(v - q[k][i]) < 1e-9, k + i + ' ' + v + ' ' + q[k][i])))
})

test('盖布和那一格是同一颗灯,别处全黑', () => {
  const cv = star.cover(size), [d, x, y] = cv.getContext('2d').put[0]
  assert.ok(x > 0 && y > 0)
  assert.ok(Math.max(...d.data.filter((v, k) => k % 4 === 0)) > 200, '灯亮着')
  assert.equal(d.data[0], 0, '灯的边上是黑的')
})

test('光线表:能存、能平滑两样都要有,半精度没有用全精度,再没有换普通贴图', async () => {
  const only = fakeGl((n) => (/^OES_texture_(half_float_linear|float)$/.test(n) ? null : { HALF_FLOAT_OES: 1 }))
  assert.equal((await star.front(Object.assign({ gl: only, page }, size))).soft, false)
  const phone = await star.front(Object.assign({ gl: fakeGl((n) => (/^OES_(standard_derivatives|texture_float(_linear)?)$/.test(n) ? {} : null)), page }, size))
  assert.deepEqual([phone.soft, phone.lod], ['float', false])
})
test('没有的功能不提:别的一个没有也演得了,着色器里不提没有的功能', async () => {
  const gl = fakeGl((n) => (n === 'OES_standard_derivatives' ? {} : null)), f = await star.front(Object.assign({ gl, page }, size))
  f.draw(2000)
  const hole = gl.log.find((q) => q.u && q.u.uH)
  assert.equal(f.soft, false); assert.doesNotMatch(hole.s, /shader_texture_lod|texture2DLodEXT/); assert.ok(hole.u.uN1 && hole.u.uP1, '各级拼图接上了')
  const bare = fakeGl(() => null)
  ;(await star.front(Object.assign({ gl: bare, page }, size))).draw(2000)
  assert.doesNotMatch(bare.log.find((q) => q.u && q.u.uH).s, /#extension/, '算边缘也没有：照样演（noder.js）')
})

/** 拨钟的一局 */
function game(o) {
  const c = { t: 0 }, q = [], seen = [], ends = []
  const half = { draw: (t) => seen.push(t), wait: (ms) => seen.push('w' + ms), grade: (n) => seen.push('g' + n) }
  const g = run.play(Object.assign({ kit: star, half, raf: (f) => q.push(f), now: () => c.t, onEnd: (h) => ends.push(h) }, o))
  return { g, seen, ends, go(ms, step = 16) { const end = c.t + ms; while (c.t < end) { c.t += step; q.splice(0).forEach((f) => f()) } } }
}
test('前半演到交接才换页,只说一次', () => {
  const h = game({ side: 'front' })
  h.go(5000)
  assert.deepEqual(h.ends, ['turn']); assert.equal(h.seen.pop(), star.HAND)
})
test('半路返回倒着放回第 0 格,不到 0.7 秒', () => {
  const h = game({ side: 'front' })
  h.go(2000)
  assert.equal(h.g.back(), true); assert.equal(h.g.back(), true)
  h.go(700)
  assert.deepEqual(h.ends, ['back']); assert.equal(h.seen.pop(), 0)
})
test('骰子没好就接着飘,最多 8 秒;好了接着走到底', () => {
  let ok = false, late = 0
  const h = game({ side: 'back', ready: () => ok, onLate: () => { late += 1 } })
  h.go(3000); assert.equal(h.g.t, star.HOLD); assert.ok(/^w/.test(h.seen[h.seen.length - 1]))
  ok = true; h.go(2000); assert.deepEqual(h.ends, ['done']); assert.equal(late, 0)
  const slow = game({ side: 'back', ready: () => false, onLate: () => { late += 1 } })
  slow.go(8000 + 2500); assert.deepEqual(slow.ends, ['done']); assert.equal(late, 1)
})
test('底下那一屏没画出来就不变透', () => {
  let up = false, land = 0
  const h = game({ side: 'back', shown: () => up, onLand: () => { land += 1 } })
  h.go(4000); assert.equal(h.g.t, star.SHOW); assert.equal(land, 1); assert.equal(h.g.back(), false)
  up = true; h.go(400); assert.deepEqual(h.ends, ['done'])
})
test('连着掉帧才降档,一档一档来', () => {
  run.resetGrade()
  const h = game({ side: 'front' })
  h.go(800, 16); assert.equal(h.seen.filter((v) => /^g/.test(v)).length, 0)
  h.go(1000, 30); assert.deepEqual(h.seen.filter((v) => /^g/.test(v)).slice(0, 2), ['g1', 'g2'])
  run.resetGrade()
})
test('换页的口信只能拿一次,放久了不算', () => {
  run.give({ look: 'STARDUST', at: [195, 431] }, () => 0); assert.deepEqual(run.take(() => 100).at, [195, 431]); assert.equal(run.take(() => 100), null)
  run.give({ look: 'STARDUST' }, () => 0); assert.equal(run.take(() => 13000), null)
})
test('光线表:相邻两张混出来和现算的几乎一样', () => {
  const n = L.NX * L.NY, a = L.sheet(20, false), [lo, hi] = L.span(), X = lo + (hi - lo) * 20.5 / (L.FAR - 1), b = L.sheet(21, false)
  const read = (q, i) => (q.data[i * 4] * 256 + q.data[i * 4 + 1]) / 65535 * 4 - 2
  let sum = 0
  L.rays(1 + Math.exp(X), (i, v) => { sum += Math.abs(Math.max(-2, Math.min(2, v)) - (read(a, i) + read(b, i)) / 2) }, () => {}, { f: [], b: [] })
  assert.ok(sum / n < 0.004, String(sum / n))
})

/* ---------- 票夹 ---------- */
function wallet(reduced) {
  const nav = [], asked = [], timers = []
  let config
  const context = {
    getApp: () => ({ globalData: {}, getUserID: () => 'a', getImgUrl: (x) => x, getPageSize: () => 10, getTotalPage: () => 1, sendRequest() {} }),
    Page: (p) => { config = p }, setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length }, clearTimeout() {}, console,
    wx: { showToast() {}, showLoading() {}, hideLoading() {}, navigateTo: (o) => nav.push(o.url), redirectTo: (o) => nav.push('redirect ' + o.url) },
  }
  vm.createContext(context)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8'), context)
  const p = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) })
  p.setData = (d, cb) => { Object.assign(p.data, d); if (cb) cb() }
  p.onLoad({}); p.data.reduced = !!reduced
  const show = (more) => { p._topic = { list: [{ id: 100, paymentStatus: 2, registrationStatus: 2, cmsTopic: Object.assign({ id: 10, name: '最后一件失物' }, more) }], state: 'ready' }; p._activity = { list: [], state: 'ready' }; p.rebuildTicketList() }
  const tap = () => p.goTicket({ currentTarget: { dataset: { index: 0, go: 1 } } })
  return { p, nav, asked, timers, show, tap }
}
test('没开掷骰:票上没有这个字段,点开始走原来那条路', () => {
  [{}, { diceOn: false }, { lookJson: '{"style":"CYBER"}' }].forEach((more) => {
    const w = wallet(); w.show(more)
    assert.equal('wEnter' in w.p.data.ticketList[0], false)
    w.tap()
    assert.equal(w.p.data.entering, true); assert.equal(w.p.data.enterDim, false); assert.equal(w.p.data.enterWant, false); assert.equal(w.p._enter, undefined)
  })
})
test('圣诞颂歌就算带了掷骰也不走这里', () => {
  const src = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8')
  assert.match(src, /nested\.diceOn === true && !xmasGate\.isCarol\(ownerId\)/)
})
test('开了掷骰:按外观选;进场分包没下来、图也画不出,就照平常开页,不盖黑,点两下只进一次', () => {
  [false, true].forEach((reduced) => {
    const w = wallet(reduced); w.show({ diceOn: true, lookJson: '{"style":"PAPER"}' })
    assert.equal(w.p.data.ticketList[0].wEnter, 'PAPER')
    w.tap(); w.tap()
    assert.equal(w.p.data.enterDim, false); assert.equal(w.p.data.entering, false)
    assert.equal(w.nav.length, 1); assert.match(w.nav[0], /^\/pages\/play\/index/)
  })
  const w = wallet(); w.show({ diceOn: true, lookJson: '坏的' }); assert.equal(w.p.data.ticketList[0].wEnter, 'STARDUST')
})
test('盖票夹的那张底下不垫黑', () => {
  const css = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.wxss'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'subpackageMember/signup/index.js'), 'utf8')
  assert.match(css, /\.enter-dim\.is-cut \{ background: none; \}/)
  assert.doesNotMatch(js.slice(js.indexOf('  _enterGo(')), /enterDim: true/, '点开始游戏的路上没有盖黑')
})
test('备好了:交给进场,不盖黑;演着再点不算', () => {
  const w = wallet(); w.show({ diceOn: true })
  const went = []; w.p._enter = { busy: false, go(url) { went.push(url); this.busy = true; return true }, off() {}, arm() {} }
  w.tap(); w.tap()
  assert.equal(went.length, 1); assert.equal(w.p.data.enterDim, false); assert.equal(w.nav.length, 0)
})
