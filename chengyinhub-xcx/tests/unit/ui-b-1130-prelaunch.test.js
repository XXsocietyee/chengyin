'use strict';
// 1126 预上线复核 UI-B 批(1130 收口):B1 / B5 / B7 / B11 / B12 / B14 / B15 / B17 的源码与行为契约。
const { test } = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => zhSource(path.join(ROOT, rel));

test('B1 人均价非整元一位小数、整元不带小数(真实分不动),人均与合计不折行', () => {
  const money = require('../../utils/money-format.js');
  assert.equal(money.yuanOne(24.95), '¥25');
  assert.equal(money.yuanOne(24.9), '¥24.9');
  assert.equal(money.yuanOne(30), '¥30');
  assert.equal(money.yuanOne(null), null);
  // 合计等真实价格仍走原口径,不被四舍五入
  assert.equal(money.yuan(49.9), '¥49.9');
  assert.equal(money.yuan(12.35), '¥12.35');

  const { buyOptions } = require('../../pages/topic/utils/topic-motion.js');
  const opts = buyOptions({ id: 9, selfPlay: 1, selfPlayPrice: 29.9 }, [{
    productId: 5, productName: '主题·双人票', purchaseRoute: 1, cashAvailable: true, seatCount: 2,
    cashPrice: 49.9, perPersonCashPrice: 24.95, items: [{ topicId: 9 }]
  }]);
  const duo = opts.find((o) => o.kind === 'product');
  assert.ok(duo, '双人票应列出');
  assert.equal(duo.perPersonText, '人均 ¥25');
  assert.equal(duo.price, 49.9, '数据里保留真实分');

  assert.match(read('pages/topic/components/cy/self-play-checkout/index.wxss'), /\.ck__opt-l \{[^}]*white-space: nowrap;/);
  assert.match(read('pages/topic/index/index.wxss'), /\.btotal__pp \{[^}]*white-space: nowrap;/);
});

test('B5 模板页底部留白按浮钮真实尺寸算,末行不压在「+」下', () => {
  const wxss = read('pages/template/index.wxss');
  const m = wxss.match(/\.tpl-bottom-safe \{([^}]*)\}/);
  assert.ok(m);
  assert.match(m[1], /var\(--cy-comp-publish-trigger\)/);
  assert.match(m[1], /var\(--cy-tabbar-h\)/);
  assert.match(read('pages/template/index.wxml'), /<view class="tpl-bottom-safe"><\/view>/);
});

test('B7 已完成的参与卡不出「时间待定」「未核销」', () => {
  const PAGE = path.resolve(__dirname, '../../subpackageMember/mycanyu/mycanyu.js');
  let config = null;
  global.getApp = () => ({ globalData: {}, sendRequest() { return { abort() {} }; } });
  global.Page = (c) => { config = c; };
  global.wx = global.wx || {};
  delete require.cache[require.resolve(PAGE)];
  require(PAGE);
  const vm = Object.assign({}, config);
  const done = vm.normalize({ id: 1, ownerType: 1, registrationStatus: 2, paymentStatus: 2, topicCompleted: true, verificationStatus: 0, cmsTopic: { name: 'T' } });
  assert.equal(done.stateKey, 'completed');
  assert.equal(done.dateText, '');
  assert.equal(done.verificationText, '');
  const verified = vm.normalize({ id: 2, ownerType: 1, registrationStatus: 2, paymentStatus: 2, verificationStatus: 1, cmsTopic: { name: 'T', startDate: '2026-11-01', endDate: '2026-11-02' } });
  assert.equal(verified.stateKey, 'completed');
  assert.equal(verified.dateText, '11.01 - 11.02');
  assert.equal(verified.verificationText, '已核销');
  const open = vm.normalize({ id: 3, ownerType: 1, registrationStatus: 2, paymentStatus: 2, verificationStatus: 0, cmsTopic: { name: 'T' } });
  assert.notEqual(open.stateKey, 'completed');
  assert.equal(open.dateText, '时间待定');
  assert.equal(open.verificationText, '未核销');

  const wxml = read('subpackageMember/mycanyu/mycanyu.wxml');
  assert.match(wxml, /class="canyubox_li_right_time" wx:if="\{\{item\.dateText\}\}"/);
  assert.match(wxml, /<cy-badge wx:if="\{\{item\.verificationText\}\}"/);
});

test('B11 我的队伍:「附近在招募」只在附近招募 tab,不在「我的」tab', () => {
  const wxml = read('subpackageRoam/my-teams/index.wxml');
  assert.doesNotMatch(wxml, /<view[^>]*>附近在招募<\/view>/);
  assert.match(wxml, /<block wx:if="\{\{lobby && tab === 'open'\}\}">/);
  assert.match(wxml, /<block wx:elif="\{\{tab === 'open'\}\}">/);
  assert.doesNotMatch(wxml, /!groups\.length && !mineError\)\)/);
});

test('B12 空态已说明时不再叠计数行', () => {
  assert.match(read('pages/activity/list/index.wxml'), /<view class="oe-summary">\{\{events\.length \? summary : ''\}\}<\/view>/);
  assert.match(read('subpackageP3/pages/stamp-album/index/index.wxml'), /<view class="al-hd" wx:if="\{\{loaded && total\}\}">/);
  assert.match(read('subpackageRoam/components/cy/scene-roam-stamp-album/index.wxml'), /<text class="album-sub" wx:if="\{\{loaded && total\}\}">/);
});

test('B14 无权限 / 找不到不给「重试」,给返回', () => {
  const wxml = read('pages/coop/invite/index.wxml');
  assert.match(wxml, /wx:elif="\{\{topicsState === 'permission'\}\}"[^>]*retry="返回" bind:retry="leaveDenied"/);
  assert.match(wxml, /wx:elif="\{\{targetsState === 'permission'\}\}"[^>]*retry="返回" bind:retry="leaveDenied"/);
  assert.match(read('pages/coop/invite/index.js'), /leaveDenied\(\) \{ wx\.navigateBack\(\{ fail: \(\) => wx\.redirectTo\(\{ url: '\/pages\/coop\/list\/index' \}\) \}\); \}/);

  const pc = read('pages/play/poi-challenge/index.wxml');
  assert.match(pc, /retry="\{\{retryable \? '重试' : ''\}\}"/);
  assert.match(pc, /bindtap="exit"[^>]*>返回地图</);
  const js = read('pages/play/poi-challenge/index.js');
  assert.match(js, /retryable: false, errorText: '没有找到这个地点'/);
  assert.match(js, /retryable: false, errorText: '这个地点的挑战暂未开放'/);
  assert.match(js, /retryable: false, errorText: '这个地点还没有配置挑战'/);
  assert.match(js, /retryable: true, errorText: '网络异常，请重试'/);
});

test('B15 设置页「发票」入口跟发票开关走,关着不摆', () => {
  assert.match(read('pages/shezhi/shezhi.wxml'), /<cy-cell wx:if="\{\{invoiceOn\}\}" id="settings-invoice"/);
  const js = read('pages/shezhi/shezhi.js');
  assert.match(js, /invoiceOn: false/);
  assert.match(js, /invoiceOn: !!\(app\.globalData && app\.globalData\.features && app\.globalData\.features\.userInvoice === true\)/);
});

test('B17 收益页提现提示条抬到空态按钮之上', () => {
  assert.match(read('subpackageA/pages/assetcenter/earnings/index.wxml'), /<cy-toast id="cy-toast" lift \/>/);
  assert.match(read('components/cy/toast/index.wxss'), /\.ct\.ct--lift \{ bottom:/);
});
