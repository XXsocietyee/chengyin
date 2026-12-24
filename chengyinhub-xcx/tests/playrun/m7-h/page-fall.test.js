'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path')
const DIR = path.join(__dirname, '../../../pages/play/utils'), M = require(path.join(DIR, 'page-fall.js'))
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], P = Array.from({ length: 101 }, (_, i) => i / 100)
let now = 0
const W = (() => { const module = { exports: {} }; new Function('module', 'Date', fs.readFileSync(path.join(DIR, 'page-fall.wxs'), 'utf8'))(module, { now: () => now }); return module.exports })()
// 原型 stage.js 的 FALL,原样抄来当标准答案
const io = (t) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const FALL = {
  stardust: { a: p => 90 * io(p), o: p => 1 - sm(.35, .95, p) },
  paper: { a: p => p < .74 ? 90 * Math.pow(p / .74, 2.4) : 90 - 5 * Math.sin((p - .74) / .26 * Math.PI) * (1 - p) * 3, o: p => 1 - sm(.62, 1, p) },
  survival: { a: p => p < .58 ? 90 * Math.pow(p / .58, 2) : 90, o: p => 1 - sm(.8, 1, p) },
  cyber: { a: p => 90 * io(Math.min(1, Math.round(p * 7) / 7)), o: p => 1 - sm(.85, 1, p) },
}
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why}: ${a} ≠ ${b}`)

test('四套倒法和原型逐点相同,wxs 和 js 一样', () => LOOKS.forEach((l) => P.forEach((p) => { near(M.angle(l, p), FALL[l].a(p), l + p); near(M.ink(l, p), FALL[l].o(p), l + p); near(W.angle(l, p), M.angle(l, p), l + p); near(W.ink(l, p), M.ink(l, p), l + p) })))
test('四套互不相同,都从立着到倒平,字最后都没了', () => { LOOKS.forEach((l) => { assert.equal(M.angle(l, 0), 0); near(M.angle(l, 1), 90, l); near(M.ink(l, 1), 0, l) }); assert.equal(new Set(LOOKS.map((l) => M.angle(l, .5).toFixed(1))).size, 4) })
test('Skyline 的样式和 wxs 一样', () => {
  const v = (value) => ({ value }), { hz, f } = M.lens(844), g = { p: v(0), H: v(844), hz: v(hz), f: v(f) }
  LOOKS.forEach((l) => { const up = M.fallUpdater(g, l); P.slice(1).forEach((p) => { g.p.value = p; const a = up(), b = W.style(l, p, 844, hz, f); assert.equal(a.transform, b.transform); assert.equal(a.opacity.toFixed(3), b.opacity); assert.equal(a.filter, b.filter || 'none') }) })
})
test('立到一半、立好以后要收起:动画自己写的也得是看不见', () => {
  const v = (value) => ({ value }), g = { p: v(0.4), H: v(844), hz: v(250), f: v(603), v: v(1) }
  LOOKS.forEach((l) => { const up = M.fallUpdater(g, l); [0, 0.2, 0.4, 0.9].forEach((p) => { g.p.value = p; g.v.value = 1; assert.equal(up().opacity, 0, l + p); g.v.value = 0; assert.ok(up().opacity > 0, l + p) }) })
})
test('写在自己身上的透视,和原型写在外层的投影落在同一点', () => {
  const H = 844, { hz, f } = M.lens(H)
  // 原型:外层 perspective f、原点 (0,hz),内层绕底边 rotateX。页面上离底边 h 高、离中线 x 的一点
  const proto = (x, h, deg) => { const r = deg * Math.PI / 180, y = H - h * Math.cos(r), z = -h * Math.sin(r), k = f / (f - z); return [x * k, hz + (y - hz) * k] }
  const own = (x, h, deg) => { const t = M.turn(deg, H, hz, f).match(/-?[\d.]+/g).map(Number), r = t[3] * Math.PI / 180, y = -h * Math.cos(r) + t[2], z = -h * Math.sin(r), k = t[1] / (t[1] - z); return [x * k, y * k + t[0] + H] }
  for (const deg of [0, 20, 45, 70, 90]) for (const h of [0, 200, 844]) for (const x of [-195, 0, 100]) { const a = proto(x, h, deg), b = own(x, h, deg); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .3, `${deg} ${h} ${a} ${b}`) }
})
function stage(ds) { const q = [], out = [], st = {}; let css = {}; const ins = { getState: () => st, getDataset: () => Object.assign({ look: 'paper', h: 844, hz: 249.4, f: 603 }, ds), setStyle: (s) => { css = Object.assign(css, s) } }, owner = { requestAnimationFrame: (fn) => q.push(fn), callMethod: (n, a) => out.push(n + ':' + a.dir) }; return { go: (v) => W.fall(v, '', owner, ins), run: (ms) => { for (const end = now + ms; now < end;) { now += 16; q.splice(0).forEach((f) => f()) } }, out, css: () => css, left: () => q.length } }
test('倒下去 560 毫秒,立起来 520 毫秒,各报一次,立稳后不留样式', () => {
  now = 1000; const s = stage(); s.go('down#1'); s.run(540); assert.deepEqual(s.out, []); s.run(60); assert.deepEqual(s.out, ['onPageFall:down']); assert.equal(s.css().opacity, '0.000')
  s.go('up#2'); s.run(500); assert.equal(s.out.length, 1); s.run(60); assert.deepEqual(s.out, ['onPageFall:down', 'onPageFall:up']); assert.ok(Object.values(s.css()).every((v) => v === '')); assert.equal(s.left(), 0)
})
test('倒到一半就要立起来,旧的那次不再报;清空立刻还原', () => { now = 5000; const s = stage(); s.go('down#1'); s.run(200); s.go('up#2'); s.run(700); assert.deepEqual(s.out, ['onPageFall:up']); s.go('down#3'); s.run(200); s.go(''); s.run(700); assert.equal(s.out.length, 1); assert.equal(s.css().transform, '') })
test('减弱动态:不演,直接到位', () => { now = 9000; const s = stage({ rm: 1 }); s.go('down#1'); assert.deepEqual(s.out, ['onPageFall:down']); assert.equal(s.left(), 0) })
test('镜头和掷骰画布同一套:矮屏焦距有下限', () => { assert.deepEqual(M.lens(844), { hz: 200 + 494 * 0.1, f: 603 }); near(M.lens(568).f, 603 * 0.72, '568'); near(M.lens(667).f, 603 * 667 / 844, '667') })
