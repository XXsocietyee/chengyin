'use strict'
// 纸：地址表和图对得上；哪种主题铺哪张；接成一圈跟着字滚；图没到底下照旧。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const X = path.join(__dirname, '../../..'), P = require(path.join(X, 'pages/play/utils/story-paper.js')), SKY = require(path.join(X, 'pages/play/utils/story-sky.js')), A = path.join(X, '../docs/dice-audit/story-paper/assets')
const look = (palette, dice) => ({ style: 'PAPER', palette, dice })
const sizeOf = (b) => { const at = b.indexOf('VP8 '); return [b.readUInt16LE(at + 14) & 0x3fff, b.readUInt16LE(at + 16) & 0x3fff] }

test('五色各两张：都在，指纹对得上，不超过 180 KB，宽 1080', () => {
  const want = []
  Object.keys(P.SHEETS).forEach((k) => [[P.paperOf(look(k, true), 390, 844, false).src, [1080, 2520]], [P.paperOf(look(k), 390, 844, true).flat, [1080, 2340]]].forEach(([u, wh]) => {
    const n = path.basename(u), b = fs.readFileSync(path.join(A, n)); want.push(n)
    assert.equal(crypto.createHash('sha256').update(b).digest('hex').slice(0, 8), n.slice(-13, -5), n); assert.ok(b.length <= 180 * 1024, n + ' ' + b.length); assert.deepEqual(sizeOf(b), wh, n)
  }))
  assert.equal(want.length, 10); assert.deepEqual(fs.readdirSync(A).sort(), want.sort(), '多了没人用的图')
})
test('只有纸本；没开掷骰的 WebView 一样东西都不加', () => {
  assert.equal(P.paperOf(look('BLUE'), 390, 844, false), null); assert.equal(P.paperOf({ style: 'CYBER', dice: true }, 390, 844, true), null); assert.equal(P.paperOf(Object.assign(look('BLUE', true), { legacy: true }), 390, 844, true), null)
  assert.match(P.paperOf(look('没有这一色', true), 390, 844).src, /paper-default-sheet/)
  const p = rig({ _look: look('BLUE') }); p._paperSync(); assert.equal(p.sets, 0); assert.deepEqual(p.data, {}, '页面数据多了字段')
})
test('滚到哪都铺得满，头尾接得上', () => {
  for (const [w, h] of [[320, 568], [390, 844], [390, 867], [430, 932], [360, 1000], [768, 1024]]) { const p = P.paperOf(look('RED', true), w, h); assert.ok(p.roll * p.list.length >= p.roll + h + 16, w + '×' + h); assert.ok(Math.abs(p.roll / (w + 16) - 2520 / 1080) < .01) }
})

const rig = (o) => { const p = Object.assign({ data: {}, sets: 0, _look: look('RED', true), setData(q) { this.sets += 1; Object.assign(this.data, q) }, bound: 0, _skyBind() { this.bound += 1 } }, P.methods, o); global.wx = Object.assign({}, global.wx, { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) }); return p }
test('同一张不重写；换了颜色先藏起来，解好了才露', () => {
  const p = rig(); p._paperSync(); p._paperSync(); assert.equal(p.sets, 1); assert.equal(p.data.paperOn, false); p.onPaper(); p.onPaper(); assert.equal(p.sets, 2); assert.equal(p.data.paperOn, true); assert.equal(p.bound, 0, 'WebView 由 wxs 滚')
  p._look = look('BLUE', true); p._paperSync(); assert.equal(p.data.paperOn, false); assert.match(p.data.paper.src, /blue/); p._look = { style: 'CYBER', dice: true }; p._paperSync(); assert.equal(p.data.paper, null)
})
test('Skyline：图一解好就挂上「跟着字滚」，节点重建过也重挂；两头盖字的那层一起', () => {
  const calls = [], p = rig({ _sky: true, _skyBound: { 'pw-paper': 'x', 'pw-bg': 'y' }, _skyTop: { value: 0 }, selectComponent: (s) => (s === '#dice-edge' ? { follow: (t, r) => calls.push(r) } : null) })
  p._paperSync(); p.onPaper(); assert.deepEqual(p._skyBound, { 'pw-bg': 'y' }); assert.equal(p.bound, 1); p.onPaperEdge(); assert.deepEqual(calls, [p.data.paper.roll]); p.data.reducedMotion = true; p.onPaperEdge(); assert.equal(calls.length, 1)
  assert.ok(SKY.LAYERS.some(([id, move]) => id === 'pw-paper' && move === 1))
  const top = { value: 0 }, z = { value: 0 }, at = SKY.layerUpdater(top, z, z, 1, true, p.data.paper.roll, 0, 0), y = (v) => { top.value = v; return Number(/,(-?[\d.]+)px,0/.exec(at().transform)[1]) }
  assert.equal(y(100), -100); assert.equal(y(p.data.paper.roll), 0); assert.equal(y(p.data.paper.roll + 30), -30); assert.equal(y(-20), 20 - p.data.paper.roll)
})
test('页面：纸不靠混合模式和多层背景；Skyline 上原来那层关掉；没到时是透明的', () => {
  const x = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), c = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8')
  assert.match(x, /data-loop="1" data-span="\{\{paper\.roll\}\}"[^>]*id="pw-paper"><view class="pw-paper__s \{\{paperOn \? 'is-on' : ''\}\}"><image wx:for/); assert.equal(x.split('class="pw-flat ').length - 1, 2, '故事页和自由探索的故事流都要')
  assert.match(c, /\.pw-paper__s \{ opacity: 0;/); assert.match(c, /\.play--sky\.look--paper \.look-tex \{ background: none; \}/)
  assert.match(fs.readFileSync(path.join(X, 'pages/play/utils/wxs/story-lines.wxs'), 'utf8'), /st\.span = ds\.span \? ds\.span \* 1 :/)
})
test('两头盖字的那层：每一条里都是同一张纸，一起滚；没有纸时和原来一样分 8 条', () => {
  const V = require(path.join(X, 'pages/playrun/components/story-veil/model.js')), F = path.join(X, 'pages/playrun/components/story-veil/index.js'); let def = null; const old = global.Component; global.Component = (d) => { def = d }
  const w = global.wx; global.wx = Object.assign({}, w, { worklet: { shared: (value) => ({ value }) } }); delete require.cache[F]; require(F); global.Component = old; global.wx = w
  const c = { ...def.methods, data: {}, setData(q, cb) { Object.assign(this.data, q); if (cb) cb() }, moved: [], applyAnimatedStyle(s, f) { this.moved.push([s, f().transform]) } }, e = { top: 150, bottom: 74 }
  def.observers['edge, h, paper'].call(c, e, 844, null); assert.equal(c.data.bands.length, 18); assert.deepEqual(c.data.bands, V.bands(e, 844)); def.observers['edge, h, paper'].call(c, e, 844, {}); assert.equal(c.data.bands.length, 10)
  assert.equal(c.moved.length, 0); c.follow({ value: 1000 }, 947); assert.equal(c.moved.length, 10); assert.ok(c.moved.every(([s, t], i) => s === '#pp' + i && t === 'translateY(-53.0px)'))
  def.observers['edge, h, paper'].call(c, { top: 160, bottom: 74 }, 844, { roll: 947 }); assert.equal(c.moved.length, 20, '两头挪了，新的条没挂上')
})
