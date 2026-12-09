'use strict'
// proto/sheetsA-r8:到站不再是纯黑空卡 —— 玩法铺进故事流(present:inline),仍出现的站点卡按外观换皮,卡头去掉「N · 」
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

test('站点卡拿页面外观换材质,卡头去编号', () => {
  assert.match(read('pages/play/index.wxml'), /<cy-advanced-game id="advancedGame" look="\{\{lookClass\}\}"/)
  const wxml = read('pages/play/components/advanced-game/index.wxml')
  assert.match(wxml, /<view class="ag ag--\{\{_kind\}\}">/)
  assert.match(wxml, /<text class="ag__title">\{\{_title\}\}<\/text>/)
  const css = read('pages/play/components/advanced-game/index.wxss')
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) assert.match(css, new RegExp('\\.ag--' + k + ' \\{'), k)
  let def = null
  global.getApp = () => ({ globalData: {} })
  global.Component = (d) => { def = d }
  require(path.join(ROOT, 'pages/play/components/advanced-game/index.js'))
  delete global.Component
  const inst = { data: {}, setData(p) { Object.assign(this.data, p) } }
  def.observers.node.call(inst, { name: '1 · 东方华尔街的第一排石柱' })
  assert.equal(inst.data._title, '东方华尔街的第一排石柱')
  def.observers.node.call(inst, { gameTitle: '12、老银行', name: 'x' })
  assert.equal(inst.data._title, '老银行')
  def.observers.look.call(inst, 'look--paper look-palette--yellow')
  assert.equal(inst.data._kind, 'paper')
})

test('官方主题 fixture 的玩法铺在故事流里(原型 nextCard 下就地开玩)', () => {
  const { convert } = require('../../scripts/_shot_parity.js')
  assert.equal(convert('迟到情书').nodes[0].previewKit.present, 'inline')
})

test('我的状态「走过的站」总数:页面 total 缺时用站点数兜底', () => {
  const hud = require('../../pages/play/utils/play-hud-overlays.js')
  const page = Object.assign({ data: { nodes: [{}, {}, {}], doneCount: 0, total: 0 } }, hud.methods(() => Promise.resolve({})))
  assert.equal(page._charProg().total, 3)
})
