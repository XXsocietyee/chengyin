'use strict'
// 代码画的出发底图：同一条线再进页不重画；半路走掉、画不成，建过的画布一块不留；图文件没了才重画
const test = require('node:test'), assert = require('node:assert/strict'), Module = require('node:module')
const own = Module.prototype._compile
Module.prototype._compile = function (src, file) { return own.call(this, /play-fly\.js$/.test(file) ? 'require.async = (p) => Promise.resolve(require(p));' + src : src, file) }
const fly = require('../../pages/play/utils/play-fly.js'), land = require('../../pages/playkit/utils/fly-land.js')
Module.prototype._compile = own
const pen = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : /^create.*(Gradient|Pattern)$/.test(String(k)) ? () => ({ addColorStop() {}, setTransform() {} }) : k === 'getImageData' || k === 'createImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(4 * (w || x) * (h || y)) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })
function phone(o = {}) {
  const w = { made: [], shots: 0, gone: new Set() }
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
    createOffscreenCanvas: ({ width, height }) => { const p = pen(), c = { width, height, getContext: () => p }; w.made.push(c); return c },
    canvasToTempFilePath: ({ success, fail }) => { w.shots += 1; if (o.bad) fail({ errMsg: '存不下' }); else success({ tempFilePath: 'wxfile://' + w.shots }) },
    getFileSystemManager: () => ({ access: ({ path, success, fail }) => (w.gone.has(path) ? fail() : success()) }),
  }
  w.left = () => w.made.filter((c) => c.width > 1 || c.height > 1).length
  return w
}
let topic = 0
const pages = []
test.afterEach(() => { for (const p of pages.splice(0)) { p._playDisposed = true; p._flyFree() } })
const build = (id, look) => Object.assign({}, fly.methods(), { _look: { style: look }, _flyPatchKm() {}, _flyUnder() { return this._flyBleed }, setData(p) { Object.assign(this.data, p) },
  data: { topicId: id, routeFly: {}, nodes: [[121.47, 31.23], [121.48, 31.235], [121.49, 31.24], [121.485, 31.25]].map(([lng, lat]) => ({ lng, lat })) } })
function page(id, look) { const p = build(id, look); pages.push(p); return p }
const go = async (id, look = 'STARDUST') => { const p = page(id, look); p._flyDraw(); await p._flyDrew; return p }

for (const look of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) test(look + '：第二次进页一块画布都不建，图和位置一样', async () => {
  const w = phone(), id = ++topic, a = await go(id, look), n = w.made.length
  assert.ok(n >= 3, a._flyWhy); assert.equal(w.left(), 0); assert.equal(w.shots, 2); assert.ok(a._flyLocal && a._flyBleed.near)
  const b = await go(id, look)
  assert.deepEqual([w.made.length, w.shots, b._flyLocal, b._flyBleed], [n, 2, a._flyLocal, a._flyBleed])
})
test('换一条线、换了外观、图文件没了：重画', async () => {
  const w = phone(), id = ++topic; await go(id); assert.equal(w.shots, 2); const c = await go(id, 'PAPER'); assert.equal(w.shots, 4)
  w.gone.add(c._flyBleed.near); const d = await go(id, 'PAPER'); assert.equal(w.shots, 6); assert.notEqual(d._flyLocal, c._flyLocal); await go(++topic, 'PAPER'); assert.equal(w.shots, 8)
})
test('存不下：不记，画布收干净，下次再画', async () => { const w = phone({ bad: true }), id = ++topic; await go(id); assert.equal(w.left(), 0); const v = phone(); await go(id); assert.equal(v.shots, 2) })
for (const step of [1, 2, 3, 4]) test('画到第 ' + step + ' 步玩家走了：建过的全缩掉', async () => {
  const w = phone(), RF = require('../../pages/play/utils/route-fly.js'), L = RF.layoutFromOrder(6); let n = 0
  await assert.rejects(land.bake({ L, look: 'cyber', seed: '1', view: [390, 844], make: (width, height) => wx.createOffscreenCanvas({ width, height }), rest: async () => { if ((n += 1) === step) throw new Error('走了') } }), /走了/)
  assert.equal(w.left(), 0); if (step > 2) assert.ok(w.made.length > 0)
})

