'use strict';
// 12-24 net 第 1 条:埋点攒着,30 秒或切后台一起发;玩家动作在路上时不发,最多等 10 秒;买票付款马上发;换账号不串。
const { test, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let store, sent, user, token, timers, analytics;
const PATH = '../../utils/analytics.js';
const realSet = global.setTimeout;
beforeEach(() => {
  store = {}; sent = []; user = 'u1'; token = 'T1'; timers = 0;
  global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, showToast() {} };
  global.getApp = () => ({ globalData: { siteBaseUrl: 'https://base' }, getAuthorization: () => token, getUserID: () => user, sendRequest: p => sent.push(p) });
  mock.timers.enable({ apis: ['setTimeout'] });
  const fake = global.setTimeout;
  global.setTimeout = (...a) => { timers++; return fake(...a); };
  delete require.cache[require.resolve(PATH)];
  analytics = require(PATH);
});
afterEach(() => { mock.timers.reset(); global.setTimeout = realSet; });
const ids = p => p.data.events.map(e => e.bizId);
const ok = p => p.success({ code: 200, data: { accepted: p.data.events.length, rejected: [] } });
const tick = ms => mock.timers.tick(ms);

test('30 秒一起发一次:一分钟里六条,只发两次', () => {
  for (let i = 1; i <= 6; i++) { analytics.track('stage_enter', { bizId: i }); tick(10000); if (sent.length) ok(sent.at(-1)); }
  assert.deepEqual(sent.map(ids), [[1, 2, 3], [4, 5, 6]]);
  assert.deepEqual(store['p3_analytics_queue_v1:u1'], [], '发成了就出队');
});

test('一条都没多出来就不开表;一只表管一批', () => {
  tick(600000); assert.equal(timers, 0);
  analytics.track('stage_enter', { bizId: 1 }); analytics.track('stage_enter', { bizId: 2 });
  assert.equal(timers, 1);
  tick(30000); ok(sent[0]); tick(600000);
  assert.equal(timers, 1); assert.equal(sent.length, 1);
});

test('切后台马上发,表停掉;后台里才记下的也马上发;回前台照旧攒', () => {
  analytics.track('stage_enter', { bizId: 1 });
  analytics.background(true);
  assert.deepEqual(sent.map(ids), [[1]]); ok(sent[0]);
  tick(600000); assert.equal(sent.length, 1, '表已经停了');
  analytics.track('play_hide', { bizId: 2 });
  assert.deepEqual(sent.map(ids), [[1], [2]]); ok(sent[1]);
  analytics.background(false);
  analytics.track('stage_enter', { bizId: 3 });
  assert.equal(sent.length, 2); tick(30000); assert.equal(sent.length, 3);
});

test('买票付款这一路马上发,攒着的一起带走', () => {
  analytics.track('content_view', { bizId: 1 });
  analytics.track('payment_success', { bizId: 2 });
  assert.deepEqual(sent.map(ids), [[1, 2]]); ok(sent[0]);
  for (const name of ['signup_submit', 'solo_ticket_purchase', 'checkout_open', 'pay_start', 'pay_cancel', 'pay_fail']) {
    const n = sent.length; analytics.track(name, { bizId: name }); assert.equal(sent.length, n + 1, name); ok(sent.at(-1));
  }
  const release = analytics.hold(); analytics.track('payment_success', { bizId: 9 });
  assert.deepEqual(ids(sent.at(-1)), [9], '有动作在路上也不拦'); release();
});

test('动作在路上时不发,回来再发;最多等 10 秒', () => {
  analytics.track('stage_enter', { bizId: 1 }); tick(29000);
  const a = analytics.hold(), b = analytics.hold();
  tick(1000); assert.equal(sent.length, 0);
  a(); a(); assert.equal(sent.length, 0, '还有一个在路上,同一个收两次不算两个');
  b(); assert.equal(sent.length, 1); ok(sent[0]);

  analytics.track('stage_enter', { bizId: 2 });
  analytics.hold(); tick(30000); tick(9999); assert.equal(sent.length, 1);
  analytics.track('stage_enter', { bizId: 3 });
  tick(1); assert.deepEqual(ids(sent[1]), [2, 3], '10 秒到了照发');
});

