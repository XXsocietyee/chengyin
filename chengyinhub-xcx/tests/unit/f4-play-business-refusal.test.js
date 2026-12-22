// F4 P0-1:业务拒绝(购买人已退款 / 资格失效 / 本场已结束)不画「答错」红框,改整屏状态 + 下一步按钮。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { refusalState } = require('../../pages/play/utils/business-refusal.js');

test('购买人退款:自玩去获取通行证,场次去报名', () => {
  assert.deepEqual(refusalState({ code: 402, errorCode: 'SEAT_SOURCE_REFUNDED', msg: '当前自玩资格已失效' }, true),
    { emptyTip: '同行资格已失效（购买人已退款）', emptyKind: 'needPass' });
  assert.equal(refusalState({ code: 500, errorCode: 'SEAT_SOURCE_REFUNDED' }, false).emptyKind, 'signup');
});

test('资格失效沿用服务端文案;本场已结束给返回出口', () => {
  assert.deepEqual(refusalState({ code: 500, errorCode: 'QUALIFICATION_LOST', msg: '当前报名资格已失效' }, false),
    { emptyTip: '当前报名资格已失效', emptyKind: 'signup' });
  assert.deepEqual(refusalState({ code: 500, errorCode: 'SESSION_ENDED', msg: '活动已结束' }, false),
    { emptyTip: '本场已结束', emptyKind: 'missing' });
});

test('答错与其它拒绝不是整屏状态', () => {
  assert.equal(refusalState({ code: 500, errorCode: 'ANSWER_WRONG' }, true), null);
  assert.equal(refusalState({ code: 500, msg: '先完成前置关卡' }, true), null);
  assert.equal(refusalState(null, true), null);
});

test('作答处理:红框只给 answerWrong,业务拒绝先走整屏状态', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  const i = src.indexOf("const answerWrong = !!(r.data && r.data.answerWrong);");
  assert.ok(i > 0);
  const block = src.slice(i, i + 3200);   // integ/r17:L09 冷却分支 + L10 角色时刻都加在这段里,窗口放宽
  assert.match(block, /const refusal = answerWrong \? null : refusalState\(r, !that\.data\.activityId\);/);
  assert.match(block, /if \(answerWrong\) that\.setData\(\{ gWrong: true,/);
  assert.match(block, /else that\.setData\(\{ gWrong: false,/);
  assert.equal((block.match(/gWrong: true/g) || []).length, 1);
});

test('买家退款确认写明已领取席位的同伴会失去资格', () => {
  const actions = require('../../utils/danger-actions.js');
  const all = JSON.stringify(actions);
  assert.ok(all.includes('已领取同行席位的同伴会同时失去游玩资格'));
});
