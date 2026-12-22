'use strict';

// F4 P0-1:作答被「业务拒绝」(资格失效 / 购买人已退款 / 本场已结束)不是答错。
// 这类拒绝重答也不会成功,所以不画红框,改用页面既有的整屏空态(emptyTip/emptyKind)并给出下一步按钮。
// 只认服务端机器码 errorCode,不靠匹配文案。

var SEAT_SOURCE_REFUNDED = 'SEAT_SOURCE_REFUNDED';
var QUALIFICATION_LOST = 'QUALIFICATION_LOST';
var PASS_REQUIRED = 'PASS_REQUIRED';
var SESSION_ENDED = 'SESSION_ENDED';

/**
 * @param {object} r 作答回包
 * @param {boolean} selfPlay 自玩会话(无 activityId)
 * @returns {{emptyTip:string, emptyKind:string}|null} null = 不是整屏业务拒绝
 */
function refusalState(r, selfPlay) {
  var code = r && r.errorCode;
  var regain = selfPlay ? 'needPass' : 'signup';
  if (code === SEAT_SOURCE_REFUNDED) {
    return { emptyTip: '同行资格已失效（购买人已退款）', emptyKind: regain };
  }
  if (code === QUALIFICATION_LOST || code === PASS_REQUIRED) {
    return { emptyTip: (r && r.msg) || (selfPlay ? '当前自玩资格已失效' : '当前报名资格已失效'), emptyKind: regain };
  }
  if (code === SESSION_ENDED) {
    return { emptyTip: '本场已结束', emptyKind: 'missing' };
  }
  return null;
}

/**
 * r17 #8:高级站 actionfail 带业务拒绝码 → 与基础站同一整屏空态(逻辑放在这里,pages/play/index.js 只留一处调用)。
 * @returns {boolean} true = 已切整屏态,调用方不再走 failureSeq 解锁
 */
function applyAdvancedRefusal(page, detail) {
  var refusal = detail && detail.refusal && page._isPlayAccountCurrent() ? refusalState(detail.refusal, !page.data.activityId) : null;
  if (!refusal) return false;
  page.setData({ 'advancedPlay.show': false, 'playKit.show': false, emptyTip: refusal.emptyTip, emptyKind: refusal.emptyKind });
  return true;
}

module.exports = {
  applyAdvancedRefusal: applyAdvancedRefusal,
  SEAT_SOURCE_REFUNDED: SEAT_SOURCE_REFUNDED,
  QUALIFICATION_LOST: QUALIFICATION_LOST,
  PASS_REQUIRED: PASS_REQUIRED,
  SESSION_ENDED: SESSION_ENDED,
  refusalState: refusalState
};
