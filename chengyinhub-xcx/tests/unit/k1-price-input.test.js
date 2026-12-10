// 2026-12-01 业主:发布页金额一律整数元。打字时小数点及其后的数字丢掉,不会把小数位并进整数(39.9 → 39,不是 399)
const { test } = require('node:test')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { typingPrice, isValidPrice, priceIssue, submitPrice } = require('../../utils/price-input.js')

test('整数键盘逐字敲只留数字;粘贴进来的小数在小数点处截断', () => {
  let shown = ''
  for (const ch of '399') shown = typingPrice(shown + ch)
  assert.equal(shown, '399')
  assert.equal(typingPrice('39.99'), '39', '粘贴 39.99 → 39,不会变成 3999')
  assert.equal(typingPrice('39.00'), '39', '服务端回来的 39.00 续打不变成 3900')
  assert.equal(typingPrice('¥12a'), '12')
  assert.equal(typingPrice('.5'), '')
})

test('校验只认整数元(小数位全为 0 的旧值也算整数)', () => {
  for (const ok of ['0', '39', '39.0', '39.00']) assert.ok(isValidPrice(ok), ok)
  for (const bad of ['', '39.', '.5', '39.9', '39.99', '-1', 'abc']) assert.ok(!isValidPrice(bad), bad)
  assert.equal(priceIssue('39.9'), '票价须为整数元，不能有小数')
  assert.equal(priceIssue('100000'), '票价不能超过 99999')
  assert.equal(submitPrice('039'), '39.00')
  assert.equal(submitPrice('39.00'), '39.00')
})

test('发布活动与合作费用的金额输入用整数键盘,打字时不 Number()', () => {
  const root = path.join(__dirname, '../..')
  const wxml = zhSource(path.join(root, 'pages/publish/activity/index.wxml'))
  assert.match(wxml, /<input type="number" placeholder="请输入价格"/)
  const js = zhSource(path.join(root, 'pages/publish/activity/index.js'))
  assert.match(js, /field === 'price' \? priceInput\.typingPrice\(value\)/)
  const invite = zhSource(path.join(root, 'pages/coop/invite/index.js'))
  assert.match(invite, /priceInput\.typingPrice\(e\.detail\.value\)/)
})
