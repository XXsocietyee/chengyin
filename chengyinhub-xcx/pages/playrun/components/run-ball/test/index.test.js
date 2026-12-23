'use strict'
// 把 index.js 放进假的 wx 里跑：监听、定时器、画面帧一个都不能剩
const test = require('node:test'), assert = require('node:assert'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm')
const { RUN, reply } = require('../demo.js')

function world(opt = {}) {
  const w = { acc: new Set(), mot: new Set(), accOn: 0, motOn: 0, raf: new Map(), timers: new Set(), t: 0, id: 0, order: [], sizes: [] }
  const ctx = () => new Proxy({ canvas: {} }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true } })
  w.cv = { getContext: () => (opt.noCanvas ? null : ctx()), requestAnimationFrame(f) { const i = ++w.id; w.raf.set(i, f); return i }, cancelAnimationFrame(i) { w.raf.delete(i) } }
  const wx = w.wx = {
    getWindowInfo: () => ({ pixelRatio: 3 }), createOffscreenCanvas: () => ({ getContext: ctx }),
    startAccelerometer() { w.accOn++; w.order.push('acc.start') }, stopAccelerometer() { w.accOn = 0 }, onAccelerometerChange(f) { w.acc.add(f); w.order.push('acc.on') }, offAccelerometerChange(f) { w.acc.delete(f) },
  }
  if (!opt.noMotion) Object.assign(wx, { startDeviceMotionListening() { w.motOn++; w.order.push('mot.start') }, stopDeviceMotionListening() { w.motOn = 0 }, onDeviceMotionChange(f) { w.mot.add(f); w.order.push('mot.on') }, offDeviceMotionChange(f) { w.mot.delete(f) } })
  let def = null; const f = path.join(__dirname, '../index.js')
  vm.runInThisContext('(function (require, wx, Component) {' + fs.readFileSync(f, 'utf8') + '\n})', { filename: f })((n) => require(path.join(__dirname, '..', n)), wx, (d) => { def = d })
  const c = { ...def.methods, data: { ...JSON.parse(JSON.stringify(def.data)) }, ev: [] }
  Object.keys(def.properties).forEach((k) => { c.data[k] = def.properties[k].value })
  c.setData = function (o, cb) { Object.keys(o).forEach((k) => { const p = k.split('.'); if (p[1]) this.data[p[0]][p[1]] = o[k]; else this.data[k] = o[k] }); if (cb) cb() }
  c.triggerEvent = function (n, d) { this.ev.push([n, d]); if (opt.on) opt.on(n, d) }
  c.createSelectorQuery = () => ({ select() { return this }, boundingClientRect() { this.r = { left: 0, top: 0, width: 390, height: 844 }; return this }, fields() { this.r = { node: opt.noCanvas ? null : w.cv }; return this }, exec(cb) { cb([this.r]) } })
  w.c = c
  w.set = (o) => { Object.assign(c.data, o); Object.keys(o).forEach((k) => def.observers[k] && def.observers[k].call(c, o[k])) }
  w.life = (n) => def.lifetimes[n].call(c); w.page = (n) => def.pageLifetimes[n].call(c)
  w.run = (ms) => { for (let i = 0; i < ms; i += 16) { w.t += 16; const q = [...w.raf.values()]; w.raf.clear(); q.forEach((g) => g(w.t)) } }
  w.of = (n) => c.ev.filter((e) => e[0] === n).map((e) => e[1])
  w.clean = (m) => { assert.equal(w.raf.size, 0, '画面帧 ' + m); assert.equal(w.acc.size + w.mot.size, 0, '监听 ' + m); assert.equal(w.accOn + w.motOn, 0, '感应没停 ' + m); assert.equal(c._t || null, null) }
  w.life('attached'); return w
}
const touch = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })

