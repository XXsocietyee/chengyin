'use strict'
const { test, mock } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const X = path.join(__dirname, '../../..'), A = path.join(X, 'pages/playrun/components/story-air'), M = require(A + '/model.js'), V = require(path.join(X, 'pages/playrun/components/story-veil/model.js'))
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), near = (a, b, e, why) => assert.ok(Math.abs(a - b) <= e, `${why || ''} ${a} 应是 ${b}`)
const g = (u) => ({ u, y: 0, h: 400 }), W = 390, H = 844, base = { k: 'sky', W, H, bg: 'x' }
const AIR = {
  雷暴: { ...base, far: g('f'), near: g('n'), flash: { u: 'l', w: 450 } }, 雪: { ...base, far: g('f'), near: g('n') }, 雨: { ...base, far: g('f'), near: g('n') }, 雾: { ...base, haze: g('h') },
  晴: { ...base, rays: 'r', motes: { w: 430, slow: 'a', fast: 'b' }, leaf: 'red' }, 星尘: { k: 'star', W, H, tone: 'rgb(1,2,3)', star: '235,240,255', neb: { u: 'n', w: 900, h: 1500 }, stars: ['a', 'b'] }, 纸本: { k: 'paper', W, H, light: false },
}

/** 真的 index.js，挂在假的组件上；t.left() = 还有几个没到点的定时器 */
function rig(t) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 })
  const real = { s: global.setTimeout, c: global.clearTimeout }, on = new Set()
  global.setTimeout = (f, ms) => { const id = real.s(() => { on.delete(id); f() }, ms); on.add(id); return id }; global.clearTimeout = (id) => { on.delete(id); real.c(id) }
  t.after(() => { global.setTimeout = real.s; global.clearTimeout = real.c; mock.timers.reset() })
  for (const f of ['clock', 'engine', 'flash', 'index']) delete require.cache[require.resolve(A + '/' + f + '.js')]
  let def; global.Component = (d) => { def = d }; require(A + '/index.js')
  const mount = (props) => {
    const c = Object.assign({ data: { ...JSON.parse(JSON.stringify(def.data)), air: null, tilt: '', stop: false, part: '', off: false, ...props }, sets: 0, lit: [] }, def.methods)
    c.setData = (d) => { c.sets += 1; Object.keys(d).forEach((k) => { if (k.startsWith('s.')) c.data.s[k.slice(2)] = d[k]; else c.data[k] = d[k] }) }
    c.animate = (sel, frames, ms) => c.lit.push([sel, frames, ms]); c.clearAnimation = () => {}
    c.set = (k, v) => { c.data[k] = v; def.observers[k].call(c, v) }; c.life = (k) => def.lifetimes[k].call(c); c.page = (k) => def.pageLifetimes[k].call(c); c.life('attached'); return c
  }
  return { mount, left: () => on.size, go: (ms) => { for (let i = 0; i < ms; i += 20) mock.timers.tick(20) } }
}
const xOf = (s) => Number(/translate\((-?[\d.]+)px/.exec(s)[1])

test('进题、切后台、离开页面：停在那一帧，一个定时器都不留；回来接着走', (t) => {
  const r = rig(t)
  for (const [name, air] of Object.entries(AIR)) {
    const c = r.mount({ air }); r.go(3000); if (name !== '纸本') assert.ok(r.left() > 0, name)
    for (const [off, on] of [[() => c.set('stop', true), () => c.set('stop', false)], [() => c.page('hide'), () => c.page('show')]]) {
      off(); assert.equal(r.left(), 0, name + ' 停了还有定时器'); const was = JSON.stringify(c.data.s), n = c.sets; r.go(5000); assert.equal(c.sets, n); assert.equal(JSON.stringify(c.data.s), was)
      assert.ok(!/transition-duration:[1-9]/.test(was), name + ' 停了还在过渡'); on(); r.go(200); if (name !== '纸本') assert.ok(r.left() > 0, name + ' 回来没接着走')
    }
    c.life('detached'); assert.equal(r.left(), 0, name + ' 离开以后还有定时器')
  }
})

test('云、霾、光芒停在网页那一刻该在的地方', (t) => {
  const r = rig(t), c = r.mount({ air: AIR.雷暴 }); r.go(20000); c.set('stop', true)
  near(xOf(c.data.s.far), -(20 + M.FROM) * 4, 0.5); near(xOf(c.data.s.near), -(20 + M.FROM) * 9, 0.5); c.life('detached')
  const h = r.mount({ air: AIR.雾 }); const from = xOf(h.data.s.haze); r.go(4000); h.set('stop', false); h.set('stop', true); assert.ok(from > -W)
  h.life('detached')
  const s = r.mount({ air: AIR.雷暴 }); r.go(200000); s.set('stop', true); const x = xOf(s.data.s.near); assert.ok(x <= 0 && x >= -W * 2, '走完一圈回到头'); s.life('detached')
})

test('不逐帧写：十秒里写样式的次数很少', (t) => {
  const r = rig(t)
  for (const [name, air] of Object.entries(AIR)) { const c = r.mount({ air }); r.go(1000); c.sets = 0; r.go(10000); assert.ok(c.sets <= (name === '晴' ? 70 : 30), name + ' 写了 ' + c.sets); c.life('detached') }
})

test('闪电：亮的是画面上有的那一层；任何一秒里最多亮三下', (t) => {
  const r = rig(t), c = r.mount({ air: AIR.雷暴 }); r.go(60000)
  const has = M.build(AIR.雷暴, '').list.map((x) => '.sa__' + x.k), seen = new Set(c.lit.map((x) => x[0])); seen.forEach((s) => assert.ok(has.includes(s), s)); assert.equal(seen.size, 2); c.life('detached')
  const wxml = read('pages/playrun/components/story-air/index.wxml'); assert.match(wxml, /item\.k === 'flash' \|\| item\.k === 'glow' \? 'sa__' \+ item\.k/)
  for (let n = 0; n < 20; n += 1) {
    const next = M.storm(5), at = []; let glow = 0
    for (let e = next(); e.at < 300; e = next()) { if (e.kind === 'glow') { glow += 1; at.push(e.at) } else e.beats.forEach((b) => at.push(e.at + b)) }
    at.sort((a, b) => a - b); at.forEach((x, i) => assert.ok(at[i + 3] === undefined || at[i + 3] - x > 1, '一秒里亮了四下')); assert.ok(glow > 60)
    const k = M.curve([0, 0.12, 0.3]); assert.deepEqual([k[0], k[1], k[k.length - 1]], [[0, 1], [30, 1], [500, 0]]); k.forEach((q, i) => assert.ok(!i || q[0] >= k[i - 1][0]))
  }
})

test('打闪压得住：浅色字盖到 6 倍以内就不再亮，深色字随它亮', () => {
  const { most, lum, mix } = require(path.join(X, 'pages/playrun/story/air.js')), F = [205, 214, 255], ink = [228, 231, 233]
  for (const b of [[9, 13, 24], [30, 38, 58], [59, 68, 92]]) { const a = most(b, F, ink, 6.4, 0.62); assert.ok(a > 0.05 && a <= 0.62); assert.ok((lum(ink) + 0.05) / (lum(mix(b, F, a)) + 0.05) >= 6.39) }
  assert.equal(most([200, 200, 200], F, [20, 32, 43], 6.4, 0.62), 0.62)
})

test('星星：三段接得上，近一倍快一倍，和样式里的曲线差不到百分之二', () => {
  for (let i = 1; i < M.STEPS; i += 1) near(M.star(i).a.s, M.star(i - 1).b.s, 1e-9)
  let ms = 0; for (let i = 0; i < M.STEPS; i += 1) ms += M.star(i).ms; near(ms, 30000, 1)
  const c = /--cy-ease-star-fly:\s*cubic-bezier\(([^)]+)\)/.exec(read('style/tokens.wxss'))[1].split(',').map(Number), at = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t
  for (let t = 0; t <= 1; t += 0.1) near(at(c[1], c[3], t), M.fly(at(c[0], c[2], t)), 0.02)
})

