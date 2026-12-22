// r17 L23 / c7-P2-1:结果未知时的文案。原来把连接层的「网络异常，请重试」拼在「…暂请勿重复提交」前面,
// 一句话里既让人重试又让人别重复提交;服务端可能已经记上,也不该让人「重新进入后查看」。
// 这里只保留服务端给的具体原因(连接层通用句丢掉),统一说「确认中」,出路是页内的「核对一次」(原号回读,不重发)。
const GENERIC = /^(网络异常|网络不稳|请求失败|结果还没确认)/;

function reason(message) {
  const text = String(message || '').trim();
  return !text || GENERIC.test(text) ? '' : text;
}

/** kind: 'arrive' | 'game' */
function unknownCopy(kind, message) {
  const what = kind === 'arrive' ? '打卡' : '提交';
  const why = reason(message);
  return (why ? why + '；' : '网络不稳，') + what + '结果确认中，先别重复' + (kind === 'arrive' ? '打卡' : '提交');
}

module.exports = { unknownCopy };
