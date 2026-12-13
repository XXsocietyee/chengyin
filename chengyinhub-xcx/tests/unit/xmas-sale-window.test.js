'use strict'
// 业主 2026-12-10:圣诞颂歌 12.15–1.5 开售;首页圣诞屏同一窗口;结账页不露售卖闸的字段名原话。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

global.wx = global.wx || { getStorageSync: () => '', getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
global.getApp = global.getApp || (() => ({ globalData: {} }))
const { isXmasOn } = require('../../utils/index/home-xmas.js')

test('首页圣诞屏:业主 2026-12-13 主题一发布就露出,正式版到 1.3(含)收起,开发 / 体验版常开', () => {
  const at = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12) }   // 手机本地日期
  assert.equal(isXmasOn(at('2026-12-13'), 'release'), true)
  assert.equal(isXmasOn(at('2026-12-14'), 'release'), true)
  assert.equal(isXmasOn(at('2026-12-15'), 'release'), true)
  assert.equal(isXmasOn(at('2026-12-31'), 'release'), true)
  assert.equal(isXmasOn(at('2027-01-03'), 'release'), true)
  assert.equal(isXmasOn(at('2027-01-04'), 'release'), false)
  assert.equal(isXmasOn(at('2026-11-01'), 'trial'), true)
})

test('结账页:未开售 / 已停售的售卖闸原话换成人话', () => {
  const js = fs.readFileSync(path.join(__dirname, '../../pages/topic/index/index.js'), 'utf8')
  const src = js.match(/function saleRefusal\(msg\) \{[^\n]*\}/)[0]
  const saleRefusal = new Function(src + '; return saleRefusal')()
  assert.equal(saleRefusal('sellingStartedAt 尚未到达，拒绝售卖'), '还没开售，开售后再来')
  assert.equal(saleRefusal('saleEndAt 已到，自玩通行证不可再售'), '已停售')
  assert.equal(saleRefusal('主题活动已下架'), '主题活动已下架')
  assert.equal((js.match(/facts\.refusal = saleRefusal\(res && res\.msg\)/g) || []).length, 2)
})
