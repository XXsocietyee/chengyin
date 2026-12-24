'use strict'
const { ok, un, miss, COMP } = require('../lib/ctx'), P = require('../lib/play'), { phone } = require('../lib/env')
exports.meta = { id: 9, area: Object.keys(COMP), title: '共同', basis: '接口第 9 节「步骤一步不少，feel 照发」；m3-a～m6-b「free() 之后没有剩下的……连建连拆 30 次不涨」' }
const F = require('./07-feel'), B = require('./06-ball'), O = require('./05-open-points')
/* 每个组件进去玩到一半再拆 */
const enter = { die: (c, f) => { const h = phone(f); return { host: h, h: h.mount(P.D + 'run-die', base()) } }, duel: null, open: (c, f) => { const host = phone(f), sv = new P.Server('start', { n: 3 }); sv.act({ type: 'start' }); return { host, h: host.mount(P.D + 'run-open', { ...base(), run: sv.view(), result: sv.view(), geo: O.geo }) } }, points: c => O.points(c, 13), win: (c, f) => { const host = phone(f), sv = new P.Server('mid', { n: 9 }); sv.act({ type: 'roll', payload: { at: 'mid' } }); return { host, h: host.mount(P.D + 'run-win', { ...base(), run: sv.view(), result: sv.view(), data: { kind: 'mid', at: 'mid' }, geo: O.geo }) } }, ball: c => B.ball(c, ['hp']), feel: c => { const q = F.feel(c); q.send('a', 'lose'); return q } }
const base = () => ({ show: true, look: 'cyber', pal: 'default', run: P.S['路上可以掷'], reduced: false, data: {}, pet: 'peng', petName: '阿蓬' })
exports.run = async ctx => {
  const o = []
  for (const a in COMP) {
    if (a === 'die' || a === 'win') continue;   // 骰子和输赢画在较量那块画布上，没有自己的组件，跟着较量一起拆
    if (!ctx.has(a)) { o.push(miss(COMP[a] + ' 拆掉不留东西', COMP[a])); continue }
    try { let e = ''; const grow = [];
      for (let i = 0; i < 30 && !e; i++) { let q; if (a === 'duel') { if (i > 5) break; q = await P.duel(ctx.files, 'mid', { seed: i + 1, hold: 1 }) } else q = enter[a](ctx, ctx.files); await q.host.clock.run([20, 700, 2400][i % 3]); q.h.detach(); await q.host.clock.run(400); const n = q.host.clock.size(), l = q.host.listeners(), g = q.host.glLive(), m = q.host.book.motion; if (n || l || g || m) e = `第 ${i + 1} 次：定时器 ${n}（${[...new Set(q.host.clock.left())]}）、监听 ${l}、显存对象 ${g}、感应${m ? '没停' : '停了'}`; else if (q.h.c.late) e = `拆掉以后还 setData ${q.h.c.late} 次`; if (q.h.c.extra) grow.push(...q.h.c.extra) }
      /* 同一台手机上连着进出 */
      if (!e && a !== 'duel' && a !== 'points' && a !== 'ball' && a !== 'feel') { const q = enter[a](ctx, ctx.files); await q.host.clock.run(500); q.h.detach(); await q.host.clock.run(300); const n0 = q.host.clock.size() + q.host.listeners() + q.host.glLive(); for (let i = 0; i < 30; i++) { const h = q.host.mount(P.D + COMP[a], { ...base(), run: P.S['路上险胜'], result: P.S['路上险胜'], data: { kind: 'mid', at: 'mid' }, geo: O.geo }); await q.host.clock.run(200); h.detach(); await q.host.clock.run(200) } const n1 = q.host.clock.size() + q.host.listeners() + q.host.glLive(); if (n1 > n0) e = `30 次进出，留下的从 ${n0} 涨到 ${n1}` }
      o.push(ok(COMP[a] + ' 拆掉不留定时器、监听、显存', !e, e || (a === 'duel' ? '6 次' : '30 次') + '进出，三个时刻拆' + (grow.length ? '；没声明的属性：' + [...new Set(grow)].join(' ') : '')))
    } catch (x) { o.push(ok(COMP[a] + ' 拆掉不留东西', false, '抛错 ' + String(x.message).slice(0, 120))) }
  }
  if (ctx.has('duel')) { const bad = []; for (const [k, sv, ch] of [['start', { n: 3 }, 'no'], ['mid', { n: 9 }, 'no'], ['mid', { n: 7, re: 12, pts: { hp: 2, sta: 8, luck: 4 } }, 're'], ['mid', { n: 7, pts: { hp: 2, sta: 8, luck: 4 } }, 'no'], ['end', { n: 20 }, 'no']]) { const A = await P.duel(ctx.files, k, { sv, choose: ch }), Z = await P.duel(ctx.files, k, { sv, choose: ch, reduced: true }); if (A.stuck) { bad.push(A.stuck); break } const s = q => q.acts.map(a => a[1].type).join('→'); if (s(A) !== s(Z)) bad.push(`${k}：平时 ${s(A)}，减弱 ${s(Z)}`); if (!Z.done) bad.push(k + ' 减弱动态没演完'); /* 只比玩家出手以后的：进场时宠物那颗落地也叫 slam，减弱动态不进场；落定只看有没有（slam、crit 算一样），掷出 20 以后宠物跺脚那一下减弱动态没有 */ const big = q => [...new Set(q.feel.filter(f => f[0] >= q.acts[0][0]).map(f => f[1] === 'slam' ? 'crit' : f[1]))].filter(n => /crit|luck|win|big|close|lose/.test(n)).sort().join(); if (big(A) !== big(Z)) bad.push(`${k} 震动：平时 ${big(A)}，减弱 ${big(Z)}`); A.h.detach(); Z.h.detach() } o.push(ok('较量减弱动态：步骤和落定后的震动一样', !bad.length, bad.slice(0, 2).join('；') || '五种走法都一样')) }
  return o
}
