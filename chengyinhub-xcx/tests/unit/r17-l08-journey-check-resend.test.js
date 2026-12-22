'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
// W8 起检定写走「原局原请求」恢复(pages/play/utils/journey-check-recovery.js):
// 写前把原动作冻结进本机(按账号/原局/节点/检定),回执须回显同一 sessionId/nodeId/checkId/actionId 才落定;
// 结果不明不再自动 settle,而是由显式 recover 读 /api/play/check/receipt。夹具补本机存储与原局号。
function load() {
  let definition;
  const requests = [], patches = [], storage = new Map();
  global.getApp = () => ({ globalData: {}, getUserID: () => '11', sendRequest: r => requests.push(r) });
  global.Page = v => { definition = v; };
  global.wx = { showToast() {}, getStorageSync: k => storage.get(k),
    setStorageSync: (k, v) => { storage.set(k, JSON.parse(JSON.stringify(v))); }, removeStorageSync: k => { storage.delete(k); } };
  const file = path.resolve(__dirname, '../../pages/play/index.js'); delete require.cache[file]; require(file);
  const page = Object.assign({}, definition, { _playLoadEpoch: 1, _routeState: { sessionId: '9' },
    data: { activityId: 9, topicId: 8, journeyCheck: { show: true, nodeId: 31, checkId: 'old-check' } },
    setData(patch) {
      patches.push(patch);
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.split('.'); let target = this.data;
        for (const part of parts.slice(0, -1)) target = target[part];
        target[parts.at(-1)] = value;
      }
    } });
  return { page, requests, patches, storage };
}
const roll = { detail: { action: 'roll' } };
const recover = { detail: { action: 'recover' } };
const receipt = (nodeId, checkId, action = 'roll') => ({ code: 200, data: { sessionId: '9', nodeId: String(nodeId), checkId,
  actionId: 'check:' + nodeId + ':' + checkId + ':' + action, total: 12, dc: 13, dice: [12] } });
const flush = () => new Promise(resolve => setImmediate(resolve));

// r17 #8：原检定没送达 ⇒ 回执 404 ⇒ 用同一 actionId 原样重发，而不是永远「待确认」。
test('r17 #8 receipt 404 resends the original roll with the same identity', async () => {
  const h = load(); h.page.onJourneyCheckAction(roll);
  h.requests[0].fail({ errMsg: 'never reached server' });
  await flush();
  assert.equal(h.page.data.journeyCheck.unknown, true);
  h.page.onJourneyCheckAction(recover);
  assert.equal(h.requests[1].url, '/api/play/check/receipt');
  h.requests[1].success({ code: 404, msg: '尚未查到原检定回执' });
  await flush();
  assert.equal(h.requests[2].url, '/api/play/check/roll', '重发原动作');
  assert.equal(h.requests[2].data.checkId, 'old-check');
  h.requests[2].success(receipt(31, 'old-check'));
  await flush();
  assert.equal(h.page.data.journeyCheck.unknown, false);
  assert.equal(h.storage.size, 0, '拿到回执后清掉待确认');
});
test('r17 #8 intentNotExecuted resends, and gives up after the cap so the player can redo', async () => {
  const h = load(); h.page.onJourneyCheckAction(roll);
  const notRun = { code: 503, msg: '服务繁忙', data: { intentNotExecuted: true } };
  h.requests[0].success(notRun);
  for (let i = 1; i <= 3; i += 1) { await flush(); assert.equal(h.requests[i].url, '/api/play/check/roll'); h.requests[i].success(notRun); }
  await flush();
  assert.equal(h.requests.length, 4, '最多重发 3 次');
  assert.equal(h.storage.size, 0, '放手后不再锁站');
  assert.equal(h.page.data.journeyCheck.unknown, false);
  assert.equal(h.page._checkActing, false);
  h.page.onJourneyCheckAction(roll);
  assert.equal(h.requests.length, 5, '玩家可以重做');
});
