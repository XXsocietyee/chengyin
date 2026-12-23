'use strict'
const { ok, un, miss } = require('../lib/ctx'), { phone, seeded } = require('../lib/env'), face = require('../lib/face')
exports.meta = { id: 1, area: ['die'], title: '骰子', basis: 'm3-a「20 个面 × 每面 50 次共 1000 次，从最终朝向反算」；接口第 4 节 land(n)' }
exports.shards = 4
/* 起一颗真骰子：引擎直接跑，画布是假的 */
exports.stage = (ctx, o = {}) => {
  const host = phone(ctx.files, { seed: o.seed || 1 }), E = ctx.comp('die') + '/engine/', S = host.loader.load(E + 'scene.js'), Di = host.loader.load(E + 'die.js'), cv = host.canvas(300, 150), T = host.clock, clock = { now: T.now, raf: T.raf, caf: T.clear }
  const scene = S.createScene({ canvas: cv, W: 390, H: 844, dpr: 2, look: o.look || 'stardust', pal: 'default', reduced: !!o.reduced, clock }), die = Di.makeDie(scene, { luck: o.luck || 0 }); return { host, scene, die, cv, T, clock, E }
}
exports.run = async (ctx, sh, n) => {
  if (!ctx.has('die') || !(ctx.comp('die') + '/engine/die.js' in ctx.files)) return [miss('land(n) 反算 1000 次', 'run-die/engine/die.js')]
  const LATE = [10, 200, 3000, 6000], per = ctx.quick ? 4 : 50, bad = [], late = {}, r = seeded(99 + sh); let total = 0, mm = 9, off = 0, t0 = Date.now(), cost = 0, frames = 0, st = exports.stage(ctx, { seed: 5 + sh }), res0 = st.host.glLive(), out = 0
  if (typeof st.die.throw !== 'function' || typeof st.die.land !== 'function') return [ok('land(n) 反算', false, 'makeDie 没有 throw / land')]
  st.die.show && st.die.show(); const step = async (ms, stop) => { const end = st.T.now() + ms; while (st.T.now() < end) { const c = performance.now(); st.scene.tick(16); cost += performance.now() - c; frames++; await st.T.run(16); if (stop && stop()) return true } return false }
  await step(900)
  for (let i = 0; i < 20 * per; i++) {
    if (i % n !== sh) continue; const want = i % 20 + 1, k = Math.floor(i / 20) % 4, wait = k > 1 && !ctx.quick && Math.floor(i / 20) % 10 > 5 ? LATE[k - 2] : LATE[k], v = i % 5 ? [(r() - .5) * 2.4, -r() * 2.6] : null; if (Date.now() - t0 > 42000) break
    st.die.grab && st.die.grab(); if (st.die.carry) { st.die.carry({ x: 195, y: 520 }, .016); await step(48) }
    st.die.throw(v, {}); await step(wait); let got = null, err = null; Promise.resolve(st.die.land(want)).then(x => { got = x }, e => { err = e }); await step(12000, () => got || err); total++; late[wait] = (late[wait] || 0) + 1
    if (!got) { bad.push(want + ' 号 ' + wait + 'ms 才到：12 秒没停下' + (err ? ' ' + err.message : '')); st = exports.stage(ctx, { seed: 100 + i }); await step(900); continue }
    await step(400); const f = face.read(st.cv, null); if (f.why) return [un('land(n) 反算', f.why)]
    if (f.n !== want) bad.push(`要 ${want}，反算 ${f.n}（自报 ${got && got.face}）`); else mm = Math.min(mm, f.margin); if (!f.flat) off++
    const a = st.die.at && st.die.at(); if (a && (a.x - a.r < 11.5 || a.x + a.r > 378.5 || a.y + a.r > 844 || a.y - a.r < 0)) out++
    st.die.reset && st.die.reset(); await step(32)
  }
  return [{ part: 'die', total, need: Math.ceil((20 * per - sh) / n), bad, late, mm, off, out, cost, frames }]
}
exports.merge = (ctx, parts) => {
  const p = parts.flat(), raw = p.filter(q => q.part); if (raw.length !== p.length) return p.filter(q => !q.part).slice(0, 1)
  const s = k => raw.reduce((a, q) => a + q[k], 0), bad = raw.flatMap(q => q.bad), late = {}; raw.forEach(q => Object.entries(q.late).forEach(([k, v]) => { late[k] = (late[k] || 0) + v })); const all = s('total') >= s('need'), L = Object.entries(late).map(([k, v]) => k + 'ms×' + v).join('、')
  const main = bad.length ? ok('落定那一面等于 n（独立反算）', false, `${s('total')} 次错 ${bad.length}：${bad.slice(0, 3).join('；')}`) : all ? ok('落定那一面等于 n（独立反算）', true, `${s('total')}/${s('need')}，晚到 ${L}，最近一次比第二名多 ${Math.min(...raw.map(q => q.mm)).toFixed(3)}`) : un('落定那一面等于 n（独立反算）', `时间不够只跑了 ${s('total')}/${s('need')}，没有错的`)
  const ms = s('cost') / s('frames'); return [main, ok('停下时平放在地上', s('off') === 0, `没放平 ${s('off')} 次`), ok('停在画里，左右留 12 像素', s('out') === 0, `出界 ${s('out')} 次`), ok('每帧计算平均 ≤ 2 毫秒', ms <= 2, ms.toFixed(2) + ' 毫秒（含假画布）')]
}
