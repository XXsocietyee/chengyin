'use strict'
const { ok, un, miss } = require('../lib/ctx'), P = require('../lib/play'), O = require('./05-open-points'), Bl = require('./06-ball'), M = P.M, { phone } = require('../lib/env')
exports.meta = { id: 14, area: ['duel', 'points', 'ball'], title: '该做什么', basis: 'RULES 第 8 节 3、接口第 11 节 2「能动的东西自己先动一下示范……五秒没动再示范一次……减弱动态时改成静止的提示样子」' }
/* 每 50 毫秒看一眼：画出来的树变没变、骰子挪了多少、最大的那个圆挪了多少 */
async function watch(q, ms) { const o = []; let p = null, tree = '', arc = null; for (let t = 0; t < ms; t += 50) { await q.host.clock.run(50); const s = JSON.stringify(q.h.render(), (k, v) => k === 'up' ? undefined : v), a = q.host.die && q.host.die.at ? q.host.die.at() : null, l = q.host.book.arcs.slice(-40).filter(x => x[3] > 9 && x[3] < 24).pop(); let m = s !== tree && tree ? 6 : 0; if (a && p) m += Math.hypot(a.x - p.x, a.y - p.y); if (!a && l && arc) m += Math.hypot(l[1] - arc[1], l[2] - arc[2]); tree = s; p = a && { ...a }; arc = l || arc; o.push(m) } return o }
const sum = (a, x, y) => a.slice(x / 50, y / 50).reduce((s, v) => s + v, 0)
exports.run = async ctx => {
  const S = { duel: ['该扔骰子', async r => { const host = phone(ctx.files), sv = new P.Server('mid', {}), h = host.mount(P.D + 'run-duel', { show: true, look: 'stardust', pal: 'default', run: sv.view(), result: null, reduced: r, pet: 'peng', petName: '阿蓬', data: { kind: 'mid', at: 'mid', from: { x: 172, y: 600, w: 46 } } }); return { host, h, lead: 1600 } }], points: ['该分点数', async r => ({ ...O.points(ctx, 14, { reduced: r }), lead: 1400 })], ball: ['该摇', async r => ({ ...Bl.ball(ctx, ['hp'], { reduced: r }), lead: 1600 })] }, o = []
  for (const a in S) { const [nm, f] = S[a]; if (!ctx.has(a)) { o.push(miss(nm + '：一开始和五秒后有示范', 'run-' + a)); continue }
    /* 进场演完才轮到玩家：给一段进场时间（lead），示范要在进场之后一秒内出现 */
    const q = await f(false), w = await watch(q, 9600), L = q.lead, first = sum(w, 0, L + 1000), slices = []; for (let t = L; t < 9000; t += 600) slices.push(sum(w, t, t + 600)); const quiet = [...slices].sort((x, y) => x - y)[Math.floor(slices.length * .3)], again = Math.max(...slices.filter((_, i) => { const t = L + i * 600; return t >= 4200 && t <= L + 6600 })); q.h.detach()
    o.push(ok(nm + '：一开始和五秒后各有一次示范', first >= 6 && again >= Math.max(5, quiet * 1.5), `头 ${L + 1000} 毫秒动了 ${first.toFixed(0)}，安静时每 0.6 秒 ${quiet.toFixed(1)}，五秒前后最多 ${again.toFixed(1)}`))
    const r = await f(true); await r.host.clock.run(1200); const hint = r.h.nodes(n => /hint|demo|guide|arrow|tip|nudge|cue|示范/i.test((n.attrs.class || '') + (n.attrs['data-hint'] || '') + (n.attrs.id || ''))); r.h.detach(); o.push(ok(nm + '：减弱动态有静止的提示', hint.length > 0, hint.length ? '找到 ' + (hint[0].attrs.class || hint[0].attrs.id) : '画面里没有类名含 hint / arrow / guide 的东西'))
  }
  if (ctx.has('duel')) { const q = await P.duel(ctx.files, 'mid', { sv: { n: 7, pts: { hp: 2, sta: 8, luck: 4 } }, choose: 'no' }), l = q.askNodes; o.push(l ? ok('问重掷时两个按钮都在', l.some(s => P.BTN.re.test(s)) && l.some(s => P.BTN.no.test(s)), l.map(s => s.replace('|', ' ').trim()).join(' / ')) : un('问重掷时两个按钮都在', q.stuck || '没有问')) }
  return o
}
