'use strict';
// r17 L17:c1 玩家旅程复查(cloud-1-player-journey)里不归 wave-1 车道的条目。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('c1-P1-2 城市路线目录:卡片四件事 + 有评分才写评分,评分高的在前', () => {
  const CR = require('../../pages/topic/utils/city-routes.js');
  assert.deepEqual(CR.query('深圳市'), { pageNum: 1, pageSize: 50, city_keyword: '深圳' });
  assert.equal(CR.query('').city_keyword, '上海');
  const a = CR.card({ id: 1, name: 'A', imgUrl: 'x', totalTime: 5400, totalMileage: 2.24, locationCount: 7, minAmout: 39, selfPlayPrice: 29, difficulty: 'hard' });
  assert.equal(a.facts, '全程约 1 小时 30 分 · 步行 2.2 公里 · 7 站 · 烧脑');
  assert.equal(a.price, '¥29 起');
  assert.equal(a.rating, '');
  const ex = CR.card({ id: 2, name: '探店', productType: 2, totalTime: 3600, averageRating: 4.66, ratingTotal: 3 });
  assert.equal(ex.facts, '');   // 自由探索没有路线数字
  assert.equal(ex.rating, '4.7');
  assert.deepEqual(CR.cards([{ id: 1 }, { id: 2, averageRating: 4, ratingTotal: 1 }, { id: 3 }]).map((c) => c.id), [2, 1, 3]);
  assert.match(read('app.json'), /"routes\/index"/);
  assert.match(read('pages/index/index.js'), /goCityRoutes\(\) \{ wx\.navigateTo\(\{ url: '\/pages\/topic\/routes\/index\?city='/);
});

test('c1-P1-3 详情数据条:服务端给了难度才出「难度」格', () => {
  const { buildTopicStatBar } = require('../../pages/topic/utils/topic-detail-facts.js');
  assert.deepEqual(buildTopicStatBar({ difficulty: 'easy' }).map((c) => [c.label, c.value]), [['难度', '轻松']]);
  assert.deepEqual(buildTopicStatBar({ difficulty: 'weird' }), []);
});

test('c1-P1-4 结果未知只给一句:不再把「网络异常，请重试」拼进待确认', () => {
  const nf = require('../../pages/play/utils/play-net-fail.js');
  assert.equal(nf.unknownText('网络异常，请重试', nf.UNKNOWN_GAME_TEXT), nf.UNKNOWN_GAME_TEXT);
  assert.equal(nf.unknownText('核销服务暂不可用', 'X'), '核销服务暂不可用；X');
  assert.doesNotMatch(read('pages/play/index.js'), /请重新进入后查看，暂请勿重复提交/);
});

test('c1-P1-8 / P1-9 / P2-13:海报文案不承诺「从第一站开始」;菜单常驻客服行;收尾页链到徽章墙', () => {
  assert.doesNotMatch(read('pages/playkit/components/proto-sheets/index.wxml'), /扫码直接从第一站开始/);
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<button class="drow drow--btn" open-type="contact"[^>]*>[\s\S]{0,200}联系客服/);   // integ/r17:与 L22「遇到问题」反馈行并存,本行改称联系客服
  assert.match(wxml, /bindtap="openBadgeWall"/);
});

test('c1-P2-3 街面路线(无站点码)不提扫码', () => {
  const acc = require('../../pages/play/utils/play-accuracy.js');
  assert.match(acc.lowAccuracyHint(true), /扫码/);
  assert.doesNotMatch(acc.lowAccuracyHint(false), /扫码/);
});

test('c1-P2-5 普通作答提示计数写「下一条」,缺价不写 0 积分', () => {
  const { plainHintLabel, hintCostLabel } = require('../../pages/play/utils/puzzle-hint-label.js');
  assert.equal(plainHintLabel(0, 2), '1/2');
  assert.equal(plainHintLabel(1, 2), '2/2');
  assert.equal(plainHintLabel(2, 2), '2/2');
  assert.equal(hintCostLabel(0), '解锁');
  assert.equal(hintCostLabel(5), '5积分');
});

test('c1-P2-9 圣诞弹窗日期由开门日与首页收起日拼出,不再手写 12.20 — 12.26', () => {
  const hx = require('../../utils/index/home-xmas.js');
  assert.equal(hx.POP_SPAN, '12.15 — 1.3');
  assert.doesNotMatch(read('pages/index/index.wxml'), /12\.20 — 12\.26/);
});

test('c1-IMPROVE-4 剩余路程:直线累加 + 全程时长按剩余站数占比', () => {
  const { remainingText } = require('../../pages/play/utils/remaining-route.js');
  assert.equal(remainingText([{ lat: 31.23, lng: 121.47, done: true }, { lat: 31.24, lng: 121.47 }, { lat: 31.25, lng: 121.48 }], 5400), '还剩约 60 分钟 · 2.6 公里');
  assert.equal(remainingText([{ done: true }], 3600), '');
  assert.equal(remainingText([], 3600), '');
});