for (const at of [1, 2]) test('导出第 ' + at + ' 张底图时退出：不等原生回调就归还，迟到也不接着导出或缓存', async () => {
  const w = phone(), id = ++topic, p = page(id, 'PAPER')
  let send
  const exporting = new Promise(resolve => {
    wx.canvasToTempFilePath = ({ success }) => {
      const n = ++w.shots, done = () => success({ tempFilePath: 'wxfile://old-' + n })
      if (n === at) { send = done; resolve() } else done()
    }
  })
  p._flyDraw()
  const done = p._flyDrew
  await exporting
  assert.ok(w.left() > 0)
  p._playDisposed = true
  p._flyFree()
  const left = w.left()
  send()
  await done
  assert.equal(left, 0)
  assert.equal(w.shots, at)
  assert.equal(p._flyLocal, '')
  const next = phone()
  await go(id, 'PAPER')
  assert.equal(next.shots, 2)
  assert.equal(next.left(), 0)
})

function story(id, opened = true) {
  const p = page(id, 'PAPER')
  Object.assign(p.data, { dice: { on: true }, chapterFull: opened, chapter: { id: 2 }, order: opened ? 'read' : 'dice' })
  p.data.nodes.forEach((n, i) => { n.nodeId = i + 1; n.done = !i && opened })
  p.data.nextNode = p.data.nodes[1]
  Object.assign(p, { _orderFlies: () => !opened, _chapterOrd: () => 1, _chapterEndFirst: () => false,
    _legOrd: 0, _flyGuard() {}, _flyUnder() { return this._flyBleed || {} },
    setData(patch) { for (const [k, v] of Object.entries(patch)) {
      if (k.startsWith('routeFly.')) this.data.routeFly[k.slice(9)] = v
      else this.data[k] = v
    } } })
  return p
}

for (const how of ['断网', '清单超时']) test('续玩' + how + '不烘图，真正换章才给这一段补底', async () => {
  const w = phone(), p = story(++topic)
  wx.request = o => { if (how === '断网') o.fail({}) }
  p._flyPrep()
  if (how === '清单超时') p._flyDraw()  // play-boot 的两秒兜底
  await p._flyDrew
  assert.equal(w.made.length, 0)
  assert.ok(!p._flyDrawn)
  assert.ok(p._beginChapterLeg())
  await p._flyDrew
  assert.equal(w.shots, 2)
  assert.ok(p.data.routeFly.card.leg && p.data.routeFly.drawn)
  assert.ok(p.data.routeFly.img && p.data.routeFly.bleed.near)
  assert.equal(w.left(), 0)
})

test('按外观、路线复用最近的两张文件，主图或近景失效都重画，不能查文件也重画', async () => {
  const w = phone(), id = ++topic, a = await go(id, 'PAPER')
  await go(id, 'CYBER'); await go(++topic)
  assert.equal((await go(id, 'PAPER'))._flyLocal, a._flyLocal)
  assert.equal(w.shots, 6)
  w.gone.add(a._flyLocal)
  const b = await go(id, 'PAPER')
  assert.equal(w.shots, 8)
  w.gone.add(b._flyBleed.near)
  await go(id, 'PAPER')
  assert.equal(w.shots, 10)
  delete wx.getFileSystemManager
  await go(id, 'PAPER')
  assert.equal(w.shots, 12)
})

