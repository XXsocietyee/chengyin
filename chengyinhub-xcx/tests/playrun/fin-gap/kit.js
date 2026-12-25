'use strict'
// 最后一掷收场 → 结局第一笔，一格 16 毫秒地看屏上有什么。页面、总控、骰子、结局、故事页的接线全是真的（last-roll/page），掷完那份走服务器回话进来，结局那次请求晚多久由 ask 定。
// 手机没看过。GAP_XCX=别的那份 chengyinhub-xcx 就拿老代码跑
const path = require('node:path'), X = path.resolve(process.env.GAP_XCX || path.join(__dirname, '../../..')), K = require('../last-roll/kit.js')
/** 屏上现在：scene 场面（宠物、骰子、大字）、old 旧正文、end 结局的字或笔画，各有多实；bar 顶上的章名（掷着的时候盖在最上面的那一条不算） */
const SEE = () => {
  const all = (q) => [...document.querySelectorAll(q)], S = window.STORY, st = S.selectComponent('#diceStage')
  const seen = (e) => { let o = 1; for (let p = e; p && p.id !== 'phone'; p = p.parentElement) { const c = getComputedStyle(p); if (c.visibility === 'hidden' || c.display === 'none') return 0; const m = /matrix3d\(([^)]+)\)/.exec(c.transform); if (m && Math.abs(+m[1].split(',')[5]) < 0.05) return 0; o *= +c.opacity } return o }, any = (q) => Math.max(0, ...all(q).map(seen))
  const ink = all('.se__cv canvas').some((c) => { try { if (c.width < 2 || seen(c) < 0.1) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n += 1; return n >= 6 } catch (e) { return false } })
  return { t: Math.round(window.SHOT.vt.now()), at: st._s.scene + '/' + st._s.step, wait: st._s.tale === 'wait', scene: Math.max(any('.dz .dz__lens canvas'), any('.dz__big')), old: any('.was'), bar: any('.hd__t'), end: ink ? 1 : Math.max(any('.se__c'), any('.se__t'), any('.new')), cvs: all('canvas').filter((c) => c.width > 1 && c.height > 1 && seen(c.parentElement) > 0).length }
}
/** 走到收场那一刻，再看 ms 毫秒。each(i)：每格以前叫一下（出图用） */
async function leave(browser, o, ms = 1600, each) {
  const w = await K.open(browser, { sky: 1, xcx: X, ...o }), rows = [], step = o.frame || 16; let idle = 0
  try {
    await w.call('roll'); await w.run(2600, 50); await w.call('cast'); await w.run(2000, 50)
    if (each) await w.p.evaluate(() => { window.DRAW = 1 })
    idle = await w.p.evaluate(async ([src, f, big]) => { window.SEE = (0, eval)('(' + src + ')'); const st = window.STORY.selectComponent('#diceStage'), s = () => st._s, off = () => { const k = big && st.selectComponent('#run-duel'); return !!k && !!k.data.big && / off/.test(k.data.big.cls) }; for (let i = 0; i < 1400 && s().scene === 'duel' && s().step !== 'leave' && !off(); i += 1) { const k = st.selectComponent('#run-duel'), b = k && k.data.big; if (b && / off/.test(b.cls)) window.OFF_AT = window.OFF_AT || window.SHOT.vt.now(); await window.SHOT.vt.adv(b ? 16 : f, b ? 16 : f) } return Math.round(window.SHOT.vt.now() - window.OFF_AT - 200) }, [SEE.toString(), o.rough || 16, !!each])   // 出图从大字开始退算起
    if (each) for (let t = 0; t <= ms; t += step) { const q = await w.p.evaluate(() => window.SEE()); rows.push(q); await each(w, q, t); await w.run(step, 16) }
    else rows.push(...await w.p.evaluate(async ([m, f, all]) => { const out = []; for (let t = 0; t <= m; t += f) { const q = window.SEE(); out.push(q); if (!all && t > 700 && q.end > 0.1 && q.scene < 0.02) break; await window.SHOT.vt.adv(f, f) } return out }, [ms, step, !!o.all]))
    return { rows, sum: { ...sum(rows, step), idle }, errs: w.errs }
  } finally { await w.close() }
}
/** gone 场面全看不见；first 结局第一笔；gap 中间空了多久；old 旧正文露了几格；idle 大字退干净到收场隔多久；blank 最长连着几格什么都没有 */
function sum(rows, step) {
  const t0 = rows[0].t, off = rows.find((r) => r.scene < 0.02), on = rows.find((r) => r.end > 0.1); let blank = 0, now = 0
  rows.forEach((r) => { now = r.scene < 0.02 && r.end <= 0.1 && r.old <= 0.02 ? now + 1 : 0; blank = Math.max(blank, now) })
  return { gone: off ? off.t - t0 : null, first: on ? on.t - t0 : null, gap: off && on ? Math.max(0, on.t - off.t) : off ? Infinity : 0, old: rows.filter((r) => r.old > 0.02).length, blank: blank * step, cvs: Math.max(...rows.map((r) => r.cvs)) }
}
module.exports = { leave, sum, X, launch: K.launch, has: K.has }
