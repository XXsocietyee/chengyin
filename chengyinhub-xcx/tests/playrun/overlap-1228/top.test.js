'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tree, find } = require('../m7-f/wxml-tree')
const H = require('../../helpers/route-playthrough-page')
const { createNetworkStatus } = require('../../../utils/network-status')
const nt = {}
new Function('module', fs.readFileSync(require.resolve('../../../pages/play/utils/wxs/note-top.wxs'), 'utf8'))(nt)
const bar = data => find(tree(require.resolve('../../../pages/play/play-topbar.wxml'), {
  chrome: { contentTop: 76 }, chapterFull: true, dice: { on: false }, netOff: true, nt: nt.exports, ...data,
}), 'net-bar')

test('普通阅读断网和缓存重试条在指南针、距离和展开雷达之下，不改其他场景', () => {
  for (const navMap of [false, true]) for (const netOff of [false, true]) {
    const bars = bar({ navMap, netOff, routeCopy: true })
    assert.equal(bars.length, 1)
    assert.match(bars[0][1].style, /background:var\(--cy-color-bg-page\)/, '透出下方正文')
    const pos = bars[0][1].style.match(/top:calc\(76px \+ (\d+)rpx\)/)
    assert.ok(pos && Number(pos[1]) >= (navMap ? 288 : 141), bars[0][1].style)
  }
  for (const opt of [{ chapterFull: false }, { carol: true }, { playKit: { quiz: true } }]) {
    assert.match(bar(opt)[0][1].style, /top:76px;.*pointer-events:none/)
  }
  assert.equal(bar({ dice: { on: true }, playKit: { quiz: true } }).length, 0)
})

test('真断网条点按只复核网络，迟到结果不能覆盖新断网，恢复自行收掉；指南针仍可点', () => {
  H.installGlobals()
  const page = H.makePage(H.loadPageConfig(), { topicId: 1 })
  const app = getApp()
  global.getApp = () => app
  const checks = []
  let signal
  const status = createNetworkStatus({ getNetworkType(q) { checks.push(q) }, onNetworkStatusChange(fn) { signal = fn } })
  const subscribed = new Error('已订阅')
  app.networkStatus = { ...status, subscribe(fn) { status.subscribe(fn); throw subscribed } }
  let map = 0
  Object.assign(page, { _skyBoot() {}, _enterNote() {}, _packSkyInit() {}, _routeCopyBack() {}, _netBack() {}, openMapPopup() { map++ } })
  assert.throws(() => page.onLoad({}), subscribed)
  Object.assign(page.data, { chapterFull: true, lookOn: true, dice: { on: false } })
  checks.shift().success({ networkType: 'none' })
  const attrs = bar(page.data)[0][1]
  assert.doesNotMatch(attrs.style, /pointer-events:none/)
  assert.equal(attrs['aria-role'], 'button')
  const tap = () => page[attrs.catchtap]()
  tap()
  signal({ isConnected: false })
  checks.shift().success({ networkType: 'wifi' })
  assert.equal(page.data.netOff, true)
  const source = fs.readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
  page[source.match(/class="fx-story__compass {{[^>]+bindtap="(\w+)"/)[1]]()
  assert.equal(map, 1)
  tap()
  checks.shift().success({ networkType: 'wifi' })
  assert.equal(page.data.netOff, false)
  assert.equal(bar(page.data).length, 0)
})

test('打开工具、提示、背包时让前景接管触摸，收回后仍显示真实断网或缓存状态', () => {
  const root = fs.readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8').match(/^<view class="[^"]+" style="([^"]+)"/)[1]
  const visible = d => {
    const data = { nt: nt.exports, chrome: {}, chapterFull: true, cast: {}, ...d }
    const css = root.replace(/\{\{(.*?)\}\}/g, (_, expr) => new Function('d', 'with(d){return (' + expr + ')}')(
      new Proxy(data, { has: (_, k) => typeof k === 'string' })))
    const file = require.resolve('../../../pages/play/play-topbar.wxml')
    const layer = tree(file, data).find(n => n[1]?.style === 'display:var(--story-notices,block)')
    assert.equal(find([layer], 'net-bar').length, 1)
    return !css.includes('--story-notices:none;')
  }
  for (const dice of [{ on: false }, { on: true }]) for (const netOff of [true, false]) {
    const d = { dice, netOff, routeCopy: true }
    for (const layer of [{ sessionToolsOpen: true }, { pSheet: 'hints' }, { themeBackpackOpen: true }]) {
      assert.equal(visible({ ...d, ...layer }), false)
      assert.equal(visible({ ...d, ...layer, carol: true }), true)
    }
    assert.equal(visible(d), true)
  }
})
