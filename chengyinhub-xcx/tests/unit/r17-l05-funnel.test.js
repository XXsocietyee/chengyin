'use strict';
// r17-L05 漏斗断点五件套(SYNTHESIS #5;c8-P0-2/3、c8-P1-2、c1-P0-3、c1-P1-1/7)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const sp = require('../../subpackageJourney/utils/settle-public.js');

test('① 朋友圈 query:pub=1 + 公开 id + 路线名 + ref,不带分享人的 runId', () => {
  const q = sp.timelineQuery({ activityId: '', topicId: '9913001', topicName: '大鹏 所城', ref: 'a b' });
  assert.equal(q, 'pub=1&topicId=9913001&topicName=' + encodeURIComponent('大鹏 所城') + '&ref=a%20b');
  assert.doesNotMatch(q, /runId/);
  assert.equal(sp.timelineQuery({ topicId: 'x' }), 'pub=1');
});

test('① 公开打开:pub=1 或单页模式(1154,老卡也算)才走公开;落点带 ref,活动优先', () => {
  assert.equal(sp.isPublicOpen({ pub: '1' }, 1001), true);
  assert.equal(sp.isPublicOpen({ topicId: '1', runId: '2' }, 1154), true);
  assert.equal(sp.isPublicOpen({ topicId: '1', runId: '2' }, 1001), false);
  assert.equal(sp.publicTarget({ topicId: '12', ref: 'tok%2B1' }), '/pages/topic/index/index?id=12&ref=tok%2B1');
  assert.equal(sp.publicTarget({ topicId: '12', ref: 'a&b=c' }), '/pages/topic/index/index?id=12', '不像凭据的 ref 不拼');
  assert.equal(sp.publicTarget({ activityId: '5', topicId: '12' }), '/pages/activity/detail/index?id=5');
  assert.equal(sp.publicTarget({ topicId: '0' }), '');
  assert.match(sp.publicCard('路线').title, /《路线》/);
  assert.match(sp.publicCard('').sub, /前往小程序/);
});

test('① settle:公开模式不读要登录的战报;朋友圈 query 用 settle-public;好友卡与朋友圈共用一枚凭据', () => {
  const js = read('subpackageJourney/pages/settle/index.js');
  const onLoad = js.slice(js.indexOf('onLoad(options)'), js.indexOf('\n  _openPublic(o) {'));
  assert.ok(onLoad.indexOf('settlePublic.isPublicOpen(o)') >= 0 && onLoad.indexOf('settlePublic.isPublicOpen(o)') < onLoad.indexOf('this.reload()'));
  assert.match(js, /_openPublic\(o\) \{[\s\S]*?isSinglePage\(\)\) \{ wx\.redirectTo/);
  assert.match(js, /onShareTimeline\(\) \{[\s\S]*?settlePublic\.timelineQuery\(/);
  assert.doesNotMatch(js.slice(js.indexOf('onShareTimeline()'), js.indexOf('onShareAppMessage()')), /runId=/);
  assert.match(js, /Promise\.all\(\[this\._ensureShareRef\(\), this\._cardImageUrl\(\)\]\)/);
  assert.match(read('subpackageJourney/pages/settle/index.wxml'), /sub="\{\{stateSub\}\}"/);
});

test('① landing「去看看」把推荐凭据带到详情页(详情页 onLoad 里 referral.capture)', () => {
  const js = read('subpackageJourney/pages/landing/index.js');
  assert.match(js, /_goTarget\(\) \{[\s\S]*?this\._kind === 'referral' \? base \+ '&ref=' \+ encodeURIComponent\(this\._token\) : base/);
  assert.match(read('pages/topic/index/index.js'), /onLoad\(options\) \{ referral\.capture\(options\);/);
});

test('② 报价带平台;iPhone 付不了现金时报价就给原因、付款按钮不可点', () => {
  for (const rel of ['../../pages/topic/shared/utils/commerce/product-order.js', '../../subpackageMember/shared/utils/commerce/product-order.js']) {
    const po = require(rel);
    assert.deepEqual(po.quoteRequest(9, 1, 'ios'), { productId: 9, quantity: 1, fulfillmentKind: 1, clientPlatform: 'ios' });
    assert.deepEqual(po.quoteRequest(9, 2, ''), { productId: 9, quantity: 1, fulfillmentKind: 2 }, '读不到平台就不带,与旧请求一致');
    assert.deepEqual(po.quoteRequest(9, 1, 'iOS').clientPlatform, 'ios');
    const cash = po.cashQuote({ availablePayModes: [2], totalCashAmount: 59, quoteSign: 's', quoteExpiresAt: Date.now() + 6e5, iosBlocked: true, cashUnavailableReason: 'IOS_CASH_UNAVAILABLE' });
    assert.equal(cash.buyable, false);
    assert.match(cash.reason, /iPhone 暂不支持，可在安卓或电脑微信购买/);
  }
  const mv = require('../../subpackageMember/utils/market-view.js');
  const view = mv.purchaseView({ purchaseRoute: 1, availablePayModes: [2], totalPointsAmount: 100, totalCashAmount: 59, quoteSign: 's', quoteExpiresAt: Date.now() + 6e5, iosBlocked: true, cashUnavailableReason: 'IOS_CASH_UNAVAILABLE' });
  assert.equal(view.state, 'buyable', '积分方式仍可买');
  assert.match(view.reason, /iPhone/);
  assert.match(read('subpackageMember/market/pass/index.js'), /JSON\.stringify\(mv\.quoteRequest\(Number\(this\._id\), fulfillmentKind\)\)/);
});

test('④ 冷启动返回 / 缺参 CTA 回首页 tab,不再 reLaunch 创作者的模板页', () => {
  const js = read('pages/topic/index/index.js');
  assert.match(js, /goTopicList\(\) \{\s*wx\.switchTab\(\{ url: '\/pages\/index\/index'/);
  assert.doesNotMatch(js, /reLaunch\(\{ url: '\/pages\/template\/index' \}\)/);
});

test('⑤ 海报标题用路线名,「获得徽章」= 屏上徽章堆(实际拿到的)', () => {
  const js = read('pages/play/index.js');
  assert.match(js, /medals: \(this\.data\.finishMedalList \|\| \[\]\)\.length, topicName: this\.data\.topicName,/);
  assert.match(js, /g\.fillText\(String\(artwork\.topicName \|\| artwork\.chapter\.name \|\| '城市探索'\)/);
  assert.doesNotMatch(js, /nodes\.filter\(\(n\) => n\.medalName \|\| n\.medalImg\)\.length/);
});
