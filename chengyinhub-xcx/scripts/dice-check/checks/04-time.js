'use strict'
const { ok, un, miss } = require('../lib/ctx'), P = require('../lib/play')
exports.meta = { id: 4, area: ['duel', 'win'], title: '时间', basis: '接口第 10 节「从落定到能点下一步 ≤ 4000 毫秒，任何一种结局都一样」' }
exports.run = async ctx => {
  if (!ctx.has('duel')) return [miss('落定到能点 ≤ 4000 毫秒', 'run-duel')]
  const X = { sta: 8, hp: 2, luck: 4 }, Z = { hp: 4, sta: 10, luck: 0 }, C = [['开局险胜', 'start', { n: 11 }], ['开局大胜', 'start', { n: 18 }], ['开局输', 'start', { n: 8 }], ['开局补到 6', 'start', { n: 3 }], ['开局 20', 'start', { n: 20 }], ['路上险胜', 'mid', { n: 9, pts: Z }], ['路上大胜', 'mid', { n: 19, pts: Z }], ['路上惨败', 'mid', { n: 1, pts: Z, deeds: [] }], ['路上问重掷', 'mid', { n: 7, pts: X }], ['路上幸运', 'mid', { n: 2, pts: X }], ['路上 20', 'mid', { n: 20, pts: X }], ['结尾赢', 'end', { n: 18, pts: Z }], ['结尾输', 'end', { n: 5, pts: Z }], ['结尾问重掷', 'end', { n: 6, pts: X }], ['结尾 20', 'end', { n: 20, pts: X }]]
  const t = [], bad = []; for (const [nm, k, sv] of C) { const o = await P.duel(ctx.files, k, { sv, choose: 'no' }); if (o.stuck) return [un('落定到能点 ≤ 4000 毫秒', o.stuck)]; if (!o.settles.length) return [un('落定到能点 ≤ 4000 毫秒', 'die.on 没有发 settle')]; const s = o.settles[0], e = o.askAt || o.doneAt; if (!e) { bad.push(nm + ' 没到头'); continue } t.push(nm + ' ' + (e - s)); if (e - s > 4000) bad.push(nm + ' ' + (e - s)); o.h.detach() }
  return [ok('落定到能点 ≤ 4000 毫秒', !bad.length, bad.length ? '超了：' + bad.join('、') : t.join('、'))]
}
