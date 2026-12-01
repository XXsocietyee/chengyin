// 2026-12-01 业主:发布页所有金额一律整数元,不出现小数(iOS 虚拟支付道具只收整元,价格口径全站统一)。
// 打字时只保留第一个小数点之前的数字:「39.」「39.9」都按 39;已存的「39.00」续打也不会把小数位并进整数。
function typingPrice(raw) {
  const s = String(raw == null ? '' : raw)
  const dot = s.indexOf('.')
  return (dot >= 0 ? s.slice(0, dot) : s).replace(/\D/g, '')
}

// 合法金额:非负整数;服务端回来的「39.00」「39.0」也算整数(小数位全为 0)
function isValidPrice(value) {
  return /^\d+(\.0{1,2})?$/.test(String(value == null ? '' : value).trim())
}

// L03-050 / L04-023(业主 2026-11-24 默认 A):票价上限,与服务端主题票价闸同一个数
const MAX_PRICE = 99999

// 填了的票价哪里不对('' 表示没问题;没填由调用方按模式判断):负数、非整数、超上限
function priceIssue(value) {
  const text = String(value == null ? '' : value).trim()
  if (/^-/.test(text) && Number.isFinite(Number(text))) return '价格不能为负数'
  if (!isValidPrice(text)) return '票价须为整数元，不能有小数'
  if (Number(text) > MAX_PRICE) return '票价不能超过 99999'
  return ''
}

// 合法金额提交前统一成「整数.00」字符串(库列 decimal(10,2));不合法的原样返回,让服务端拒,客户端绝不替作者改价。
function submitPrice(value) {
  const text = String(value == null ? '' : value).trim()
  if (!isValidPrice(text)) return value
  return text.split('.')[0].replace(/^0+(?=\d)/, '') + '.00'
}

module.exports = { typingPrice, isValidPrice, priceIssue, submitPrice, MAX_PRICE }
