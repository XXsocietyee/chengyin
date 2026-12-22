'use strict'
// z53:「钟敲十二下」(圣诞收尾、21:00 以后)也是 fixed 底部卡套在 .xf(fixed)里,与 Q110b / Q110h 同一处毛病:
// Skyline 上两层组件宿主(cy-xmas-wish → proto-sheet)高 0,卡可能不上屏或点不动。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..'), KIT = 'pages/playkit/components/'
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const tick = (ms) => new Promise((r) => setTimeout(r, ms))

function load(c) {
  let def; const prev = global.Component
  global.Component = (d) => { def = d }
  try { const f = path.join(ROOT, KIT, c, 'index.js'); delete require.cache[f]; require(f) } finally { global.Component = prev }
  return def
}

test('Skyline:两层宿主都铺满、遮罩改 absolute;WebView 不挂', () => {
  const xf = read(KIT + 'xmas-finale/index.wxml'), xw = read(KIT + 'xmas-wish/index.wxml'), css = read(KIT + 'xmas-wish/index.wxss')
  assert.match(xf, /<cy-xmas-wish [^>]*class="\{\{nightOn \? 'xf-fill xf-fill--top' : ''\}\}" sky="\{\{!!_sky\}\}" bind:night="onNight"/)
  assert.match(read(KIT + 'xmas-finale/index.wxss'), /\.is-sky \.xf-fill--top \{[^}]*--shw-pos: absolute;/)
  assert.match(xw, /^<proto-sheet wx:if="\{\{show\}\}" class="\{\{sky \? 'is-sky xw-fill' : ''\}\}"/)
  assert.match(css, /\.is-sky\.xw-fill \{ position: absolute; top: 0; right: 0; bottom: 0; left: 0; \}/)
  assert.doesNotMatch(css.replace('.is-sky.xw-fill', ''), /\.xw-fill/, '不带门的规则会动 WebView')
})

test('宿主只在卡开着时铺满:弹出前、收起后不挡收尾页的按钮', async () => {
  const wish = load('xmas-wish'), finale = load('xmas-finale'), page = { data: {}, setData(p) { Object.assign(this.data, p) } }
  global.getApp = () => ({ sendRequest() {} })
  for (const reducedMotion of [true, false]) {
    page.data = {}
    const vm = Object.assign({ data: Object.assign({}, wish.data, { info: {}, reducedMotion }), setData(p) { Object.assign(this.data, p); if ('show' in p) wish.observers.show.call(this, this.data.show) },
      triggerEvent(n, detail) { assert.equal(n, 'night'); finale.methods.onNight.call(page, { detail }) } }, wish.methods)
    wish.lifetimes.attached.call(vm)
    assert.ok(!page.data.nightOn, '还没弹')
    await tick(reducedMotion ? 20 : 950)
    assert.equal(vm.data.show, true); assert.equal(page.data.nightOn, true)
    vm.close(); await tick(reducedMotion ? 0 : 420)
    assert.equal(vm.data.show, false); assert.equal(vm.data.out, false); assert.equal(page.data.nightOn, false)
    wish.lifetimes.detached.call(vm)
  }
})
