// r17-L04 埋点整批毒丸修复:服务端逐条校验返回 rejected[],客户端按 accepted + rejected = 批大小 整批出队,
// 被拒事件不再重试;另发一条 analytics_reject 计数(只带拒收码与条数);发送时附 clientNowAtSend。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const store = {};
global.wx = {
  getStorageSync: (k) => store[k],
  setStorageSync: (k, v) => { store[k] = v; },
  removeStorageSync: (k) => { delete store[k]; },
};
let sent = [];
global.getApp = () => ({
  globalData: { siteBaseUrl: 'https://base' },
  getAuthorization: () => 'T',
  getUserID: () => 'u1',
  sendRequest: (param) => { sent.push(param); },
});
const QKEY = 'p3_analytics_queue_v1:u1';
const PATH = '../../utils/analytics.js';
let analytics;
beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
  sent = [];
  delete require.cache[require.resolve(PATH)];
  analytics = require(PATH);
  analytics.setSessionContext({ sessionId: 's1' });
});
const tick = () => new Promise((r) => setTimeout(r, 5));

test('settledBatch:老服务端 accepted=批大小 照旧算成功;有 rejected 且合计等于批大小也整批出队', () => {
  assert.deepEqual(analytics.settledBatch({ code: 200, data: { accepted: 2 } }, 2), []);
  assert.equal(analytics.settledBatch({ code: 200, data: { accepted: 1 } }, 2), false, '老服务端短确认仍保留重试');
  assert.deepEqual(analytics.settledBatch({ code: 200, data: { accepted: 1, rejected: [{ index: 1, code: 'UNKNOWN_EVENT' }] } }, 2),
    [{ index: 1, code: 'UNKNOWN_EVENT' }]);
  assert.equal(analytics.settledBatch({ code: 200, data: { accepted: 0, rejected: [] } }, 1), false, '合计对不上 = 未知');
  assert.equal(analytics.settledBatch({ code: 500, msg: '行为采集需要登录' }, 1), false, '整批级失败保留重试');
});

test('一条被拒不再毒死整批:整批出队,并记一条只带拒收码的 analytics_reject', async () => {
  analytics.track('content_view', { bizId: 1, idempotencyKey: 'a' });
  assert.equal(sent.length, 1);
  assert.ok(Number.isInteger(sent[0].data.clientNowAtSend), '附带 clientNowAtSend');
  analytics.track('chapter_enter', { bizType: 'topic_chapter', bizId: 7, idempotencyKey: 'b' });
  sent[0].success({ code: 200, data: { accepted: 1, rejected: [] } });
  // 第二批:chapter_enter 被(老白名单)拒收
  assert.equal(sent.length, 2);
  sent[1].success({ code: 200, msg: '不支持的埋点事件：chapter_enter', data: { accepted: 0,
    rejected: [{ index: 0, idempotencyKey: 'b', eventName: 'chapter_enter', code: 'UNKNOWN_EVENT' }] } });
  await tick();
  const queue = store[QKEY];
  assert.equal(queue.length, 1, '被拒的出队,只剩新排的 analytics_reject');
  assert.equal(queue[0].eventName, 'analytics_reject');
  assert.deepEqual(JSON.parse(queue[0].propertiesJson), { n: 1, code: 'UNKNOWN_EVENT' });
});

test('analytics_reject 自己被拒不再派生新的 analytics_reject(不自激)', async () => {
  analytics.track('analytics_reject', { properties: { n: 1, code: 'X' }, idempotencyKey: 'r' });
  sent[0].success({ code: 200, data: { accepted: 0, rejected: [{ index: 0, idempotencyKey: 'r', eventName: 'analytics_reject', code: 'UNKNOWN_EVENT' }] } });
  await tick();
  assert.deepEqual(store[QKEY], []);
});
