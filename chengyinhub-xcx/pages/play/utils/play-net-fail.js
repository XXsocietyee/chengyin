// E-B1:wx.request 的 fail 回调有两种事实 ——
//   · 请求根本没发出去(断网 / 域名解析失败 / 连接被拒 / 不在合法域名):服务端不可能执行过,可以安全重试;
//   · 已经发出去但没拿到回包(超时 / 连接中途断开 / 被中止):服务端可能已经执行,只能按「结果待确认」处理。
// 只有明确落在第一类的才标 intentNotExecuted;认不出的一律不标,保持待确认。
const RETRY_TEXT = '网络异常，请重试';
const NOT_SENT = /ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_ADDRESS_UNREACHABLE|ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|url not in domain list|domain list|not in domain|offline/i;
const SENT_OR_UNKNOWN = /timeout|time out|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_CONNECTION_ABORTED|ERR_EMPTY_RESPONSE|ERR_TIMED_OUT|abort|interrupt|ERR_NETWORK_CHANGED/i;

/** fail 回调的入参(无 HTTP 状态码)能否证明请求没有送达 */
function requestNotSent(failData, status) {
  if (status != null && status !== '') return false;   // 有状态码 = 服务端回过话
  const msg = String((failData && failData.errMsg) || '');
  if (!msg || SENT_OR_UNKNOWN.test(msg)) return false;
  return NOT_SENT.test(msg);
}

/** 连接层失败的统一回包:证明没送达才带 intentNotExecuted,调用方才走 netFail 的「重试」分支 */
function connectionFailure(failData, status) {
  const response = { code: 'fail', netFail: true, msg: RETRY_TEXT };
  if (requestNotSent(failData, status)) response.intentNotExecuted = true;
  return response;
}

// c1-P1-4:结果未知时只给一句中性、可执行的话；「请重试」只留给证明没送出去的那条路径。
const UNKNOWN_GAME_TEXT = '提交结果待确认：答案可能已送到，点「核对结果」确认';
const UNKNOWN_ARRIVE_TEXT = '打卡结果待确认：可能已记上，稍后再点一次到达核对';
/** 服务端说得出的原因照留;连接层兜底的「请重试」不和「待确认」拼在一起 */
function unknownText(message, tail) {
  const m = String(message || '').trim();
  return (m && m !== RETRY_TEXT ? m + '；' : '') + tail;
}

module.exports = { requestNotSent, connectionFailure, unknownText, UNKNOWN_GAME_TEXT, UNKNOWN_ARRIVE_TEXT };
