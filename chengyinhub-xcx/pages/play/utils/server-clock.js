// r17 L23 / c7-P2-12:倒计时按服务端时钟走。视图带 serverNow(服务端出视图的时刻),
// 收到时记下与手机钟的偏移;之后「现在」= 手机钟 + 偏移。手机钟快了慢了都不影响剩余秒数。
// 与 utils/order-status.js orderClockNow 同一思路;老服务端没给 serverNow 时偏移为 0(原行为)。
function offsetFrom(view, localNow) {
  const serverNow = view && Number(view.serverNow);
  if (!Number.isFinite(serverNow) || serverNow <= 0) return 0;
  return serverNow - (typeof localNow === 'number' ? localNow : Date.now());
}

function secondsLeft(deadline, offset, localNow) {
  const now = (typeof localNow === 'number' ? localNow : Date.now()) + (Number(offset) || 0);
  return Math.max(0, Math.ceil((Number(deadline) - now) / 1000));
}

module.exports = { offsetFrom, secondsLeft };
