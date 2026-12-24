'use strict'
// 大地图上的静止路线图：各种站数都摆得下、点得到、不出边；同样输入画两次一样；只画一次，不留循环
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs')
const F = path.join(__dirname, '../../pages/playkit/utils/route-still.js'), { drawRoute, need } = require(F)
const stops = (n, at = Math.floor(n / 3)) => Array.from({ length: n }, (_, i) => ({ name: '样例第' + (i + 1) + '站', state: i < at ? 'done' : i === at ? 'next' : 'todo' }))
/** 记下每一次调用的假画布 */
function paper() {
  const log = [], g = { addColorStop: (...a) => log.push(['stop', ...a]) }, own = { measureText: (t) => ({ width: [...t].length * 13 }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => g, createRadialGradient: () => g }
  const c = new Proxy(own, { get: (o, k) => o[k] || ((...a) => { log.push([k, ...a.map((x) => (typeof x === 'object' ? 'obj' : x))]) }), set: (o, k, v) => { log.push(['=' + String(k), typeof v === 'object' ? 'obj' : v]); return true } })
  return { c, log }
}
const make = (width, height) => ({ width, height, getContext: () => paper().c })
const draw = (o) => { const p = paper(), r = drawRoute(p.c, { w: 390, h: 844, dpr: 2, look: 'paper', pal: 'default', make, ...o }); return { ...r, log: p.log } }

test('1、2、12、30 站：能点的半径不小于 22，互不重叠，不出边，不进上下留白', () => {
  for (const [w, h] of [[320, 568], [320, 693], [390, 844], [430, 932], [390, 1600]]) for (const n of [1, 2, 3, 8, 12, 30]) {
    const { spots } = draw({ w, h, stops: stops(n), look: 'cyber' }), why = `${n} 站 ${w}×${h}`; assert.equal(spots.length, n); assert.ok(need(n, w) <= h, why)
    spots.forEach((a, i) => { assert.equal(a.i, i); assert.ok(a.r >= 22, `${why} 半径 ${a.r}`); assert.ok(a.x - 26 >= 0 && a.x + 26 <= w && a.y >= 88 - 7 && a.y <= h - 160 + 7, `${why} 第 ${i + 1} 站 ${a.x},${a.y}`); for (let j = 0; j < i; j++) assert.ok(Math.hypot(a.x - spots[j].x, a.y - spots[j].y) >= a.r + spots[j].r - 0.01, `${why} ${j + 1} 和 ${i + 1}`) })
  }
})
test('上下留白照给的来；一站都没有也不坏', () => {
  const { spots } = draw({ stops: stops(12), pad: { top: 200, bottom: 60 } }); assert.ok(spots.every((s) => s.y >= 193 && s.y <= 791)); assert.ok(spots[0].y > spots[11].y, '从下往上走')
  assert.deepEqual(draw({ stops: [] }).spots, [])
})
test('同样输入画两次，每一笔都一样；画完把画布还原；没有离屏画布也能画', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const n of [1, 8, 30]) {
    const a = draw({ look, stops: stops(n) }), b = draw({ look, stops: stops(n) }); assert.deepEqual(a.log, b.log); assert.deepEqual(a.spots, b.spots)
    const count = (k) => a.log.filter((q) => q[0] === k).length; assert.equal(count('save'), count('restore')); assert.ok(!a.log.some((q) => q[0] === '=width' || q[0] === '=height'))
    assert.equal(draw({ look, stops: stops(n), make: undefined }).spots.length, n)
  }
})
test('走过的、下一站、没到的形状和大小就不一样；太挤不写站名', () => {
  const word = (log) => log.filter((q) => q[0] === 'fillText').map((q) => q[1]), font = (state) => draw({ stops: [{ name: '', state }] }).log
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) { const by = ['done', 'next', 'todo'].map((state) => draw({ look, make: undefined, stops: [{ name: '', state }] }).log.filter((q) => !/^=(fill|stroke)Style|stop/.test(q[0]))); assert.notDeepEqual(by[0], by[1]); assert.notDeepEqual(by[1], by[2]); assert.notDeepEqual(by[0], by[2]) }
  assert.ok(font('done').length); assert.ok(word(draw({ stops: stops(8) }).log).some((t) => /样例/.test(t))); assert.ok(!word(draw({ stops: stops(30) }).log).some((t) => /样例/.test(t)))
})
test('不起循环、不碰页面', () => { const s = fs.readFileSync(F, 'utf8').replace(/\/\/.*$/gm, ''); assert.doesNotMatch(s, /requestAnimationFrame|setTimeout|setInterval|setData|getCurrentPages|\bComponent\(/) })
test('城市垫远景：上半照画，倒影一开头是对上的那一截，往下是错开的；借的画布都还掉；没有离屏画布也不留横线', () => {
  const made = [], lend = (width, height) => { const p = paper(), c = { width, height, log: p.log, getContext: () => p.c }; made.push(c); return c }, bg = { width: 1400, height: 1010 }
  const a = draw({ look: 'cyber', bg, stops: stops(8), make: lend }), near = made.find((c) => c.log.some((q) => q[1] === 'destination-in')); assert.ok(near); assert.ok(made.every((c) => !c.width && !c.height))
  const flat = draw({ look: 'cyber', bg, stops: stops(8), make: undefined }).log; for (const log of [a.log, flat]) { assert.equal(log.filter((q) => q[0] === 'save').length, log.filter((q) => q[0] === 'restore').length); assert.ok(!log.some((q) => q[0] === '=globalAlpha' && q[1] === 0.6), '倒影不整块变暗'); assert.ok(log.some((q) => q[0] === 'stop' && q[1] === 0 && q[2] === 'rgba(0,0,0,0)'), '从接缝起不暗') }
  assert.ok(!draw({ look: 'stardust', bg, stops: stops(8), make: lend }).log.some((q) => q[0] === 'scale' && q[2] < 0), '星尘没有倒影')
})
test('分完点那张（route-fly）的倒影：对上的那一截从接缝起不变淡，错开的那张比屏宽、压暗、糊；接缝两层都往上压住', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/route-fly/index.wxss'), 'utf8'), rule = (s) => css.split('\n').find((l) => l.startsWith(s + ' {')) || ''
  assert.match(rule('.m3__down'), /scaleY\(-1\).*mask-image:linear-gradient\(transparent 80%, #000 100%\)/); assert.doesNotMatch(rule('.m3__down'), /opacity/)
  assert.match(rule('.m3__low .m3__wet'), /width:160%.*blur\(5px\); opacity:\.5/); assert.match(rule('.m3__low'), /margin-top:-2px/); assert.match(rule('.m3__low .m3__img'), /top:-2px/)
})
