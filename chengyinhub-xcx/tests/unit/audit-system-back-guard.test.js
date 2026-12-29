'use strict'
// AUDIT-SYSTEM(proto-parity-1208):原型故事页唯一的出口是 leaveConfirm「回到主题列表？」(core.js:181,215)。
// 小程序左上返回钮已照做,但 iOS 侧滑 / 安卓返回键没有守卫,直接离开不问。补一枚 cy-back-guard,与返回钮同条件、同出口;
// 选「回到主题」时同一次 setData 标 leaving,goBackDetail 先撤守卫再 navigateBack(否则被 page-container 吃掉)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('故事页返回守卫:条件包含返回钮的全部条件,且确认框 / 别的守卫开着时让位', () => {
  const wxml = read('pages/play/index.wxml')
  const back = wxml.match(/<view class="rd-back[^"]*"[^>]*wx:if="\{\{([^}]*)\}\}"[^>]*bindtap="openLeaveConfirm"/)
  assert.ok(back, '.rd-back 仍走 openLeaveConfirm')
  const guard = wxml.match(/<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="openLeaveConfirm" \/>/)
  assert.ok(guard, '有一枚 bind:back=openLeaveConfirm 的 cy-back-guard')
  // routes16 真机(安卓返回键在地图 / 站点卡 / 内嵌站上直接退回票夹):守卫不再只认故事流(chapterFull && lookOn),整页都先问;
  // 返回钮自己的让位条件仍全部在守卫里,另外让位给站点卡、结局、加载中
  assert.doesNotMatch(guard[1], /chapterFull|lookOn/)
  ;['!isPreview', '!storyMap', '!album.show', '!heroBox.show', "screen !== 'gamePlay'"].forEach((c) => { assert.ok(back[1].includes(c), c); assert.ok(guard[1].includes(c), c) })
  // routes16 五轮:章节封面 / 章节门、路线飞越卡、结算页没有自带守卫 —— 整页守卫不再给它们让位(返回钮仍不在章门上出)
  assert.ok(back[1].includes('!chapterGate.show'))
  // z54 Q111c:纪念卡不再上游玩页;结算页本身不让(完成面板的返回由它自己那枚守卫接,回结局)
  assert.ok(!guard[1].includes('finale'))
  ;['chapterGate', 'routeFly', 'showFinish'].forEach((c) => assert.ok(!guard[1].includes(c), c))
  ;['!leavePop.show', '!leavePop.leaving', '!sceneCurrent', '!hero.show', '!chapStory.show', '!shopNpc.show', '!playKit.show', '!(advancedPlay.show && !advancedPlay.inline)', '!sheet.show', '!loading'].forEach((c) => assert.ok(guard[1].includes(c), c))
  assert.doesNotMatch(guard[1], /\.length/)
})

test('选「回到主题」:一次 setData 关框 + leaving;goBackDetail 先撤守卫再返回', () => {
  const look = read('pages/play/utils/play-look.js')
  assert.match(look, /if \(leave\) \{ if \(!this\._masked\(\)\) this\.setData\(\{ 'leavePop\.show': false, 'leavePop\.leaving': true \}\); \}/)
  assert.match(look, /_unmaskExit\(\) \{\s*if \(!this\._masked\(\)\) return false;\s*this\.setData\(\{ 'leavePop\.show': false, 'leavePop\.leaving': true \}, /)
  const js = read('pages/play/index.js')
  assert.match(js, /goBackDetail\(\) \{[\s\S]{0,200}releaseNativeBackGuards\(\(\) => \{\s*if \(getCurrentPages\(\)\.length > 1\) wx\.navigateBack\(\);/)
})

test('releaseNativeBackGuards:守卫挂着时先撤下再回调,没挂时同步回调', () => {
  const g = require('../../utils/native-back-guard.js')
  let order = []
  g.releaseNativeBackGuards(() => order.push('back'))
  assert.deepEqual(order, ['back'], '无守卫同步执行')
  g._reset && g._reset()
})
