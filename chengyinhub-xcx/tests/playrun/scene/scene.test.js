'use strict'
// 场景图：对得上镜头、不露底、动的时候不解图、断网也有底、换了就放、没有图的照旧。
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm')
const X = path.join(__dirname, '../../..'), C = path.join(X, 'pages/playrun/components'), S = require(path.join(C, 'scene-pic/scene.js')), L = require(path.join(C, 'run-ground/lens.js')), { view } = require(path.join(C, 'run-pet/space.js')), { theme } = require(path.join(C, 'run-ground/themes.js'))
const SIZES = [[320, 568], [360, 640], [375, 667], [375, 812], [390, 844], [390, 867], [393, 852], [414, 896], [430, 932], [360, 800], [768, 1024]]
const SETS = Object.keys(S.SETS), PAIRS = SETS.flatMap((l) => Object.keys(S.SETS[l].pals).map((p) => [l, p]))

test('镜头一个数没动：原图上的地平线、宠物脚下、两颗骰子的落点，贴到屏上还在现在的地方', () => {
  const [W, H] = [390, 867], v = view('duel', W, H), f = S.fit(W, H), px = (X0, d) => { const u = S.F0 * S.S0 / d; return [S.CX + X0 * u, S.HZ + L.EYE * u] }
  assert.ok(Math.abs(v.hor - S.HZ / S.S0) < 0.1)
  for (const [X0, d] of [[0, 14], [-3, 30], [6, 25], [0, 60]]) {   // 放大绕灭点：同一条视线上，横竖按同一个比例
    const [a, b] = px(X0, d), sx = f.x + a * f.z, sy = f.y + b * f.z, k = f.z * S.S0
    assert.ok(Math.abs(sy - v.hor - (L.yOfD(v, d) - v.hor) * k) < 0.2); assert.ok(Math.abs(sx - W / 2 - X0 * L.pxAt(v, d) * k) < 0.2); assert.ok(k < 1.05)
  }
})
test('什么屏、镜头压到头挪到头，边上都不露底', () => {
  for (const [W, H] of SIZES) for (const l of SETS) {
    const s = S.SETS[l], f = S.fit(W, H), b = S.boxes(s, f)
    for (const e of [null, { dz: 9, dx: 9 }, { dz: 9, dx: -9 }, { dz: -5, dx: 9 }]) {
      const r = b.map((q, i) => { const m = S.drift(s, i, f, e), at = (n, c) => c + (n - c) * m.k; return { l: at(q.x, f.cx) + m.x, r: at(q.x + q.w, f.cx) + m.x, t: at(q.y, f.hor), b: at(q.y + q.h, f.hor) } })
      r.forEach((q) => assert.ok(q.l <= 0 && q.r >= W, `${l} ${W}×${H} 左右露底`)); assert.ok(r[0].t <= 0 && r[2].b >= H, `${l} ${W}×${H} 上下露底`); assert.ok(r[0].b > r[1].t + 20 && r[1].b > r[2].t + 20, '层和层断开了')
    }
  }
})
test('错开的幅度照 scene.json，远的少近的多', () => {
  const f = S.fit(390, 844); SETS.forEach((l) => { const s = S.SETS[l], x = [0, 1, 2].map((i) => Math.abs(S.drift(s, i, f, { dz: 0, dx: 9 }).x)); assert.deepEqual(x, s.layers.map((q) => q[2])); assert.ok(x[0] < x[1] && x[1] < x[2] && x[2] <= 12) })
})
test('地址带指纹；包里每一套每一色都有一张小的，有湿地的有湿面', () => {
  PAIRS.forEach(([l, p]) => { S.NAMES.forEach((n) => assert.match(S.url(l, p, n), new RegExp(`/upload/finale-scene/v1/${l}-${p}-${n}-[0-9a-f]{8}\\.webp$`))); assert.ok(fs.statSync(path.join(X, S.tiny(l, p))).size < 1024) })
  SETS.forEach((l) => S.SETS[l].wet && assert.ok(fs.statSync(path.join(X, S.wet(l))).size < 6000))
  assert.equal(PAIRS.length, 20, '四套五色都有'); PAIRS.forEach(([l, p]) => { assert.equal(theme(l, p, 'duel').kind, 'pic'); assert.equal(fs.existsSync(path.join(X, S.tiny(l, p, 1))), S.hasStory(l, p)) })
  assert.deepEqual(PAIRS.filter(([l, p]) => !S.hasStory(l, p)), [['survival', 'white']], '末世白的故事底还差一张浅的')
  assert.equal(theme('survival', 'default', 'free').kind, 'snow', '宠物模式没说要就还是原来的地'); assert.equal(theme('survival', 'default', 'free', true).kind, 'pic')
})

