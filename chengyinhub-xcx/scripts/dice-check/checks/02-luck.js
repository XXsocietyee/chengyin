'use strict'
const { ok, un, miss } = require('../lib/ctx'), face = require('../lib/face'), { stage } = require('./01-die'), P = require('../lib/play')
exports.meta = { id: 2, area: ['die', 'duel'], title: '幸运', basis: 'RULES 第 1 节「1～N 这几面就是幸运面……满 5 颗才是金色。重掷会把幸运一次烧光；没有幸运不能重掷」' }
exports.run = async ctx => {
  const o = []
  if (!ctx.engine('die')) o.push(miss('哪几面亮、什么颜色', 'run-die')); else {
    const bad = [], cs = {}; let why = ''
    for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (let n = 0; n <= 5; n++) { const s = stage(ctx, { look }); s.scene.tick(16); if (s.die.luck) s.die.luck(n, { ms: 0 }); for (let i = 0; i < 40; i++) { s.scene.tick(16); await s.T.run(16) } const f = face.read(s.cv); if (f.why) { why = f.why; break } const { lk, lc, au } = f.u; if (lk == null || !lc) { why = '着色器里没有 lk / lc 这两个量（原型 die.js 用它们管亮几面和颜色）'; break } if (Math.abs(lk - n) > .01) bad.push(`${look} ${n} 颗亮了 ${lk} 面`); const gold = lc[0] > .85 && lc[1] / lc[0] > .7 && lc[2] < lc[1] * .7; if (n && gold !== (n === 5)) bad.push(`${look} ${n} 颗${gold ? '却是金色' : '不是金色'}`); if (au != null && (au > .5) !== (n === 5)) bad.push(`${look} ${n} 颗金属感 ${au}`); if (n) (cs[look] = cs[look] || new Set()).add(lc.map(v => v.toFixed(3)).join()) ; s.scene.free && s.scene.free() }
    if (!why) for (const k in cs) if (cs[k].size !== 5) bad.push(k + ' 五档颜色只有 ' + cs[k].size + ' 种')
    o.push(why ? un('哪几面亮、什么颜色', why) : ok('0～5 颗：1～N 面亮，只有 5 颗是金', !bad.length, bad.slice(0, 3).join('；') || '4 套主题 × 6 档，读的是最后一帧送进着色器的数'))
  }
  if (!ctx.has('duel')) return o.concat(miss('重掷烧光、没幸运不问', 'run-duel'))
  const a = await P.duel(ctx.files, 'mid', { sv: { n: 7, re: 12, pts: { hp: 2, sta: 8, luck: 4 } }, choose: 're' }), L = a.host.trace.filter(t => t[0] === 'luck')
  if (a.stuck) return o.concat(un('重掷烧光、没幸运不问', a.stuck)); const burn = L.length && L[L.length - 1]
  o.push(ok('重掷后幸运变成 0', a.sv.r.stat.luck === 0 && burn && burn[2] === 0, burn ? `最后一次 die.luck(${burn[2]}${burn[3] && burn[3].burn ? '，烧' : ''})` : '重掷后没有调用 die.luck(0)'))
  const b = await P.duel(ctx.files, 'mid', { sv: { n: 7, pts: { hp: 4, sta: 10, luck: 0 }, deeds: [] } }); o.push(ok('没有幸运时不问重掷', !b.asked && !!b.done, b.asked ? '画面上出现了重掷' : b.done ? '直接演完' : '没演完')); return o
}
