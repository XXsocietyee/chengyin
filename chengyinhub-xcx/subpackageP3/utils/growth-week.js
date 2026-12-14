'use strict'
const { chinaDateKey } = require('../../utils/datetime.js')
const DAY = 86400000
// 周一至周日。按北京时间结算，日格只反映收入，每 20 分点亮一格，超出十格仍计入总额。
function week(rows, now = Date.now()) {
  const t = new Date(now + 8 * 3600000)
  const monday = now - ((t.getUTCDay() + 6) % 7) * DAY
  const days = Array.from('一二三四五六日', (label, i) => ({ label, date: chinaDateKey(monday + i * DAY), total: 0 }))
  const today = chinaDateKey(now)
  for (const row of rows) {
    const day = days.find(item => item.date === row.at.slice(0, 10))
    if (day && day.date <= today && row.delta > 0) day.total += row.delta
  }
  for (const day of days) day.lit = Math.min(10, Math.ceil(day.total / 20))
  return { days, total: days.reduce((n, d) => n + d.total, 0) }
}
const places = ['街角长椅', '东方明珠', '埃菲尔铁塔', '帝国大厦', '大本钟', '悉尼歌剧院'].map((name, i) => ({
  name, level: i + 1, src: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/member-1214/r6/3d/lv' + (i + 1) + '.png'
}))
module.exports = { week, places }