/* ---------- 组件：假的 wx，图什么时候来由测试说 ---------- */
function mount(o = {}) {
  let def = null, now = 0, timers = []; const sets = [], gets = [], d = { look: 'survival', pal: 'default', reduced: false, part: 'layers', mode: 'duel', dim: 0, ...o }
  const box = { Component: (q) => { def = q }, clearTimeout: (t) => { timers = timers.filter((x) => x.id !== t) }, setTimeout: (f, ms) => { const id = timers.length + now + Math.random(); timers.push({ id, at: now + ms, f }); return id }, Date: { now: () => now }, wx: { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) }, Math, Promise, JSON,
    require: () => ({ ...S, layers: (l, p) => new Promise((r) => gets.push({ l, p, r })), story: (l, p) => new Promise((r) => gets.push({ l, p, r })) }) }
  vm.runInNewContext(fs.readFileSync(path.join(C, 'scene-pic/index.js'), 'utf8'), box)
  const c = { data: { ...def.data, ...d }, triggerEvent(n) { this.said = n }, setData(q) { sets.push(JSON.stringify(q).length); Object.assign(this.data, q) }, ...def.methods }
  const go = async (ms) => { for (const end = now + ms; now < end;) { now += 20; timers.filter((t) => t.at <= now).forEach((t) => { timers = timers.filter((x) => x !== t); t.f() }); await null } }
  def.lifetimes.attached.call(c); return { c, sets, gets, go, off: () => def.lifetimes.detached.call(c), change: (q) => { Object.assign(c.data, q); def.observers['look, pal, part'].call(c) }, left: () => timers.length }
}
const settle = () => new Promise((r) => setImmediate(r)), A = ['a', 'b', 'c']
test('先是小的，三张都解好才一起换上；半路换配色，晚到的旧图不要', async () => {
  const w = mount(); await w.go(600); assert.match(w.c.data.small, /survival-default\.jpg/); assert.equal(w.c.data.on, false)
  w.gets[0].r(A); await settle(); await w.go(40); assert.equal(w.c.data.list.length, 3); w.c.onLoad(); w.c.onLoad(); await w.go(40); assert.equal(w.c.data.on, false); w.c.onLoad(); await w.go(40); assert.equal(w.c.data.on, true); assert.equal(w.c.said, 'ready')
  w.change({ pal: 'red' }); assert.equal(w.c.data.on, false); assert.equal(w.c.data.list.length, 0, '旧的三张马上放掉'); w.change({ pal: 'blue' }); w.gets[1].r(A); await settle(); await w.go(900); assert.equal(w.c.data.list.length, 0)
  w.off(); w.gets[2].r(A); await settle(); await w.go(900); assert.equal(w.c.data.list.length, 0); assert.equal(w.left(), 0)
})
test('进场那一下在动就先不解图，最多让 0.6 秒；换图等停半秒', async () => {
  const w = mount(); w.c.busy(); w.gets[0].r(A); await settle()
  for (let i = 0; i < 28; i += 1) { await w.go(20); w.c.gaze({ dz: i / 28, dx: 0 }); assert.equal(w.c.data.list.length, 0) }
  await w.go(200); assert.equal(w.c.data.list.length, 3)
  w.c.busy(); A.forEach(() => w.c.onLoad()); await w.go(300); assert.equal(w.c.data.on, false); await w.go(500); assert.equal(w.c.data.on, true)
})
test('镜头动：每次只写三句位移，几百字节，图一张不换；不动就不写', async () => {
  const w = mount(); await w.go(600); w.gets[0].r(A); await settle(); await w.go(40); A.forEach(() => w.c.onLoad()); await w.go(40); const list = w.c.data.list, n = w.sets.length
  for (let i = 1; i <= 120; i += 1) w.c.gaze({ dz: i / 100, dx: i / 40 }); assert.equal(w.c.data.list, list); assert.ok(Math.max(...w.sets.slice(n)) < 400); const m = w.sets.length; w.c.gaze({ dz: 1.2, dx: 3 }); w.c.gaze({ dz: 1.2, dx: 3 }); assert.equal(w.sets.length, m); assert.ok(Math.max(...w.sets) < 2048)
})
test('断网：一直是包里那张，不报错', async () => {
  const w = mount(); w.gets[0].r(null); await settle(); await w.go(3000); assert.equal(w.c.data.on, false); assert.ok(w.c.data.small); w.c.gaze({ dz: 1, dx: 1 }); assert.equal(w.left(), 0)
})