test('没到点的时候动作来回,不提前发', () => {
  analytics.track('stage_enter', { bizId: 1 });
  analytics.hold()(); assert.equal(sent.length, 0);
  tick(30000); assert.equal(sent.length, 1);
});

test('换账号不串:到点时换了人,只发新账号自己的,原来那份留着', () => {
  analytics.track('stage_enter', { bizId: 'A' });
  user = 'u2'; token = 'T2';
  analytics.track('stage_enter', { bizId: 'B' });
  tick(30000);
  assert.deepEqual(sent.map(ids), [['B']]); ok(sent[0]);
  assert.deepEqual(store['p3_analytics_queue_v1:u1'].map(e => e.bizId), ['A']);
  user = 'u1'; token = 'T1b';
  analytics.track('stage_enter', { bizId: 'A2' }); tick(30000);
  assert.deepEqual(ids(sent[1]), ['A', 'A2']);
});

test('发失败的留着,下一批一起再发,幂等键不变', () => {
  analytics.track('stage_enter', { bizId: 1 }); tick(30000);
  const key = sent[0].data.events[0].idempotencyKey; sent[0].fail();
  tick(600000); assert.equal(sent.length, 1, '不自己空转');
  analytics.track('stage_enter', { bizId: 2 }); tick(30000);
  assert.deepEqual(ids(sent[1]), [1, 2]); assert.equal(sent[1].data.events[0].idempotencyKey, key);
});

test('app.js 切后台、回前台都告诉埋点', () => {
  let app; global.App = o => { app = o; };
  const src = fs.readFileSync(path.join(__dirname, '../../app.js'), 'utf8');
  const calls = [];
  const req = id => id.endsWith('/analytics.js') ? { background: on => calls.push(on) } : new Proxy(function () {}, { get: () => () => {} });
  new Function('require', 'App', 'wx', 'module', src)(req, global.App, {}, {});
  app.onHide(); app.onShow({});
  assert.deepEqual(calls, [true, false]);
});

test('游玩页的动作(POST)在路上,埋点等着;回来就发;GET 不算', async () => {
  let spec; const all = [];
  const app = { globalData: { siteBaseUrl: 'https://base', features: {} }, getAuthorization: () => token, getUserID: () => user, isDevEnv: () => false, sendRequest: p => all.push(p) };
  global.getApp = () => app; global.Page = x => { spec = x; }; global.Behavior = x => x;
  global.wx.getSystemInfoSync = () => ({ statusBarHeight: 20 });
  for (const k of Object.keys(require.cache)) if (/pages\/play\//.test(k)) delete require.cache[k];
  require('../../pages/play/index.js');
  const batches = () => all.filter(p => p.url === '/api/analytics/events/batch');
  const page = { ...spec, _playOwner: user, _routeState: { sessionId: '51' }, data: { ...structuredClone(spec.data), mode: 1, topicId: '17' }, setData() {} };
  analytics.track('stage_enter', { bizId: 1 });
  page.loadSessionStats(); tick(30000);
  assert.equal(batches().length, 1, '读得分时照发'); ok(batches()[0]);
  analytics.track('stage_enter', { bizId: 2 }); tick(29999);
  page.data.activityId = 31; page._leadOperationContext = () => ({ activityId: 31 }); page._isLeadOperationContextCurrent = () => false;
  page.leadStart();
  const act = all.at(-1); assert.equal(act.url, '/api/club/lead/start');
  tick(1); assert.equal(batches().length, 1, '出发还在路上');
  act.success({ code: 200 }); assert.equal(batches().length, 2, '回来就发');
});
