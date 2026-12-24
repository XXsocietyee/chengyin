// r17-L04 埋点整批毒丸修复:服务端逐条校验返回 rejected[],客户端按 accepted + rejected = 批大小 整批出队,
// 被拒事件不再重试;另发一条 analytics_reject 计数(只带拒收码与条数);发送时附 clientNowAtSend。
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const skipGap = require('../helpers/analytics-clock.js');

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
  analytics = skipGap(require(PATH));   // 时间改了:攒 30 秒才发,这里把 30 秒拨过去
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

// ── r17-L04 自检:发布顺序无关(客户端先于服务端上线也不能卡死队列) ──
test('老服务端整批拒收新事件名:该事件整类丢弃,同批其余事件本轮立即重发并出队', async () => {
  analytics.track('content_view', { bizId: 1, idempotencyKey: 'a' });
  // 首批在途时再排两条
  analytics.track('chapter_enter', { bizType: 'topic_chapter', bizId: 7, idempotencyKey: 'b' });
  analytics.track('chapter_enter', { bizType: 'topic_chapter', bizId: 8, idempotencyKey: 'c' });
  sent[0].success({ code: 200, data: { accepted: 1 } });
  assert.equal(sent.length, 2);
  assert.ok(sent[1].data.events.every((e) => JSON.stringify(e).indexOf('_tries') < 0), '本地计次字段不上送');
  sent[1].success({ code: 500, msg: '不支持的埋点事件：chapter_enter' });
  await tick();
  assert.deepEqual(store[QKEY], [], 'chapter_enter 整类丢弃');
  assert.equal(analytics.track('chapter_enter', { bizId: 9, idempotencyKey: 'd' }), false, '本进程不再排队');
  assert.equal(analytics.track('content_view', { bizId: 2, idempotencyKey: 'e' }), true, '其它事件照常');
});

test('老服务端拒收时同批的老事件不被连坐:丢掉新事件名后本轮重发,不计次', async () => {
  analytics.track('content_view', { bizId: 0, idempotencyKey: 'a0' });
  analytics.track('content_view', { bizId: 1, idempotencyKey: 'a' });
  analytics.track('chapter_end_shown', { bizId: 7, idempotencyKey: 'x' });
  sent[0].success({ code: 200, data: { accepted: 1 } });
  const mixed = sent[1];
  assert.deepEqual(mixed.data.events.map((e) => e.idempotencyKey), ['a', 'x']);
  mixed.success({ code: 500, msg: '不支持的埋点事件：chapter_end_shown' });
  assert.equal(sent.length, 3, '本轮立即重发');
  assert.deepEqual(sent[2].data.events.map((e) => e.idempotencyKey), ['a']);
  assert.equal(store[QKEY][0]._tries, undefined, '未计次');
  sent[2].success({ code: 200, data: { accepted: 1 } });
  await tick();
  assert.deepEqual(store[QKEY], []);
});

test('接口缺失(HTTP 404)或认不出原因的整批拒收:按条计次,满 3 次丢弃,队列不再永久卡住', async () => {
  for (let i = 0; i < 3; i++) {
    analytics.flush();
    if (i === 0) analytics.track('content_view', { bizId: 1, idempotencyKey: 'a' });
    const last = sent[sent.length - 1];
    last.successStatusAbnormal({}, 404);
    await tick();
  }
  assert.deepEqual(store[QKEY], [], '3 次明确拒收后丢弃');
});

test('网络失败 / 5xx 不计次,事件保留待重试', async () => {
  analytics.track('content_view', { bizId: 1, idempotencyKey: 'a' });
  sent[0].fail({});
  analytics.flush();
  sent[1].successStatusAbnormal({}, 502);
  analytics.flush();
  sent[2].successStatusAbnormal({}, 504);
  analytics.flush();
  sent[3].fail({});
  await tick();
  assert.equal(store[QKEY].length, 1);
  assert.equal(store[QKEY][0]._tries, undefined);
});

test('超过服务端时间窗(14 天)的离线事件丢弃,满队列不再永久拒新事件', () => {
  const old = new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString();
  store[QKEY] = Array.from({ length: 100 }, (_, i) => ({ eventName: 'content_view', idempotencyKey: 'o' + i, occurredAt: old }));
  assert.equal(analytics.track('content_view', { bizId: 1, idempotencyKey: 'n' }), true);
  assert.deepEqual(store[QKEY].map((e) => e.idempotencyKey), ['n']);
});
