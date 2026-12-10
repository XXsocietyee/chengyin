'use strict'
// x-design1 D6:通行证页不再列「兑换码 暂不可兑换」「付费模板」等不可用行
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const wxml = read('subpackageMember/market/passes/index.wxml')

test('D6:没有付费模板 / 暂不可 行', () => {
  assert.doesNotMatch(wxml, /付费模板|暂不可兑换|暂不可购买|mk-gated|workshopReason/)
})

// owner 2026-11-22 方案 B:平台兑换码入口回到通行证页,但仍守 D6 —— 只在服务端开关打开时出,不出「暂不可」行
test('D6:兑换码行只在服务端开关(redeemEnabled)打开时出', () => {
  const rows = wxml.match(/<view[^>]*>\s*<view class="mk-row__main"><text class="mk-row__title">\{\{L\.code\|\|'兑换码'\}\}<\/text>/g) || []
  assert.equal(rows.length, 1)
  assert.match(rows[0], /wx:if="\{\{redeemEnabled\}\}"/)
})

test('D6:主题库入口仍只在商店页 ready 且服务端开放(member)时出,orders/gifts 分支不串到商店页', () => {
  // 2026-12-04:#20(6e1f4e4e)「通票商城空态链」把主题库 / 兑换码行挪进 shop 分支内部(外层再判 state === 'ready'),
  // 原先夹在 shop 与 orders 之间的独立 wx:if 块会截断 wx:elif 链。条件不变:商店页 + ready + member。
  const shopAt = wxml.indexOf(`<block wx:elif="{{tab === 'shop'}}">`)
  const ordersAt = wxml.indexOf(`<block wx:elif="{{tab === 'orders'}}">`)
  assert.ok(shopAt > 0 && ordersAt > shopAt, 'shop → orders 同一条 wx:elif 链')
  const shop = wxml.slice(shopAt, ordersAt)
  assert.match(shop, /<block wx:if="\{\{state === 'ready'\}\}">\s*<view class="mk-row mk-row--go(?: cy-fade-in)?" wx:if="\{\{member\}\}" bindtap="goLibrary"/)
  assert.match(shop, /<\/block>\s*<\/block>\s*$/, 'shop 分支收口后紧接 orders,中间不夹独立块')
  assert.equal((wxml.match(/bindtap="goLibrary"/g) || []).length, 1, '主题库入口只此一处,不串到 orders/gifts')
})

test('D6:页面不再请求 /api/workshop/capabilities,也没有无人消费的 workshopReason', () => {
  const js = read('subpackageMember/market/passes/index.js')
  assert.doesNotMatch(js, /workshop|loadWorkshop/i)
})