test('从头到尾：撞满发 heal，回执到了 done，收干净', () => {
  const w = world(); w.set({ run: RUN.hp }); w.set({ show: true }); assert.equal(w.accOn, 1); assert.equal(w.motOn, 1)
  assert.deepEqual(w.order, ['acc.start', 'acc.on', 'mot.start', 'mot.on'], '先 start 再挂监听')
  assert.ok(w.cv.width <= 1365 && w.cv.height <= 1365); w.run(60000)
  const a = w.of('act'); assert.equal(a[0].type, 'heal'); assert.equal(w.of('done').length, 0)
  const r = reply(RUN.hp, a[0].payload); w.set({ run: r }); w.set({ run: r }); w.run(1700); assert.equal(w.c.data.vis, false, '先淡出'); assert.equal(w.of('done').length, 0); w.run(400); assert.equal(w.of('done').length, 1); assert.equal(w.c.data.on, false); w.clean('done 以后')
  const q = w.of('cue').filter((e) => e.who === 'page'); assert.deepEqual(q.map((e) => e.args[0]), [true, false])
})
test('30 次进出，什么都不剩', () => {
  const w = world()
  for (let i = 0; i < 30; i++) { w.set({ run: [RUN.hp, RUN.sta, RUN.all][i % 3], reduced: i % 5 === 4 }); w.set({ show: true }); w.run(200 + i * 90); if (i % 3 === 0) { w.page('hide'); w.clean('后台 ' + i); w.run(500); w.page('show') } w.run(100); if (i % 2) w.set({ show: false }); else { w.life('detached'); w.clean('离开 ' + i); w.life('attached'); w.set({ show: false }) } w.clean('第 ' + i) }
  assert.equal(w.of('done').length, 0)
})
test('切后台停掉感应和画面，回来接着撞，进度还在', () => {
  const w = world(); w.set({ run: RUN.sta }); w.set({ show: true }); w.run(6000); const n = w.c._game.left; assert.ok(n < 9)
  w.page('hide'); w.clean('后台'); w.run(60000); w.page('show'); assert.equal(w.accOn, 1); assert.equal(w.motOn, 1); assert.equal(w.c._game.left, n); w.run(60000); assert.equal(w.of('act')[0].payload.what, 'sta')
})
test('没有任何感应：按住来回晃也能撞满', () => {
  const w = world({ noMotion: true }); delete w.wx.startAccelerometer; w.set({ run: RUN.hp }); w.set({ show: true })
  const now = Date.now; let t = 1e6; Date.now = () => t
  try { w.c.onDown(touch(195, 400)); for (let i = 0; i < 4000 && !w.of('act').length; i++) { t += 16; w.c.onMove(touch(195 + Math.sin(i / 5) * 90, 400 + Math.cos(i / 7) * 60)); w.run(16) } w.c.onUp({ touches: [] }) } finally { Date.now = now }
  assert.equal(w.of('act').length, 1); assert.ok(w.of('feel').some((e) => e.name === 'drag'))
})
test('没归零、没开掷骰：什么都不出现；中途急停：收干净并 done', () => {
  const w = world(); w.set({ run: RUN.off }); w.set({ show: true }); assert.equal(w.c.data.on, false); w.clean('没开')
  w.set({ run: RUN.hp }); assert.equal(w.c.data.on, true); w.run(900); w.set({ run: RUN.off }); w.clean('急停'); assert.equal(w.of('done').length, 1)
})
test('画布拿不到：直接去恢复，不把人卡住', (c, done) => {
  const w = world({ noCanvas: true }); w.set({ run: RUN.hp }); w.set({ show: true }); assert.equal(w.of('act')[0].type, 'heal')
  w.set({ run: reply(RUN.hp, w.of('act')[0].payload) }); setTimeout(() => { assert.equal(w.of('done').length, 1); w.clean('没画布'); done() }, 2600)
})
test('宠物不写死：代码和句子里没有阿蓬；替身用传进来的名字', () => {
  const d = path.join(__dirname, '..')
  ;['index.js', 'index.wxml', 'engine/game.js', 'engine/sim.js', 'engine/draw.js', 'engine/layout.js'].forEach((f) => assert.ok(!fs.readFileSync(path.join(d, f), 'utf8').includes('阿蓬'), f))
  const w = world(); w.set({ run: RUN.hp, pet: 'mian', petName: '绵绵', stub: true }); w.set({ show: true }); assert.equal(w.c.data.pose.pet, '绵绵'); w.set({ show: false })
})
