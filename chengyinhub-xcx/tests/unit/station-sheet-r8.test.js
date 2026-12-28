'use strict'
// proto/sheetsA-r8:到站不再是纯黑空卡 —— 玩法铺进故事流(present:inline),仍出现的站点卡按外观换皮,卡头去掉「N · 」
require('../helpers/loaded-acts.js');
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

test('人物表 fixture 与原型 cast() 同源:向导 + 多视角人物(一猫三主四行),各带自己的头像字与一句话', () => {
  const src = read('scripts/_shot_states.js')
  assert.match(src, /白袜团长: \['猫', '在三条街各有一个主人的胖猫'\]/)
  assert.match(src, /\['周', '周伯', '永嘉路 · 一楼窗台'\], \['林', '林眠', '嘉澜庭 · 拱廊下的画室'\], \['苏', '小苏', '步高里 · 牌楼边的小店'\]/)
  assert.doesNotMatch(src, /这条线上的向导/)
})

test('故事流里内嵌的站点玩法不把顶栏换成整屏玩法头(雷达 / 距离 / 计数 / 背包 / 头像 / ⋯ 照常)', () => {
  const wxml = read('pages/play/index.wxml')
  // 整屏玩法头(is-kit:藏雷达 / 标题 / hud2,左上换返回)只给真正整屏的玩法:playKit.show;新题面(playKit.quiz)自己带返回,顶栏跟正文一起淡掉,不突然没了
  assert.match(wxml, /fx-story__hd \{\{advancedPlay\.show && playKit\.kit && playKit\.show && !playKit\.card && !playKit\.quiz \? 'is-kit' : ''\}\}/)
  assert.match(wxml, /fx-story__kitback[^>]*wx:if="\{\{advancedPlay\.show && playKit\.kit && playKit\.show && !playKit\.card\}\}"/)
  // 内嵌(故事流 + present:inline)的问答:playKitState 给 show:false
  const { playKitState } = require('../../pages/play/utils/story-kit-card.js')
  const st = playKitState({}, { type: 'qa', present: 'inline' }, true, false, false, false)
  assert.equal(st.show, false)
})
