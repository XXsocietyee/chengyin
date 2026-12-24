'use strict'
const { test } = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs')
const X = path.join(__dirname, '../../..'), G = require(path.join(X, 'pages/playrun/story/ground.js')), world = require(path.join(X, 'pages/play/utils/proto-world.js'))
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), PALS = ['DEFAULT', 'RED', 'YELLOW', 'BLUE', 'WHITE']

test('没开掷骰：每一套画布收到的调用和改动前一字不差', () => {
  assert.deepEqual(require('./trace.js').all(X), require('./trace.base.json'))
})

test('没开掷骰：不取这份画法，漂浮物还是原来那一份，样式里不多一个字', () => {
  const play = read('pages/play/utils/play-look.js')
  assert.equal(play.split('(this._diceDots || protoWorld.dotsFor)(').length, 3)
  assert.doesNotMatch(play + read('pages/play/utils/proto-world.js'), /ground\.js/)
  for (const k of ['star', 'xmas', 'snow', 'rain', 'pour']) assert.ok(world.dotsFor(k).every((d) => !('s' in d)))
  assert.ok(read('pages/play/index.wxml').includes("opacity:{{item.o}}{{item.s || ''}}\""))
  const mine = read('pages/play/index.wxss').split('\n').filter((l) => /d_paper 的斜光|没有这层玻璃/.test(l))
  assert.equal(mine.length, 2); mine.forEach((l) => l.split('{')[0].split(',').forEach((s) => assert.match(s, /\.play\.look-dice/)))
})

/** base.html:5793-5797 原样算一块，回明暗的标准差 */
function web(P, r) {
  const W = 300, H = 300, hgt = new Float32Array(W * H); let sq = 0, n = 0; for (let i = 0; i < hgt.length; i += 1) hgt[i] = r()
  for (let yy = 1; yy < H - 1; yy += 1) for (let xx = 1; xx < W - 1; xx += 1) { const i = yy * W + xx; hgt[i] = (hgt[i] * 2 + hgt[i - 1] + hgt[i + 1] + hgt[i - W] + hgt[i + W]) / 6 }
  for (let yy = 2; yy < H - 2; yy += 1) for (let xx = 2; xx < W - 2; xx += 1) { const i = yy * W + xx, sh = (hgt[i - W - 1] - hgt[i + W + 1]) * P.grain * 4 + (r() - 0.5) * P.grain; sq += sh * sh; n += 1 }
  return Math.sqrt(sq / n)
}
test('纸齿：四边接得上，明暗两边一样多，起伏和网页一样', () => {
  let a = 5; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647 }
  for (const p of PALS) {
    const P = world.PAPER[p], n = G.TILE, d = new Uint8ClampedArray(n * n * 4); G.tooth(d, n, P, r)
    // 每个像素比纸色亮多少
    const at = (x, y) => { const j = (((y + n) % n) * n + (x + n) % n) * 4; assert.equal(d[j + 3], 255); return [0, 1, 2].map((c) => d[j + c] - P.base[c]) }
    let sum = 0, sq = 0, seam = 0, inner = 0
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) { const v = at(x, y); assert.ok(v[0] === v[1] && v[0] === v[2], '三个颜色变得一样多，不偏色'); sum += v[0]; sq += v[0] * v[0] }
    for (let i = 0; i < n; i += 1) { seam += Math.abs(at(n - 1, i)[0] - at(0, i)[0]) + Math.abs(at(i, n - 1)[0] - at(i, 0)[0]); inner += Math.abs(at(100, i)[0] - at(101, i)[0]) + Math.abs(at(i, 100)[0] - at(i, 101)[0]) }
    assert.ok(Math.abs(sum / n / n) < 0.05 * P.grain, p + ' 平均不变亮也不变暗')
    const want = Math.hypot(web(P, r), Math.sqrt(1 / 12)), got = Math.sqrt(sq / n / n)
    assert.ok(Math.abs(got / want - 1) < 0.04, `${p} 起伏 ${got.toFixed(2)}，网页 ${want.toFixed(2)}`)
    assert.ok(seam / inner < 1.35 && seam / inner > 0.7, p + ' 接缝处的起伏和中间一样')
  }
})