test('纸上的光：正中和原来那道一样，歪到头走四分之一；用故事页已有的倾斜，不自己听', () => {
  assert.deepEqual(M.light(0), ['transform:scaleY(1.000)', 'transform:scaleY(1.000)']); assert.deepEqual(M.light(1), ['transform:scaleY(1.500)', 'transform:scaleY(0.500)']); assert.deepEqual(M.light(-3), M.light(-1))
  for (const f of ['index', 'model', 'engine', 'flash', 'clock']) assert.doesNotMatch(read(`pages/playrun/components/story-air/${f}.js`), /DeviceMotion|Accelerometer|Gyroscope|setInterval|requestAnimationFrame/)
})

test('节点最多多 12 个（连组件自己），同时在动的不超过 4 层', () => {
  for (const [name, air] of Object.entries(AIR)) {
    const { list } = M.build(air, ''), n = 2 + list.reduce((q, x) => q + (x.light ? 3 : x.kid ? 2 : 1), 0); assert.ok(n <= 12, name + ' ' + n)
    const moving = list.filter((x) => x.k !== 'bg' && !/^leaf/.test(x.k) && x.k !== 'glow').length + (name === '晴' ? 1 : 0); assert.ok(moving <= 4, name + ' ' + moving)
  }
})

test('Skyline 盖两头：纸不拉伸，跟着正文一正一反地滚；每一处都落在图里', () => {
  const rows = V.bands({ top: 174, bottom: 153 }, H), p = V.paint(rows, { look: 'paper', H, img: 'u', tone: 'rgb(0,0,0)', air: AIR.纸本 })
  p.forEach((b) => { assert.match(b.im, /left:-8px;width:calc\(100vw \+ 16px\);top:0;height:844px/) })
  near(p.reduce((n, b) => n + b.h, 0), rows.reduce((n, b) => n + b.h, 0), 0.1)
  for (let top = 0; top < 4000; top += 37) for (const b of p) { const s = V.sheet(b.y, b.h, H, top, 0); assert.ok(s.y <= 0 && s.y >= -(H - b.h) - 0.01) }
  assert.deepEqual([V.sheet(0, 10, H, 100, 0), V.sheet(0, 10, H, H + 100, 0)], [{ y: -100, flip: 1 }, { y: -100, flip: -1 }])
  // 界面线程里那一份和 model.js 的一样
  global.wx = Object.assign({}, global.wx, { worklet: { shared: (v) => ({ value: v }), Easing: {} } }); let def; global.Component = (d) => { def = d }; const f = path.join(X, 'pages/playrun/components/story-veil/index.js'); delete require.cache[f]; require(f)
  const got = {}, c = Object.assign({ data: { bands: p, look: 'paper', h: H }, applyAnimatedStyle: (s, fn) => { got[s] = fn } }, def.methods), top = { value: 1234 }; c.follow({ top, gx: { value: 0 }, gy: { value: 0 } })
  p.forEach((b, i) => { const s = V.sheet(b.y, b.h, H, 1234, 0); assert.equal(got['#sv' + i]().transform, `translate(0.0px,${s.y.toFixed(1)}px) scaleY(${s.flip})`.replace('translate(0.0', got['#sv' + i]().transform.startsWith('translate(-0.0') ? 'translate(-0.0' : 'translate(0.0')) })
  delete global.wx.worklet
  assert.equal(V.paint(rows, { look: 'stardust', H, img: 'u', tone: 't', air: AIR.星尘 }).length, 2)
})

