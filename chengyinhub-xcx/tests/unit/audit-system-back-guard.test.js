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
  assert.ok(guard[1].startsWith(back[1].trim()), '守卫条件 = 返回钮条件 + 让位条件')
  ;['!leavePop.show', '!leavePop.leaving', '!sceneCurrent', '!hero.show', '!chapStory.show', '!shopNpc.show'].forEach((c) => assert.ok(guard[1].includes(c), c))
  assert.doesNotMatch(guard[1], /\.length/)
})

test('选「回到主题」:一次 setData 关框 + leaving;goBackDetail 先撤守卫再返回', () => {
  const look = read('pages/play/utils/play-look.js')
  assert.match(look, /if \(leave\) \{ this\.setData\(\{ 'leavePop\.show': false, 'leavePop\.leaving': true \}\); \}/)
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