test('换账号清缓存，旧账号的导出晚到不落地也不挤掉新图', async () => {
  const w = phone(), id = ++topic, save = wx.canvasToTempFilePath
  let member = 'A', epoch = 1, late
  const make = n => Object.assign(story(n, false), { _playMember: () => member, _capturePlayLoginContext: () => ({ generation: epoch }) })
  const first = make(id); first._flyDraw(); await first._flyDrew
  const old = make(++topic)
  const exporting = new Promise(resolve => { wx.canvasToTempFilePath = o => { late = o; resolve() } })
  old._flyDraw(); await exporting
  member = 'B'; epoch++
  wx.canvasToTempFilePath = save
  const next = make(id); next._flyDraw()
  late.success({ tempFilePath: 'wxfile://old' })
  await Promise.all([old._flyDrew, next._flyDrew])
  assert.ok(next._flyLocal && next._flyLocal !== first._flyLocal)
  assert.ok(!old._flyLocal)
  const again = make(id); again._flyDraw(); await again._flyDrew
  assert.equal(again._flyLocal, next._flyLocal)
  member = 'A'; epoch++
  const back = make(id); back._flyDraw(); await back._flyDrew
  assert.notEqual(back._flyLocal, first._flyLocal)
  assert.equal(w.shots, 6)
})

test('同一组画布跨主题复用，导出前不让别人改写，最后一页退出后再建一组', async () => {
  const w = phone(), a = story(++topic, false), b = story(++topic, false)
  let late
  const save = wx.canvasToTempFilePath
  const exporting = new Promise(resolve => { wx.canvasToTempFilePath = o => { late = o; resolve() } })
  a._flyDraw(); await exporting
  const n = w.made.length, dims = [late.canvas.width, late.canvas.height]
  assert.ok(n > 2)
  wx.canvasToTempFilePath = save
  b._flyDraw()
  await new Promise(ok => setTimeout(ok, 160))
  assert.equal(w.shots, 0)
  assert.deepEqual([late.canvas.width, late.canvas.height], dims)
  save(late)
  await Promise.all([a._flyDrew, b._flyDrew])
  assert.equal(w.made.length, n)
  assert.equal(w.shots, 4)
  a._playDisposed = true; a._flyFree()
  const c = story(++topic, false); c._look.style = 'CYBER'; c._flyDraw(); await c._flyDrew
  assert.equal(w.made.length, n)
  for (const p of [b, c]) { p._playDisposed = true; p._flyFree() }
  assert.equal(w.left(), 0)
  const d = story(++topic, false); d._flyDraw(); await d._flyDrew
  assert.equal(w.made.length, n * 2)
})

test('两页同时要同一份，排队者复用刚导出的图；排队时退出不再建板', async () => {
  const w = phone(), id = ++topic
  const a = story(id, false), b = story(id, false), c = story(++topic, false)
  a._flyDraw(); b._flyDraw(); c._flyDraw()
  c._playDisposed = true; c._flyFree()
  await Promise.all([a._flyDrew, b._flyDrew, c._flyDrew])
  assert.equal(w.shots, 2)
  assert.ok(a._flyLocal && a._flyLocal === b._flyLocal && !c._flyLocal)
  assert.equal(w.left(), 0)
})

for (const how of ['内存告警', '近景被清']) test('同一页' + how + '后断网换章，重新核文件再交给飞越', async () => {
  const w = phone(), p = story(++topic, false)
  p._flyDraw()
  await p._flyDrew
  const img = p._flyLocal, close = p._flyBleed.near
  p.data.nodes[0].done = true
  p.data.netOff = true
  if (how === '内存告警') {
    require('../../pages/playkit/utils/play-memory.js').relieve(p, 10, true)
    assert.equal(p._flyLocal, '')
  } else w.gone.add(close)
  assert.ok(p._beginChapterLeg())
  await p._flyDrew
  const f = p.data.routeFly
  assert.ok(f.img && f.bleed.near)
  if (how === '内存告警') { assert.equal(f.img, img); assert.equal(w.shots, 2) }
  else { assert.notEqual(f.bleed.near, close); assert.equal(w.shots, 4) }
})
