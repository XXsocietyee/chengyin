'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
// r17 #8：高级站资格失效 / 本场结束 → 与基础站同一整屏空态（business-refusal），不再只显示一行字后解锁重试。
function load() {
  let definition;
  global.getApp = () => ({ globalData: {}, getUserID: () => '11', sendRequest() {} });
  global.Page = v => { definition = v; };
  global.wx = { showToast() {}, getStorageSync() {}, setStorageSync() {}, removeStorageSync() {} };
  const file = path.resolve(__dirname, '../../pages/play/index.js'); delete require.cache[file]; require(file);
  return Object.assign({}, definition, {
    data: { activityId: 9, topicId: 8, advancedPlay: { show: true }, playKit: { show: true, kit: { type: 'qa', sessionId: 5, failureSeq: 0 } } },
    _isPlayAccountCurrent: () => true,
    selectComponent: () => ({ data: { unknown: false } }),
    setData(patch) {
      for (const [key, value] of Object.entries(patch)) {
        const parts = key.split('.'); let target = this.data;
        for (const part of parts.slice(0, -1)) target = target[part];
        target[parts.at(-1)] = value;
      }
    }
  });
}
test('QUALIFICATION_LOST on an advanced station shows the full-screen signup state', () => {
  const page = load();
  page.onAdvancedActionFail({ detail: { action: 'SUBMIT_QA', sessionId: 5, refusal: { errorCode: 'QUALIFICATION_LOST', msg: '当前报名资格已失效' } } });
  assert.equal(page.data.emptyTip, '当前报名资格已失效');
  assert.equal(page.data.emptyKind, 'signup');
  assert.equal(page.data.advancedPlay.show, false);
  assert.equal(page.data.playKit.kit.failureSeq, 0, '不解锁提交');
});
test('SESSION_ENDED shows 本场已结束', () => {
  const page = load();
  page.onAdvancedActionFail({ detail: { action: 'SUBMIT_QA', sessionId: 5, refusal: { errorCode: 'SESSION_ENDED', msg: '活动已结束' } } });
  assert.equal(page.data.emptyTip, '本场已结束');
});
test('ordinary rejection keeps the inline path and unlocks the retry', () => {
  const page = load();
  page.onAdvancedActionFail({ detail: { action: 'SUBMIT_QA', sessionId: 5 } });
  assert.equal(page.data.emptyTip, undefined);
  assert.equal(page.data.playKit.kit.failureSeq, 1);
});
