// 按 pages/topic/shared/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
/**
 * utils/calendar.js —— 月历网格的纯计算层(2026-08-26)
 *
 * 只算数据,不碰 setData、不碰样式:组件把结果丢进 wx:for,WXS 负责首日偏移那点样式。
 * 拆成纯函数是为了能在 node 里单测 —— 跨月/跨年/闰年/首日偏移这几处最容易错,
 * 而它们在真机上极难复现(要等到 2 月 29 号)。
 *
 * 日期一律用 'YYYY-MM-DD' 字符串:
 *   · 字典序 === 时间序,比大小不用建 Date 对象;
 *   · 不带时区,不会因为 new Date('2026-08-26') 被解析成 UTC 而在东八区差一天。
 * 只有「相隔几天」必须真算,那里走 Date.UTC(见 daysBetween)。
 */

const PAD = (n) => (n < 10 ? '0' + n : '' + n)
/** 'YYYY-MM-DD';入参是 1-based 月份 */
function ymd(year, month, day) {
  return year + '-' + PAD(month) + '-' + PAD(day)
}
function parse(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '')
  if (!m) return null
  return { year: +m[1], month: +m[2], day: +m[3] }
}
/** 该月天数(闰年由 Date 自己算,不自己写 4/100/400 规则) */
function monthDays(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}
/** a、b 相隔几天(b - a);两端都必须是合法 'YYYY-MM-DD' */
function daysBetween(a, b) {
  const pa = parse(a)
  const pb = parse(b)
  if (!pa || !pb) return 0
  const ta = Date.UTC(pa.year, pa.month - 1, pa.day)
  const tb = Date.UTC(pb.year, pb.month - 1, pb.day)
  return Math.round((tb - ta) / 86400000)
}
/**
 * 今天。
 * ⚠️ 必须走本地时区分量,不能用 toISOString().slice(0,10) —— 那是 UTC,
 * 东八区凌晨 0–8 点会退回前一天,用户会看到「今天」被标成昨天。
 */
function today(now) {
  const n = now || new Date()
  return ymd(n.getFullYear(), n.getMonth() + 1, n.getDate())
}
/** date 往后 n 天(n 可为负)。走 UTC 分量,不受本地时区影响 */
function addDays(date, n) {
  const p = parse(date)
  if (!p) return ''
  const t = new Date(Date.UTC(p.year, p.month - 1, p.day + n))
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}
module.exports = { parse, monthDays, daysBetween, today, addDays };
