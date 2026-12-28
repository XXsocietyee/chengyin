'use strict'
// cloud-bag(2026-12-07 业主「和 HTML 一样」):背包按原型 stats.js openBag / stamps.js / stats.js 1:1。
// 钉住:游玩页只有一颗背包入口且在原型位置(右上那排,进度药丸之后);弹窗内容由 proto-bag 组件排;
// 收藏随外观换(星尘星图徽章 / 纸本邮票 / 末世天气徽章 / 城市车票),全部由配置(look)决定,不认主题 id。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const pb = require('../../pages/playkit/components/proto-bag/index.js')

test('游玩页只有一颗背包入口,在原型 .hud2__r 的位置(进度药丸之后),带件数角标', () => {
  const wxml = read('pages/play/index.wxml')
  assert.equal((wxml.match(/bindtap="openThemeBackpack"/g) || []).length, 1)
  assert.doesNotMatch(wxml, /theme-bag-entry|theme-bag-icon/)
  const acts = wxml.slice(wxml.indexOf('<view class="fx-story__acts">'))
  assert.match(acts, /^<view class="fx-story__acts">\s*(?:<!--[^>]*-->\s*)*<view id="storyBag" class="fx-story__act"[^>]*? wx:if="[^"]*" bindtap="openThemeBackpack"/)
  assert.ok(wxml.indexOf('theme-gpill') < wxml.indexOf('bindtap="openThemeBackpack"'), '进度药丸在背包之前')
  assert.match(acts, /<text class="pbag-n" wx:if="\{\{themeBag\.counts\.items \+ themeBag\.counts\.clues \+ \(carolBag\.used \|\| 0\)\}\}"/)   // 12-14:圣诞颂歌的六件也算
  assert.match(read('pages/play/index.json'), /"proto-bag": "\/pages\/playkit\/components\/proto-bag\/index"/)
})

test('背包弹窗:proto-bag 排内容,页面的线索 / 任务 / 提示经具名 slot 放进去,动作回到原页面方法', () => {
  const bag = read('pages/play/theme-backpack.wxml')
  assert.match(bag, /<proto-bag wx:if="\{\{kitReady\}\}" bag="\{\{themeBag\}\}"[^>]*bind:close="closeThemeBackpack" bind:tab="changeThemeBackpackTab" bind:action="onThemeBagAction" bind:arterror="onThemeItemArtError">/)
  for (const s of ['notice', 'clues', 'tasks']) assert.match(bag, new RegExp('<view slot="' + s + '"'))
  const view = read('pages/playkit/components/proto-bag/index.wxml')
  for (const s of ['notice', 'clues', 'tasks']) assert.match(view, new RegExp('<slot name="' + s + '" />'))
  for (const copy of ['背包', '已用 ', '待领取', '装进背包', '背包还是空的', '效果', '占格', '来自', '丢弃', '使用', '返回背包']) assert.ok(view.includes(copy), copy)
  assert.match(read('pages/playkit/components/proto-bag/index.json'), /"component": true/)
  // 页面动作方法认组件事件的 detail
  const js = read('pages/playkit/utils/theme-backpack-acts.js')
  assert.match(js, /const d = e\.detail && e\.detail\.operation \? e\.detail : e\.currentTarget\.dataset;/)
})

test('读数卡按原型顺序 生命值 / 体力 / 幸运值,低于 1/4 标红;条用 scaleX 不动布局', () => {
  const rows = pb.statModel([{ key: 'luck', name: '幸运值', value: 3, max: 5 }, { key: 'hp', name: '生命值', value: 1, max: 5 }, { key: 'stamina', name: '体力', value: 10, max: 10 }, { key: 'x', name: '能量', value: 1, max: 2 }])
  assert.deepEqual(rows.map((r) => [r.key, r.p, r.low]), [['hp', '0.200', true], ['stamina', '1.000', false], ['luck', '0.600', false]])
  assert.ok(rows.every((r) => r.src.startsWith('data:image/svg+xml')))
  const css = read('pages/playkit/components/proto-bag/index.wxss')
  assert.match(css, /\.pb-st__fill \{[^}]*transition: transform/)
  assert.doesNotMatch(css, /transition:[^;]*\b(width|height|left|top|margin|padding)\b/)
  assert.doesNotMatch(css, /transition: all|@keyframes/)
})

test('收藏随外观换,只发走完的站;圣诞配色不发(另有徽章)', () => {
  const nodes = [{ id: 1, name: '永嘉路红砖街角打卡', done: true, photo: 'a.jpg', chapterId: 7 }, { id: 2, name: '老名字', done: false, chapterId: 7 }, { id: 3, name: '弄堂', done: true, chapterId: 8 }]
  const star = pb.stampModel(nodes, 'look--stardust look-palette--default', '上海')
  assert.equal(star.kind.noun, '星图徽章'); assert.equal(star.rows.length, 2); assert.equal(star.total, 3)
  assert.equal(star.rows[0].no, 'No.01'); assert.equal(star.rows[1].no, 'No.03'); assert.ok(star.rows[0].sky.startsWith('data:image/svg+xml'))
  assert.equal(star.rows[0].sky, pb.stampModel(nodes, 'look--stardust', '').rows[0].sky, '同一站同一片星座')
  assert.equal(pb.stampModel(nodes, 'look--paper look-palette--red', '上海').kind.noun, '路上的邮票')
  assert.equal(pb.stampModel(nodes, '', '').kind.noun, '路上的邮票', '没选外观按原型 stampFam 默认发邮票')
  const pin = pb.stampModel(nodes, 'look--survival look-palette--blue', '')
  assert.equal(pin.kind.noun, '天气徽章'); assert.equal(pin.weather, 'snow')
  const tkt = pb.stampModel(nodes, 'look--cyber', '')
  assert.equal(tkt.kind.unit, '张'); assert.deepEqual(tkt.rows.map((r) => r.line), [1, 2])
  assert.equal(pb.stampModel(nodes, 'look--stardust look-palette--xmas', '').hidden, true)
  assert.doesNotMatch(read('pages/playkit/components/proto-bag/index.js'), /99\d{5}/, '不认主题 id')
})

test('格子:有容量按容量画(≤24),没容量补满整行且至少两行', () => {
  assert.deepEqual(pb.slotModel([1, 2], 6), [2, 3, 4, 5])
  assert.deepEqual(pb.slotModel([1, 2, 3, 4], 0), [4, 5])
  assert.equal(pb.slotModel([1], 40).length, 5)
})
