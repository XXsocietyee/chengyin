'use strict'
// AUDIT-SYSTEM(业主 2026-12-09「照原型,去掉多出来的钮」):
//   · 游玩页顶栏右侧只留原型那几颗:背包、角色、更多(原型 core.js 顶栏 + 小程序版 walk.js:111 不挂声音钮);
//   · 原来顶栏的线索册 / 案件册 → 更多里「本局线索 · 你已经知道的」(原型 stop.js cluesList);
//     提示 → 更多里「提示」(同条件);旁白 → 更多里「旁白」开关(原型 walk.js:122-127);
//   · 指南针 / 雷达每局从罗盘开始,不记在本机(原型 core.js:123 S.nav='compass')。
const assert = require('node:assert/strict')
const { zhSource } = require('../helpers/i18n-zh-source.js');
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => zhSource(path.join(ROOT, rel))

test('顶栏右侧只有背包 / 角色 / 更多', () => {
  const wxml = read('pages/play/index.wxml')
  const acts = wxml.slice(wxml.indexOf('<view class="fx-story__acts">'))
  const block = acts.slice(0, acts.indexOf('\n    </view>'))
  const taps = block.split('\n').filter((l) => /^<view class="fx-story__act[ "]/.test(l.trim())).map((l) => l.match(/bindtap="(\w+)"/)[1])
  assert.deepEqual(taps, ['openThemeBackpack', 'openCompanion', 'toggleSessionTools'])
})

test('拿掉的四颗在更多里都还够得着', () => {
  const wxml = read('pages/play/index.wxml')
  const tools = wxml.slice(wxml.indexOf('<tools-sheet '), wxml.indexOf('</tools-sheet>'))
  ;['openClueDrawer', 'openCasebook', 'openGameModuleFromTools', 'toggleNarration', 'toggleThemeBgm'].forEach((h) => assert.match(tools, new RegExp('(bind|catch)tap="' + h + '"'), h))
  assert.match(tools, /bindtap="openPSheet" data-k="hints"/, '提示:更多里那一行(原型 openTools 始终在)')
  assert.match(tools, /<text class="dt">本局线索<\/text><text class="ds">你已经知道的<\/text>/)
  const clueRows = tools.match(/<view class="drow" wx:if="\{\{([^}]*)\}\}" bindtap="(openClueDrawer|openCasebook)"/g) || []
  assert.equal(clueRows.length, 2)
  clueRows.forEach((r) => assert.doesNotMatch(r, /\.length/))
})

test('指南针每局从罗盘开始,不读不写本机', () => {
  const src = read('pages/play/utils/play-topbar.js')
  assert.doesNotMatch(src, /getStorageSync\(NAV_KEY\)|setStorageSync\(NAV_KEY/)
  const tb = require('../../pages/play/utils/play-topbar.js')
  const api = tb.methods(() => Promise.resolve({}))
  const calls = []
  const page = Object.assign({ data: {}, setData(p) { Object.assign(this.data, p) }, _setNav(on) { calls.push(on) } }, {})
  api._initTopbar.call(page)
  assert.deepEqual(calls, [])
})
