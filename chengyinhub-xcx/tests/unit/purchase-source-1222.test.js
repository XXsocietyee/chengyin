// 每笔购买记下从哪一页来(通行证定价复盘要用);通行证与商品页的付款过程、成交都有记录。
const { afterEach, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const file = (rel) => path.join(ROOT, rel);
const saved = { getApp: global.getApp, Page: global.Page, wx: global.wx, getCurrentPages: global.getCurrentPages };
afterEach(() => Object.assign(global, saved));

test('来源:有上一页记路由,直接打开记微信场景值,取不到为空', () => {
  const entryFrom = require('../../utils/entry-from.js');
  global.getCurrentPages = () => [{ route: 'pages/index/index' }, { route: 'pages/topic/index/index' }];
  assert.equal(entryFrom(), 'pages/index/index');
  global.getCurrentPages = () => [{ route: 'pages/topic/index/index' }];
  global.wx = { getEnterOptionsSync: () => ({ scene: 1007 }) };
  assert.equal(entryFrom(), 'scene_1007');
  global.wx = {};
  assert.equal(entryFrom(), '');
});

function load(rel, stubs) {
  const tracked = []; let config = null;
  const mocks = Object.assign({ 'utils/analytics.js': { track: (name, p) => { tracked.push({ name, bizType: p.bizType, ...p.properties }); return true; } } }, stubs);
  const old = {};
  for (const [k, exports] of Object.entries(mocks)) { old[k] = require.cache[file(k)]; require.cache[file(k)] = { id: file(k), filename: file(k), loaded: true, exports }; }
  const requests = []; const payments = [];
  const app = { globalData: {}, getUserID: () => 7, sendRequest: (o) => requests.push(o) };
  global.getApp = () => app; global.Page = (c) => { config = c; };
  global.wx = { requestPayment: (o) => payments.push(o), getSystemInfoSync: () => ({ platform: 'ios' }), redirectTo() {}, showToast() {} };
  delete require.cache[file(rel)];
  try { require(file(rel)); } finally {
    delete require.cache[file(rel)];
    for (const k of Object.keys(mocks)) { if (old[k]) require.cache[file(k)] = old[k]; else delete require.cache[file(k)]; }
  }
  const vm = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)), setData(d) { Object.assign(this.data, d); } });
  return { vm, tracked, requests, payments };
}

test('¥39 通行证:开始付款、取消、失败、成交都记来源;结果未知不记', async () => {
  let result;
  const flow = { purchase: () => Object.assign(Promise.resolve(result), { cancel() {} }), newRequestId: () => 'r1' };
  const { vm, tracked } = load('subpackageMember/market/membership/index.js', { 'subpackageMember/utils/platform-pass-pay.js': flow });
  const session = require('../../utils/session/login-reload.js');
  const run = async (r) => {
    result = r; tracked.length = 0;
    vm._from = 'pages/topic/index/index'; vm._readOwner = session.identity(global.getApp());
    vm.data.agreed = true; vm.data.buying = false; vm.data.view = { selected: 'MONTH', channel: 'XPAY', priceFen: 3900, days: 30 };
    vm.onBuy(); await new Promise((d) => setImmediate(d));
    return tracked.slice();
  };
  const base = { bizType: 'platform_pass', from: 'pages/topic/index/index' };
  const start = { name: 'pay_start', channel: 'xpay', plan: 'MONTH', ...base };
  assert.deepEqual(await run({ state: 'paid', orderNo: 'PP1', order: {} }), [start, { name: 'pass_purchase', plan: 'MONTH', orderNo: 'PP1', ...base }]);
  assert.deepEqual(await run({ state: 'cancelled', orderNo: 'PP1' }), [start, { name: 'pay_cancel', reason: 'user_cancel', ...base }]);
  assert.deepEqual(await run({ state: 'failed' }), [start, { name: 'pay_fail', reason: 'failed', ...base }]);
  assert.deepEqual(await run({ state: 'pending', orderNo: 'PP1' }), [start]);
});

test('商品页(多人票、送礼):付款过程与成交都记,送礼标 kind=gift', () => {
  const { vm, tracked, requests, payments } = load('subpackageMember/market/pass/index.js');
  Object.assign(vm, { _id: '11', _from: 'pages/index/index', _reqMode: 1, _toOrders() {} });
  vm.data.forGift = true;
  vm._afterOrder({ statusLabel: 'PENDING_CASH', orderNo: 'MO2' });
  requests.pop().success({ code: 200, data: { payParams: { package: 'p' } } });
  payments[0].success();
  requests.pop().success({ code: 200, data: { statusLabel: 'PAID', orderNo: 'MO2' } });
  const base = { bizType: 'market_product', from: 'pages/index/index', kind: 'gift' };
  assert.deepEqual(tracked, [{ name: 'pay_start', channel: 'wxpay', ...base }, { name: 'product_purchase', productId: 11, payMode: 1, orderNo: 'MO2', ...base }]);
});
