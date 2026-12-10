'use strict'
/* motion-depth 4/4:通关纪念卡照原型 finale.js —— finale() 当场起 loop(ry 从 -540° 按 a = -90·(ry - target) - 13·vy 弹回),
 * 60ms 后 .sc.in 落下(opacity .6s、transform 1.2s);拖动转、轻点翻。小程序里卡挂上后约 1.5 秒不动:
 * 逻辑层先给三棱锥做三张逐像素印刷面(纪念卡用不上),把「60ms 后落下 + 起转」的计时器拖晚了。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const DIR = 'pages/playkit/components/chapter-flip/'

function loadCard(clock) {
  const module = { exports: {} }
  vm.runInNewContext(read(DIR + 'card.wxs'), { module, Math, getDate: () => ({ getTime: () => clock.t }) })
  return module.exports
}
function host() {
  const st = {}, q = [], card = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  return { card, q, getState: () => st, requestAnimationFrame: (f) => q.push(f),
    selectComponent: (s) => (s === '.cfs__card' ? card : null), selectAllComponents: () => [], frame() { const f = q.shift(); if (f) f() } }
}
const ry = (h) => Number(/rotateY\((-?[\d.]+)deg\)/.exec(h.card.style.transform)[1]) + 16   // 减去静止斜立 REST_Y -16

test('卡一挂上(souvenirOn)就起转,不等落下的类;落下的类 is-in 仍晚 60ms', () => {
  const wxml = read(DIR + 'index.wxml')
  assert.match(wxml, /class="cfs__wrap \{\{souvenirIn \? 'is-in' : ''\}\}" data-rm="\{\{reducedMotion\}\}" data-ms="\{\{ms \|\| 1\}\}" prop="\{\{souvenirOn\}\}" change:prop="\{\{cardx\.arm\}\}"/)
  const js = read(DIR + 'index.js')
  assert.match(js, /this\.setData\(\{ souvenirOn: true \}\);[\s\S]{0,200}this\._at\(\(\) => this\.setData\(\{ souvenirIn: true \}\), 60\);/)
})

test('有外观的通关不再做三棱锥的印刷面(逐像素处理占住逻辑层)', () => {
  const js = read(DIR + 'index.js')
  assert.match(js, /_loadFaces\(\) \{\n[^\n]*\n[^\n]*\n\s+if \(this\.data\.mode === 'finale' && this\._souvenirOn\(\)\) return;/)
  // 行为:挂上 souvenir 的通关调用 _loadFaces 不建离屏画布
  const src = read(DIR + 'index.js')
  const body = src.slice(src.indexOf('    _loadFaces() {'), src.indexOf('\n    },', src.indexOf('    _loadFaces() {')) + 7)
  let made = 0
  const vm2 = { data: { mode: 'finale', faces: [{ cover: 'a' }, { cover: 'b' }, { cover: 'c' }] }, _souvenirOn: () => true, _off: () => { made++; return { createImage: () => ({}), getContext: () => ({}) } } }
  // eslint-disable-next-line no-new-func
  const fn = new Function('E', 'AW', 'AH', 'return ({' + body + '})._loadFaces')({ STYLES: {} }, 360, 378)
  fn.call(vm2)
  assert.equal(made, 0)
  vm2._souvenirOn = () => false
  fn.call(vm2)
  assert.equal(made, 3, '老主题(没有纪念卡)照旧做三面')
})

test('弹簧照原型:-540° 起,k90 / c13;慢放 data-ms 按倍数放慢;减弱动态停在正面', () => {
  const clock = { t: 0 }, C = loadCard(clock)
  const h = host()
  C.arm(true, false, h, { getDataset: () => ({ rm: false, ms: 1 }) })
  assert.equal(ry(h), -540)
  for (let i = 0; i < 33; i++) { clock.t += 16; h.frame() }   // ≈ 0.53s:原型过冲到 +19° 左右
  assert.ok(ry(h) > 10 && ry(h) < 25, '0.53s 过冲 ' + ry(h))
  const h4 = host(); clock.t = 0
  C.arm(true, false, h4, { getDataset: () => ({ rm: false, ms: 4 }) })
  for (let i = 0; i < 33 * 4; i++) { clock.t += 16; h4.frame() }   // 慢 4 倍:4 × 0.53s 才到同一处
  assert.ok(ry(h4) > 10 && ry(h4) < 25, '慢放后同一处过冲(步长小,积分略有差) ' + ry(h4))
  const h4b = host(); clock.t = 0
  C.arm(true, false, h4b, { getDataset: () => ({ rm: false, ms: 4 }) })
  for (let i = 0; i < 33; i++) { clock.t += 16; h4b.frame() }
  assert.ok(ry(h4b) < -200, '同样 0.53s 只走了约四分之一 ' + ry(h4b))
  const hr = host()
  C.arm(true, false, hr, { getDataset: () => ({ rm: true }) })
  assert.equal(ry(hr), 0); assert.equal(hr.q.length, 0)
})

test('落下与标题的 CSS 时长走慢放钩子(--ms)', () => {
  const css = read(DIR + 'index.wxss')
  assert.match(css, /\.cfs__wrap \{[^}]*transition: opacity calc\(\.6s \* var\(--ms, 1\)\) ease, transform calc\(1\.2s \* var\(--ms, 1\)\) cubic-bezier\(\.22,1\.25,\.36,1\); \}/)
  assert.match(css, /\.cfs__top \{[^}]*transition: opacity calc\(\.9s \* var\(--ms, 1\)\) calc\(\.4s \* var\(--ms, 1\)\), transform calc\(\.9s \* var\(--ms, 1\)\) calc\(\.4s \* var\(--ms, 1\)\); \}/)
})