/* ---------- 画布那一层：数一数动的时候干了什么 ---------- */
test('动的时候：getImageData、解图、新建画布都是 0；换十次配色画布不越积越多，离开都缩到 1', () => {
  const { createScene } = require(path.join(C, 'run-ground/scene.js')), n = { read: 0, made: 0, load: 0 }, all = []
  const ctx = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'getImageData' ? () => { n.read += 1; return { data: new Uint8ClampedArray(4) } } : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}, set: (t, k, v) => { t[k] = v; return true } })
  const make = (w, h) => { n.made += 1; const c = { width: w, height: h, x: ctx(), getContext() { return this.x } }; all.push(c); return c }, img = { width: 360 * 8, height: 381 * 4 }
  const sheets = () => ({ get: () => img, ready: () => true, failed: () => false, clear() {}, warm() {}, keep() {}, on: () => () => {} })
  let t = 1000; const s = createScene({ base: () => t, make, load: () => { n.load += 1; const im = { width: 175, height: 388 }; Object.defineProperty(im, 'src', { set(v) { if (v) im.onload() } }); return im }, sheets, W: 390, H: 844, pet: 'peng', look: 'survival', pal: 'default', mode: 'duel', scale: 2.4, onView() {}, emit() {} }), x = ctx()
  const die = (i) => ({ x: 195 + i, y: 640, cy: 590 - i / 3, r: 50, up: i / 40, lit: 0.7, main: true, ink: [9, 9, 9], c: [255, 160, 60], q: [0, Math.sin(i / 9), 0, Math.cos(i / 9)], n: 11, t: 11 })
  const run = (k, f) => { for (let i = 0; i < k; i += 1) { t += 16; f(i); s.frame(); s.paint(x) } }
  s.gild(['mid.webp', 'near.webp']); run(30, (i) => s.dice([die(i), die(i + 7)])); /* 两颗骰子的倒影各用一张 */ const a = { ...n }; assert.ok(n.load === 3 && n.made > 3); run(180, (i) => { s.dice([die(i), die(i + 7)]); s.gaze({ dz: i / 200, dx: i / 90 }); s.glow({ die: { x: i / 200, near: 0.9 } }); if (i % 20 === 0) s.ripple({ x: 0, near: 0.9, v: 1 }) }); assert.deepEqual(n, a)
  const live = () => all.filter((c) => c.width > 1).length, was = live(); for (let i = 0; i < 10; i += 1) { s.skin('survival', i % 2 ? 'red' : 'blue'); run(40, (j) => s.dice([die(j)])) } assert.ok(live() <= was + 1, `画布从 ${was} 涨到 ${live()}`)
  s.stop(); assert.equal(live(), 0)
})
test('外壳转给画面的每个方法，画面都真的有', () => {
  const { createScene } = require(path.join(C, 'run-ground/scene.js')), src = fs.readFileSync(path.join(C, 'run-ground/index.js'), 'utf8'), names = [...new Set([...src.matchAll(/_call\('(\w+)'/g)].map((m) => m[1]))]
  const x = new Proxy({}, { get: (t, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true })
  const s = createScene({ base: () => 1, make: (w, h) => ({ width: w, height: h, getContext: () => x }), W: 390, H: 844, pet: 'peng', look: 'paper', pal: 'default', mode: 'duel', onView() {}, emit() {} })
  assert.ok(names.length > 20); assert.deepEqual(names.filter((k) => typeof s[k] !== 'function'), []); s.stop()
})
test('包里垫底的图没有 webp：安卓的 Skyline 画不出来', () => { assert.deepEqual(fs.readdirSync(path.join(C, 'scene-pic/bag')).filter((f) => /webp$/.test(f)), []) })
test('镜头每帧都来报一次：没挪就不算在动，静着的掷骰屏照样换上；一直在挪也最多等两秒', async () => {
  const w = mount(); await w.go(600); w.gets[0].r(A); await settle(); await w.go(40)
  const frames = async (ms, q) => { for (let t = 0; t < ms; t += 20) { w.c.gaze(q(t)); await w.go(20) } }
  await frames(200, (t) => ({ dz: t / 200, dx: 0 })); A.forEach(() => w.c.onLoad()); await frames(300, () => ({ dz: 1, dx: 0 })); assert.equal(w.c.data.on, false); await frames(600, (t) => ({ dz: 1 + (t % 40) / 9000, dx: 0 })); assert.equal(w.c.data.on, true)
  const v = mount(); await v.go(600); v.gets[0].r(A); await settle(); await v.go(40); let i = 0; const on = async (ms) => { for (let t = 0; t < ms; t += 20) { v.c.gaze({ dz: (i += 1) / 10, dx: 0 }); await v.go(20) } }
  await on(100); A.forEach(() => v.c.onLoad()); await on(1100); assert.equal(v.c.data.on, false); await on(500); assert.equal(v.c.data.on, true)
})
test('从进来算起一共只等两秒：摆图、换图两道不各等各的', async () => {
  const w = mount(); let i = 0; const on = async (ms) => { for (let t = 0; t < ms; t += 20) { w.c.gaze({ dz: (i += 1) / 10, dx: 0 }); await w.go(20) } }
  w.gets[0].r(A); await settle(); await on(760); assert.equal(w.c.data.list.length, 3, '一直在动，0.6 秒也摆上'); A.forEach(() => w.c.onLoad()); await on(1100); assert.equal(w.c.data.on, false); await on(300); assert.equal(w.c.data.on, true)
})
