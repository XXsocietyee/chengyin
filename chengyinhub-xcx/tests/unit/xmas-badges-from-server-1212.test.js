'use strict'
/* 业主 2026-12-12:「Uploading badges should be possible via the web interface; it shouldn't require a second review.」
   圣诞主题的徽章名与选择站读节点 hook_text(服务器),包里的生成表只在节点没带徽章时兜底。 */
const test = require('node:test')
const assert = require('node:assert/strict')

global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
const XP = require('../../pages/play/utils/xmas-play.js')
const TOPICS = require('../../pages/play/utils/xmas-topics.js')

test('官方主题:节点带「得徽章「…」」时以服务器为准,城市 / 路线仍取生成表', () => {
  const T = 9920001, base = TOPICS.byId[T]
  const nodes = [
    { nodeId: T + 20, hookText: '拍下这里，得徽章「后台新改的名字」' },
    { nodeId: T + 21, hookText: '顺路经过 · 到了就收进图鉴' },
    { nodeId: T + 22, hookText: '拍下这里，得徽章「最后一棵树」' },
    { nodeId: T + 23, hookText: '圣诞节的早上，跟哪个幽灵走？' },
  ]
  const info = XP.infoFor(T, '圣诞颂歌', nodes)
  assert.deepEqual(info.badges, { [T + 20]: '后台新改的名字', [T + 22]: '最后一棵树' })
  assert.equal(info.choice, T + 23)
  assert.equal(info.city, base.city)
  assert.equal(info.routeName, base.routeName)
  assert.notEqual(TOPICS.byId[T].badges[T + 20], '后台新改的名字', '生成表本身不被改写')
})

test('官方主题:节点没带徽章(旧数据 / 未加载)时用生成表', () => {
  const T = 9920001
  assert.deepEqual(XP.infoFor(T, '圣诞颂歌', []), TOPICS.byId[T])
  assert.deepEqual(XP.infoFor(T, '圣诞颂歌', [{ nodeId: T + 20, hookText: '' }]).badges, TOPICS.byId[T].badges)
})

test('不在表里的圣诞主题:徽章与选择站全部来自节点', () => {
  const info = XP.infoFor(1, '圣诞寻树 · 上海 · 自建线', [{ nodeId: 5, hookText: '得徽章「甲」' }, { nodeId: 6, hookText: '跟哪个幽灵走' }])
  assert.deepEqual(info.badges, { 5: '甲' })
  assert.equal(info.choice, 6)
  assert.equal(info.cityName, '上海')
})
