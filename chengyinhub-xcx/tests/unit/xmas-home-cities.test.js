'use strict'
// 业主 2026-12-10:首页圣诞颂歌的城市,每一座都要能买到路线;城市卡的文字与树数和城市页同一份数据。
const test = require('node:test')
const assert = require('node:assert/strict')

global.wx = global.wx || { getStorageSync: () => '', getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
global.getApp = global.getApp || (() => ({ globalData: {} }))
const { CITIES, TREE_TOTAL } = require('../../utils/index/home-xmas.js')
const DATA = require('../../subpackageJourney/data/xmas-tree-hunt.js')

test('首页城市 = 有路线、未隐藏的城,顺序、名字、树数、介绍、出发时段都与城市页数据一致', () => {
  const listed = DATA.cities.filter((c) => !c.hidden && c.routes.length > 0)
  assert.deepEqual(CITIES.map((c) => c.id), listed.map((c) => c.id))
  for (const h of CITIES) {
    const c = listed.find((x) => x.id === h.id)
    assert.equal(h.name, c.name)
    assert.equal(h.trees, c.trees.length, h.id + ' 树数')
    assert.equal(h.blurb, c.blurb, h.id + ' 介绍')
    assert.equal(h.best, c.best, h.id + ' 出发时段')
    for (const r of c.routes) assert.ok(r.topicId > 0, h.id + ' 每条路线都有主题')
  }
  assert.equal(TREE_TOTAL, listed.reduce((s, c) => s + c.trees.length, 0))
  assert.ok(!CITIES.some((c) => c.id === 'hrb'), '哈尔滨没有路线,不上首页')
})