function canvases() {
  const made = []; global.wx = Object.assign({}, global.wx, { createOffscreenCanvas(o) {
    const c = { width: o.width, height: o.height, was: [o.width, o.height], put: [], got: 0 }; made.push(c)
    const x = new Proxy({}, { set: () => true, get: (t, k) => (...a) => { if (/Gradient$/.test(k)) return { addColorStop() {} }; if (k === 'createImageData') return { data: new Uint8ClampedArray(a[0] * a[1] * 4), width: a[0], height: a[1] }; if (k === 'getImageData') { c.got += 1; return { data: new Uint8ClampedArray(a[2] * a[3] * 4) } } if (k === 'putImageData') c.put.push(a[0].width * a[0].height); return undefined } })
    c.getContext = () => x; return c } }); return made
}
const LOOKS = PALS.flatMap((p) => ['PAPER', 'SURVIVAL', 'STARDUST'].map((s) => ({ style: s, palette: p, dice: true })))

test('页面铺多大就烘多大；纸不整屏逐像素算；离屏画布用完缩到 0', () => {
  for (const look of LOOKS) {
    const made = canvases(), g = G.open(world, look, 390, 844), main = wx.createOffscreenCanvas({ width: g.w, height: g.h })
    assert.deepEqual([g.w, g.h, g.x, g.y], look.style === 'PAPER' ? [406, 844, 8, 0] : [454, 908, 32, 32]); assert.ok(g.ink && g.ink.length === 3)
    const own = made.length; g.paint(main.getContext('2d')); const mine = made.slice(own)
    assert.equal(main.got + main.put.length, 0)
    if (look.style === 'PAPER') { assert.equal(mine.filter((c) => c.was[0] === G.TILE).length, 1); assert.ok(mine.every((c) => c.put.every((n) => n <= G.TILE * G.TILE))) }
    g.free(); assert.ok(made.filter((c) => c !== main).every((c) => c.width === 0 && c.height === 0), JSON.stringify(look))
  }
  canvases(); assert.equal(G.open(world, { style: 'STARDUST', palette: 'XMAS', dice: true }, 390, 844), null)
})

test('写不了像素的旧基础库：少一层纸齿，纸还在', () => {
  const made = canvases(), old = wx.createOffscreenCanvas; global.wx.createOffscreenCanvas = (o) => { const c = old(o), x = c.getContext(); c.getContext = () => new Proxy({}, { set: () => true, get: (t, k) => { if (/ImageData/.test(k)) return undefined; return x[k] } }); return c }
  const g = G.open(world, { style: 'PAPER', palette: 'DEFAULT', dice: true }, 390, 844), main = made.length; g.paint(wx.createOffscreenCanvas({ width: g.w, height: g.h }).getContext('2d'))
  assert.ok(made.slice(main + 1).every((c) => c.width === 0))
})

test('雨和雪：总数和网页一样，节点不比原来多；减弱动态停在原位时也铺满全屏', () => {
  for (const [kind, all] of [['pour', 170], ['rain', 54], ['snow', 230]]) {
    const d = G.dots(world, kind)
    assert.ok(d.length <= world.dotsFor(kind).length); assert.equal(d.reduce((n, x) => n + 1 + (x.s.split('box-shadow:')[1].match(/rgb\(|#fff/g) || []).length, 0), all)
    assert.deepEqual(d, G.dots(world, kind)); for (let q = 0; q < 4; q += 1) assert.ok(d.some((x) => x.y >= q * 25 && x.y < q * 25 + 25))
    d.forEach((x) => assert.ok(x.o > 0 && x.o <= 1 && x.z >= 0 && x.z <= 1))
  }
  assert.deepEqual(G.dots(world, 'star'), world.dotsFor('star')); assert.deepEqual(G.dots(world, ''), [])
})

test('真故事页：开了掷骰换成新的雨，没开的还是原来那一批；离开页面收回', async () => {
  const { open, sleep } = require('../story-page/kit.js'), look = { style: 'SURVIVAL', palette: 'DEFAULT' }
  const on = await open({ dice: true, look }); await on.enter(); await sleep(60)
  assert.ok(on.page.data.wfxDots.length && on.page.data.wfxDots.every((d) => d.s)); on.page.loadData(); await sleep(60); assert.ok(on.page.data.wfxDots.every((d) => d.s), '重读一次不换回去')
  on.page._diceLook.free(); assert.equal(on.page._diceDots, null); on.close()
  const off = await open({ dice: false, look }); await off.enter(); await sleep(60)
  assert.deepEqual(off.page.data.wfxDots, world.dotsFor('pour')); assert.equal(off.page._diceDots, undefined); off.close()
})
