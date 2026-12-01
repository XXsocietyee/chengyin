// F4 §0 遗留:三处绕开共享金额格式化的地方改走 utils/money-format.js / utils/wxs/money.wxs(整元不带小数)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('结算页组合包「省多少」整元不带小数', () => {
  const quoteView = require('../../pages/activity/utils/quote-view.js');
  const src = read('pages/activity/utils/quote-view.js');
  assert.match(src, /'省 ' \+ moneyFormat\.yuan\(o\.differenceAmount\)/);
  assert.doesNotMatch(src, /'省 ¥' \+/);
  assert.equal(typeof quoteView, 'object');
});

test('商家台账退款金额不再手写 toFixed(2)', () => {
  const src = read('pages/merchant/ledger/index.js');
  assert.doesNotMatch(src, /amountCents \/ 100\)\.toFixed\(2\)/);
  const { yuan } = require('../../utils/money-format.js');
  assert.equal(yuan(3900 / 100), '¥39');
  assert.equal(yuan(1499 / 100), '¥14.99');
});

test('发布页票种卡票价走 money.wxs', () => {
  const step3 = read('pages/publish/fabu/step3.wxml');
  assert.doesNotMatch(step3, /'¥' \+ ticket\.price/);
  assert.match(step3, /money\.amount\(ticket\.price\)/);
  assert.match(read('pages/publish/fabu/index.wxml'), /<wxs src="\.\.\/\.\.\/\.\.\/utils\/wxs\/money\.wxs" module="money" \/>/);
});