test('减弱动态、低端机不烘；没画完就离开，画布和定时器都收回；换了天气先撤掉旧的', async () => {
  const { createAir } = require(path.join(X, 'pages/playrun/story/air.js')), world = require(path.join(X, 'pages/play/utils/proto-world.js')), made = []
  const ctx = new Proxy({}, { set: () => true, get: (t, k) => (...a) => (/Gradient$/.test(k) ? { addColorStop() {} } : /ImageData$/.test(k) && k !== 'putImageData' ? { data: new Uint8ClampedArray((a.length > 2 ? a[2] * a[3] : a[0] * a[1]) * 4).fill(30) } : undefined) })
  global.wx = Object.assign({}, global.wx, { getWindowInfo: () => ({ windowWidth: W, windowHeight: H }), createOffscreenCanvas: (o) => { const c = { width: o.width, height: o.height, was: [o.width, o.height], getContext: () => ctx }; made.push(c); return c }, canvasToTempFilePath: (o) => setTimeout(() => o.success({ tempFilePath: 'p' + made.length }), 1) })
  const page = (d) => ({ data: { dice: {}, ...d }, _diceSet(p) { Object.assign(this.data.dice, p) } }), ink = [228, 231, 233], wait = (ms) => new Promise((k) => setTimeout(k, ms)), look = { style: 'SURVIVAL', palette: 'DEFAULT' }
  for (const d of [{ reducedMotion: true }, { liteDevice: true }]) for (const style of ['SURVIVAL', 'STARDUST', 'PAPER']) { const p = page(d), a = createAir({ world, page: p, sky: () => false }); a.sync('k', { style }, 'storm', ink); await wait(30); if (style === 'STARDUST') { await wait(700); assert.equal(p.data.dice.air.k, 'calm'); assert.deepEqual(Object.keys(M.build(p.data.dice.air, '').tracks), [], '不动'); assert.ok(made.every((c) => c.width === 0 && c.was[0] <= 1365 && c.was[1] <= 1365)); a.free(); made.length = 0; continue } assert.equal(p.data.dice.air, undefined); assert.equal(made.length, 0) }
  const p = page(), a = createAir({ world, page: p, sky: () => false }); a.sync('k', look, 'storm', ink); await wait(560); assert.ok(made.length > 0); a.free(); const n = made.length; await wait(300); assert.equal(made.length, n); assert.ok(made.every((c) => c.width === 0)); assert.equal(p.data.dice.air, undefined)
  for (const [style, kind] of [['SURVIVAL', 'storm'], ['SURVIVAL', 'clear'], ['SURVIVAL', 'fog'], ['STARDUST', 'storm']]) { made.length = 0; const q = page(), b = createAir({ world, page: q, sky: () => true }); b.ends({ top: 150, bottom: 150 }); b.sync(style + kind, { style, palette: 'DEFAULT' }, kind, ink); await wait(1500); assert.ok(q.data.dice.air, style + kind); assert.ok(made.every((c) => c.was[0] <= 1365 && c.was[1] <= 1365), '画布一边超过 1365'); b.sync('换了', { style, palette: 'DEFAULT' }, kind, ink); assert.equal(q.data.dice.air, null); b.free(); assert.ok(made.every((c) => c.width === 0)) }
})

test('没开掷骰：页面上不放这一层，不取这份代码，样式只认 look-dice', async () => {
  const wxml = read('pages/play/index.wxml'); assert.equal((wxml.match(/<story-air/g) || []).length, 1); assert.match(wxml, /<story-air wx:if="\{\{dice\.air\}\}"/)
  assert.match(wxml, /\{\{dice\.edge \? 'is-edge' : ''\}\}\{\{dice\.air \? ' is-air' : ''\}\} /)   // 没开时连空格都不多
  read('pages/play/index.wxss').split('\n').filter((l) => /is-air/.test(l)).forEach((l) => assert.match(l, /^\.play\.look-dice/))
  const { open, sleep } = require('../story-page/kit.js'), w = await open({ dice: false, look: { style: 'SURVIVAL', palette: 'DEFAULT' } }); await w.enter(); await sleep(80)
  assert.equal(w.page.data.dice.air, undefined); assert.equal(w.page._diceLook, undefined); w.close()
})
