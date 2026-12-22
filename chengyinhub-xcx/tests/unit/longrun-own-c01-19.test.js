'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
function load() {
  let definition, member = '11';
  const requests = [], patches = [], callbacks = [], events = [];
  const analytics = require('../../utils/analytics.js'), original = analytics.track;
  analytics.track = (...args) => events.push(args);
  global.getApp = () => ({ globalData: { features: {} }, getUserID: () => member, sendRequest: r => requests.push(r) });
  global.Page = v => { definition = v; }; global.wx = {};
  const file = path.resolve(__dirname, '../../pages/play/index.js'); delete require.cache[file]; require(file);
  const page = Object.assign({}, definition, { data: { activityId: 9, topicId: 8, mode: 2, showFinish: true, nodes: [] },
    _loc: { latitude: 0, longitude: 0 }, setData(p, cb) { patches.push(p); Object.assign(this.data, p); if (cb) callbacks.push(cb); } });
  page._completedTopicCache = { owner: page._boundPlayOwner(), ids: {} };
  return { page, requests, patches, callbacks, events, account: value => { member = value; }, cleanup: () => { analytics.track = original; } };
}
const response = { code: 200, data: { enabled: true, plans: [{ planCode: 'MONTH', title: 'fixture', priceFen: 3900, validDays: 30 }] } };
for (const change of ['account', 'activity', 'topic', 'load']) test('finish recommendation ignores old ' + change, async () => {
  const h = load();
  try {
    h.page.loadFinishRouteRecommendation(null);
    if (change === 'account') h.account('22');
    if (change === 'activity') h.page.data.activityId = 29;
    if (change === 'topic') h.page.data.topicId = 28;
    if (change === 'load') h.page._playLoadEpoch = 1;
    h.requests.find(r => r.url === '/api/platform-pass').success(response);
    await new Promise(setImmediate);
    assert.equal(h.patches.filter(p => p.finishPassOffer).length, 0); assert.deepEqual(h.events, []);
  } finally { h.cleanup(); }
});
test('recommendation display callback cannot log for a later account', async () => {
  const h = load();
  try {
    h.page.loadFinishRouteRecommendation(null); h.requests.find(r => r.url === '/api/platform-pass').success(response);
    await new Promise(setImmediate);
    assert.equal(h.page.data.finishPassOffer.id, 'MONTH');
    h.account('22'); h.callbacks[0]();
    assert.deepEqual(h.events, []);
  } finally { h.cleanup(); }
});
