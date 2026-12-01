'use strict';
// A-03(2026-12-01 验收):官方线路列表空着,而平台 19 条城市线路在售。
// 列表在原 preset 路线之后并上首页同源 POST /api/topic/list(product_type=CLASSIC)里来源为官方的城市线路。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');

const FILE = path.resolve(__dirname, '../../subpackageRoam/official-routes/index.js');
const { normalizePlatformCityTopics } = require('../../subpackageRoam/utils/official-route.js');

function mount(replies) {
  let def;
  const requests = [];
  const navs = [];
  const app = {
    globalData: {},
    getImgUrl: (s) => 'https://img/' + s,
    sendRequest(opts) { requests.push(opts); const r = replies(opts); if (r === 'fail') opts.fail({}); else opts.success(r); },
  };
  vm.runInNewContext(fs.readFileSync(FILE, 'utf8'), {
    getApp: () => app, Page: (d) => { def = d; }, require: createRequire(FILE),
    wx: { navigateTo: (o) => navs.push(o) }, getCurrentPages: () => [],
  });
  const page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(d) { Object.assign(this.data, d); } });
  return { page, requests, navs };
}

const platform = (id, extra) => Object.assign({ id, name: '线路' + id, productType: 1, contentPublisherType: 'PLATFORM', cityName: '上海', imgUrl: 'a.jpg,b.jpg' }, extra);

test('只收官方来源的城市定向主题', () => {
  const out = normalizePlatformCityTopics([
    platform(9913001),
    platform(1, { contentPublisherType: 'CLUB' }),
    platform(2, { productType: 2 }),
    platform(3, { contentPublisherType: null }),
  ]);
  assert.deepEqual(out.map((r) => r.id), ['9913001']);
  assert.equal(out[0].kind, 'topic');
  assert.equal(out[0].previewImg, 'a.jpg');
  assert.equal(normalizePlatformCityTopics(null), null);
});

test('preset 为空时列出平台在售城市线路,点卡进主题详情', () => {
  const h = mount((o) => o.url === '/api/preset/route/list'
    ? { code: 200, data: [] }
    : { code: 200, data: { total: 2, rows: [platform(9913001), platform(9915101), platform(5, { contentPublisherType: 'MEMBER' })] } });
  h.page.onLoad();
  const topicReq = h.requests.find((r) => r.url === '/api/topic/list');
  assert.equal(topicReq.method, 'POST');
  assert.equal(topicReq.data.product_type, 'CLASSIC');
  assert.equal(h.page.data.state, 'ready');
  assert.deepEqual(h.page.data.routes.map((r) => r.id), ['9913001', '9915101']);
  assert.equal(h.page.data.routes[0].cover, 'https://img/a.jpg');
  h.page.openRoute({ currentTarget: { dataset: { id: '9913001', kind: 'topic' } } });
  assert.equal(h.navs[0].url, '/pages/topic/index/index?id=9913001');
});

test('preset 路线仍在前且进原详情;两路都失败才报错', () => {
  const h = mount((o) => o.url === '/api/preset/route/list' ? { code: 200, data: [{ id: 7, name: '老城慢行' }] } : 'fail');
  h.page.onLoad();
  assert.equal(h.page.data.state, 'ready');
  assert.deepEqual(h.page.data.routes.map((r) => r.kind), ['preset']);
  h.page.openRoute({ currentTarget: { dataset: { id: '7', kind: 'preset' } } });
  assert.equal(h.navs[0].url, '/subpackageRoam/official-route/index?id=7');
  const bad = mount(() => 'fail');
  bad.page.onLoad();
  assert.equal(bad.page.data.state, 'error');
});
