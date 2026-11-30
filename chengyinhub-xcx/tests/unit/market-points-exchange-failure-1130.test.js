// 1130 P1:积分兑换下单失败只显示「操作失败」/通用句 —— 要把服务端原因放到页面原有的 buyError 位置。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const mv = require(path.join(ROOT, 'subpackageMember/utils/market-view.js'))

test('已登记的 reasonCode 用登记文案(积分不足)', () => {
  assert.equal(mv.orderFailureText({ code: 402, reasonCode: 'POINTS_INSUFFICIENT', msg: '积分不足' }), '积分不足')
})

test('未登记的码用服务端原话,不吞成通用句', () => {
  assert.equal(mv.orderFailureText({ code: 409, reasonCode: 'POINTS_CONFLICT', msg: '积分不足，请重试' }), '积分不足，请重试')
  assert.equal(mv.orderFailureText({ code: 409, reasonCode: 'ALREADY_EXCHANGED', msg: '你已兑换过该商品' }), '你已兑换过该商品')
})

test('没有码时用服务端原话并去掉内部编号', () => {
  assert.equal(mv.orderFailureText({ code: 500, msg: '已兑换过，topicId=990014' }), '已兑换过')
})

test('服务端只说「操作失败」或什么都没说时退回通用原因', () => {
  assert.equal(mv.orderFailureText({ code: 500, msg: '操作失败' }), '暂不可购买')
  assert.equal(mv.orderFailureText({ code: 500 }), '暂不可购买')
  assert.equal(mv.orderFailureText(null), '暂不可购买')
})

test('通票页积分兑换失败把原因写进既有 buyError(cy-inline-error)位置', () => {
  const js = fs.readFileSync(path.join(ROOT, 'subpackageMember/market/pass/index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(ROOT, 'subpackageMember/market/pass/index.wxml'), 'utf8')
  assert.match(js, /buyError: mv\.orderFailureText\(res\)/)
  assert.match(wxml, /<cy-inline-error wx:if="\{\{buyError\}\}"[^>]*title="\{\{buyError\}\}"/)
})
