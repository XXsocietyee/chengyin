'use strict'
// 新装第一次点：票夹那半刚备好就飞。故事页的代码留到飞到停下来的地方再跑，不让它挡在起飞前面（挡久了过 6 秒就退成短版，进场整段不演）。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const E = path.join(__dirname, '../../subpackagePass/enter')
const tick = async () => { for (let i = 0; i < 4; i += 1) await new Promise((f) => setImmediate(f)) }

function world(t, missing) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const seen = []
  const cv = () => ({ width: 1, height: 1, getContext: () => gl, requestAnimationFrame: (f) => setTimeout(f, 16), drawImage() {} })
  const two = { drawImage() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, getImageData: () => ({ data: new Uint8Array(32) }) }
  const gl = new Proxy({}, { get: () => () => ({}) })
  const make = () => ({ width: 1, height: 1, getContext: () => two })
  const R = require(path.join(E, 'run.js'))
  const fakeRun = Object.assign({}, R, { has: () => true, kit: () => ({ HAND: 100, STAY: 50, front: async () => ({ draw() {}, off() {} }) }), play: o => { seen.push('飞'); seen.ready = o.ready; return { stop() {}, back() {}, fast() {} } } })
  // 故事页的代码：每一份跑 9 毫秒（用真时钟垫），一次只能跑一份
  const ahead = { pack: async () => true, has: name => name !== missing, warm: async (rest) => { if (missing) return new Promise(() => {}); for (let i = 0; i < 40; i += 1) { await rest(); seen.push('码') } }, warmed: false }
  const fake = { './run.js': fakeRun, './ahead.js': ahead, './stuff.js': { early() {}, palOf: () => 'default', stuff: async () => ({}) }, './page-shot.js': { MOST: 1365, shot: async () => ({ canvas: cv(), boxes: [{ x: 0, y: 0, w: 10, h: 10 }] }) }, './sides.js': { cut: () => cv() }, './hand.js': { create: () => ({ stop() {}, tilt() {}, touch: {} }) }, '../../utils/pet-choice.js': { current: () => 'peng' } }
  const was = [global.wx, global.getApp]; t.after(() => { [global.wx, global.getApp] = was })
  global.getApp = () => ({ globalData: {} })
  const q = { in: () => q, select: () => ({ fields: () => q }), selectAll: () => q, exec: (f) => f([{ node: cv() }]) }
  global.wx = { getWindowInfo: () => ({ windowWidth: 4, windowHeight: 4, pixelRatio: 1 }), createOffscreenCanvas: make, canvasToTempFilePath: (o) => o.success({ tempFilePath: 'a.png' }), createSelectorQuery: () => q }
  const m = new Module(path.join(E, 'wallet.js')); m.filename = path.join(E, 'wallet.js'); m.paths = []
  const real = m.require.bind(m); m.require = (k) => fake[k] || real(k)
  m._compile(fs.readFileSync(m.filename, 'utf8'), m.filename)
  const page = { data: { ticketList: [{ wKey: 'a', id: 1, wEnter: 'PAPER', wLook: '{}', ownerId: 1 }], currentSwiperTicket: 0, glassOn: true, glassWant: true, navTop: 0, navH: 0 }, _glass: { dpr: 1 }, setData(o, f) { Object.assign(this.data, o); if (f) f() }, _enterLift() {}, _enterBar() {}, _enterDrop: () => Promise.resolve() }
  return { seen, page, W: m.exports.create(page), go: async (ms) => { for (let n = 0; n < ms; n += 16) { t.mock.timers.tick(16); await tick() } } }
}

for (const missing of ['run', 'warm', 'play']) test('飞到交接前只需要正文包：挂住的是 ' + missing, async t => {
  const w = world(t, missing)
  w.W.go('/play', () => assert.fail('不应退到普通开页'))
  await w.go(1200)
  w.seen.ready(50)
  await w.go(1000)
  assert.equal(w.seen.ready(50), missing !== 'play')
})

test('空闲预热不回话也能按开始，完整进场照演', async t => {
  const w = world(t, 'warm')
  w.W.arm(); await w.go(1500)
  w.W.go('/play', () => assert.fail('不应退到普通开页'))
  await w.go(500)
  assert.equal(w.seen[0], '飞')
})

test('点了在等：备好就飞，故事页的代码不挡在起飞前面', async (t) => {
  const w = world(t)
  w.W.go('/play', () => assert.fail('不该照平常开页'))
  await w.go(2000)
  assert.equal(w.seen[0], '飞', w.seen.slice(0, 5).join())
})
test('备到一半、正在跑故事页的代码时点了：放下代码先飞', async (t) => {
  const w = world(t)
  w.W.arm()
  for (let n = 0; n < 200 && !w.seen.includes('码'); n += 1) await w.go(16)
  const before = w.seen.length
  assert.ok(before > 0 && before < 40, '要停在跑代码的半路：' + before)
  w.W.go('/play', () => assert.fail('不该照平常开页'))
  await w.go(2000)
  assert.ok(w.seen.indexOf('飞') <= before + 1, '点了以后还跑了 ' + (w.seen.indexOf('飞') - before) + ' 份才飞')
})

for (const early of [true, false]) test('点了开始且票已停稳：不再等空闲计时，提前备过 ' + early, async t => {
  const w = world(t)
  if (early) w.W.arm()
  await w.go(32)
  w.W.go('/play', () => assert.fail('不应退到普通开页'))
  await w.go(400)
  assert.deepEqual([...w.seen], ['飞'])
  await w.go(640)
  assert.deepEqual([...w.seen], ['飞'], '原计时不能再起飞一次')
})
