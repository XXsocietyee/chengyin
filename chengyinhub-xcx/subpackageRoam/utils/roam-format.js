'use strict'
// L05-105:漫游分包内几处各抄一份的小工具,收成一处。
const i18n = require('../../utils/i18n')
require('../i18n/roamCommon')
const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const WEEK_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** sessionDateParts 的结果 → 文案占位参数(zh 用 month/day/wd,en 用 mon/day/wd) */
function dateParams(d) {
  const en = i18n.lang() === 'en'
  return { year: d.year, month: d.month, day: d.day, mon: MON_EN[d.month - 1] || '', wd: en ? WEEK_EN[d.weekday] : WEEK[d.weekday] }
}
/** 「12月3日 周三」/ "Wed, Dec 3";d 为空 →「日期不可用」 */
function dateFull(d) {
  return d ? i18n.t('roamCommon', 'dateFull', dateParams(d)) : i18n.t('roamCommon', 'dateNA')
}
/** 「2026年12月」/ "Dec 2026" */
function monthText(d) {
  return i18n.t('roamCommon', 'monthText', dateParams(d))
}
/** 凌晨 / 上午 / 下午 / 晚上(按 6 小时一段) */
function dayPart(hours) {
  return i18n.t('roamCommon', 'dayParts').split(',')[Math.floor(hours / 6)]
}
function nonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}
/** 接口给的毫秒有效期 → 倒计时秒数;不足 1 秒或不是数字都算 0 */
function ttlSeconds(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1000 ? Math.floor(value / 1000) : 0
}
/** 空 / 非数字 → null;其余转数字 */
function num(v) {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}
/** 去空白;后端偶发的字面 'null' 当空 */
function text(v) {
  if (v == null) return ''
  const s = String(v).trim()
  return s === 'null' ? '' : s
}
module.exports = { WEEK, dateParams, dateFull, monthText, dayPart, nonNegativeNumber, ttlSeconds, num, text }
