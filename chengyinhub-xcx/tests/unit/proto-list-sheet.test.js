'use strict'
// proto/sheetsA-r7:人物表 / 本局线索 / 证据卡共用的原型底部卡(list-sheet → proto-sheet)
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function load() {
  let def = null
  global.Component = (d) => { def = d }
  delete require.cache[require.resolve(path.join(ROOT, 'pages/playkit/components/list-sheet/index.js'))]
  require(path.join(ROOT, 'pages/playkit/components/list-sheet/index.js'))
  delete global.Component
  const inst = Object.assign({ data: {}, events: [] }, def.methods)
  Object.keys(def.properties).forEach((k) => { inst.data[k] = def.properties[k].value })
  Object.assign(inst.data, def.data)
  inst.setData = function (p) { Object.assign(this.data, p) }
  inst.triggerEvent = function (n, d) { this.events.push([n, d]) }
  inst.look = def.observers.look.bind(inst)
  return inst
}

test('关:先收回(out)再发 close;减少动效时直接 close', async () => {
  const c = load()
  c.onOk()
  assert.equal(c.data._out, true)
  assert.equal(c.events.length, 0, '收回动画走完前宿主不卸载')
  c.onClose({ detail: {} })
  await new Promise((r) => setTimeout(r, 420))
  assert.deepEqual(c.events, [['close', { ok: true }]], '只发一次')
  const rm = load(); rm.data.reducedMotion = true
  rm.onX = rm.onClose; rm.onX({ detail: { drag: true } })
  assert.deepEqual(rm.events, [['close', { drag: true }]])
})

test('按外观取材质:纸本主按钮带印字毛边,其余没有', () => {
  const c = load()
  c.look('look--paper look-palette--red'); assert.equal(c.data._kind, 'paper'); assert.match(c.data._rough, /^polygon\(/)
  c.look('look--stardust'); assert.equal(c.data._kind, 'stardust'); assert.equal(c.data._rough, '')
  c.look(''); assert.equal(c.data._kind, 'base')
})

test('壳与工具卡 / 背包相同,三处入口都用它', () => {
  assert.match(read('pages/playkit/components/list-sheet/index.wxml'), /<proto-sheet show="\{\{show\}\}" out="\{\{_out\}\}" look="\{\{look\}\}" kicker="\{\{kicker\}\}" title="\{\{title\}\}"/)
  assert.match(read('pages/play/cast-play.wxml'), /<list-sheet wx:if="\{\{cast\.bill\.show\}\}"[^>]*kicker="人物表" title="这条线上的人"/)
  // r7c:线索卡挪进 .play 根节点(play-help.wxml),外观色板才落得到(原先在根节点外,纸本成了淡字 + 金按钮)
  assert.match(read('pages/play/play-help.wxml'), /<list-sheet wx:if="\{\{clueDrawer\.show\}\}"[^>]*kicker="本局线索" title="你已经知道的"[^>]*empty="\{\{bagRunOn \? '还没有' : '完成站点后，答案和选择会记在这里。'\}\}"/)
  assert.doesNotMatch(read('pages/play/index.wxml'), /<list-sheet wx:if="\{\{clueDrawer\.show\}\}"/)
  // r7c:WXML 里不用 .length(本项目视图层读不到,#148),计数 / 有无在 JS 里算好
  for (const f of ['pages/playkit/components/list-sheet/index.wxml', 'pages/play/play-help.wxml', 'pages/play/play-overlays.wxml', 'pages/play/cast-play.wxml']) assert.doesNotMatch(read(f), /\{\{[^}]*\.length/, f)
  assert.match(read('pages/play/play-help.wxml'), /<list-sheet wx:if="\{\{evidence\.show\}\}"[^>]*empty="打卡站拍的照片会变成证据卡。"/)
  const css = read('pages/playkit/components/list-sheet/index.wxss')
  assert.doesNotMatch(css, /border:\s*\d|outline:\s*\d|transition:\s*all|@keyframes/, '弹层无描边、无新关键帧')
})

test('rows 以类数组对象进来(嵌套数组经 setData)也照常出行', () => {
  const c = load()
  const obs = require('fs').readFileSync(require('path').join(ROOT, 'pages/playkit/components/list-sheet/index.js'), 'utf8')
  assert.match(obs, /Object\.values\(v \|\| \{\}\)/)
  let def = null
  global.Component = (d) => { def = d }
  delete require.cache[require.resolve(path.join(ROOT, 'pages/playkit/components/list-sheet/index.js'))]
  require(path.join(ROOT, 'pages/playkit/components/list-sheet/index.js'))
  delete global.Component
  def.observers.rows.call(c, { 0: { a: '1', t: '甲' }, 1: { a: '2', t: '乙' } })
  assert.equal(c.data._has, true)
  assert.deepEqual(c.data._rows.map((r) => r.t), ['甲', '乙'])
  def.observers.rows.call(c, null)
  assert.equal(c.data._has, false)
})
