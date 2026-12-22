'use strict'
// AUDIT-SYSTEM(proto-parity-1208):游玩页轻提示对齐原型 web/src/world/core.js:70
//   function toast(t, ms) { …; setTimeout(() => el.remove(), ms || 2200); } —— 默认 2200ms,纯文字,没有图标。
// 其他页面的 cy-toast 不变(默认 2000ms,成功 / 出错带图标)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')

function mount(props) {
  let def = null
  global.Component = (d) => { def = d }
  global.Behavior = (b) => b
  delete require.cache[require.resolve('../../components/cy/toast/index.js')]
  require('../../components/cy/toast/index.js')
  const data = Object.assign({}, def.data, { reducedMotion: true })
  Object.keys(def.properties).forEach((k) => { data[k] = def.properties[k].value })
  Object.assign(data, props)
  const c = Object.assign({ data, setData(p) { Object.assign(this.data, p) } }, def.methods)
  return c
}

test('ms / plain:游玩页默认 2200ms、不出图标;调用方传 duration 仍以调用方为准', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const c = mount({ ms: 2200, plain: true })
    c.show({ title: '已保存', kind: 'success' })
    assert.equal(c.data.glyph, '')
    t.mock.timers.tick(2100)
    assert.equal(c.data.visible, true)
    t.mock.timers.tick(150)
    assert.equal(c.data.visible, false)
    c.show({ title: '旁白：开', duration: 1100 })
    t.mock.timers.tick(1150)
    assert.equal(c.data.visible, false)
  } finally { delete global.Component; delete global.Behavior }
})

test('不带 ms / plain 的页面行为不变:2000ms、成功带勾', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const c = mount({})
    c.show({ title: '好了', kind: 'success' })
    assert.equal(c.data.glyph, 'check')
    t.mock.timers.tick(2050)
    assert.equal(c.data.visible, false)
  } finally { delete global.Component; delete global.Behavior }
})

test('游玩页挂的是 ms 2200 + plain', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8')
  assert.match(wxml, /<cy-toast wx:if="\{\{!sky\}\}" id="cy-toast" lift ms="\{\{2200\}\}" plain stacked \/>/)
  assert.match(wxml, /<view wx:if="\{\{sky\}\}" class="pk-lookhost \{\{lookClass\}\}"><cy-modal-host id="cy-modal-host" hosted="\{\{true\}\}" \/><cy-toast id="cy-toast" lift ms="\{\{2200\}\}" plain stacked \/><\/view>/, 'Skyline 那份同参数')
})

test('stacked:每条各自计时,新的不顶掉旧的(原型 core.js:70 每次 append 一个 .toast)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const c = mount({ ms: 2200, plain: true, stacked: true, reducedMotion: false })
    c.show({ title: '第一条' })
    t.mock.timers.tick(20)
    assert.deepEqual(c.data.items.map((i) => [i.title, i.on]), [['第一条', true]], '下一拍淡入')
    t.mock.timers.tick(1000)
    c.show({ title: '第二条', kind: 'success' })
    assert.deepEqual(c.data.items.map((i) => i.title), ['第一条', '第二条'], '叠上去,不替换')
    assert.equal(c.data.visible, false, '单条那一路不出')
    t.mock.timers.tick(1200)
    assert.deepEqual(c.data.items.map((i) => i.title), ['第二条'], '第一条 2200ms 到点只删自己')
    t.mock.timers.tick(1000)
    assert.deepEqual(c.data.items, [])
    c.show({ title: '已移出', actionText: '撤销', onCommit() {} })
    assert.equal(c.data.visible, true, '可撤销提示条仍走单条')
    c._clearTimers(); c._clearStack()
  } finally { delete global.Component; delete global.Behavior }
})

test('stacked 样式:底 120px(231rpx)、最宽 300px(577rpx)、.25s 只淡入', () => {
  const css = fs.readFileSync(path.join(ROOT, 'components/cy/toast/index.wxss'), 'utf8')
  assert.match(css, /\.ct\.ct--stack \{ bottom: 231rpx; max-width: 577rpx;[^}]*transition: opacity 250ms linear; \}/)
  const wxml = fs.readFileSync(path.join(ROOT, 'components/cy/toast/index.wxml'), 'utf8')
  assert.match(wxml, /wx:for="\{\{items\}\}" wx:key="id" class="ct ct--stack/)
  assert.doesNotMatch(wxml.slice(wxml.indexOf('ct--stack')), /cy-icon/, '纯文字')
})
