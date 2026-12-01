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

module.exports = {
  SEAT_SOURCE_REFUNDED: SEAT_SOURCE_REFUNDED,
  QUALIFICATION_LOST: QUALIFICATION_LOST,
  PASS_REQUIRED: PASS_REQUIRED,
  SESSION_ENDED: SESSION_ENDED,
  refusalState: refusalState
};
