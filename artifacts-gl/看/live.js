'use strict'
// 走真钟量：处理器降速 6 倍，按下「开始游戏」以后真的过了多久才落地、才接住、才能按，脚本每次占多久，请求什么时候发。
// 假钟的那几份脚本里 Date 在一段脚本中间不走，「做 6 毫秒让一帧」一次都不会让；这份里会，和手机上一样。
// 只算脚本：显卡不真画（软件显卡一帧几百毫秒，不是手机的样子）。验收台自己拼页面的时间按采样单独扣掉（脚本占用 = 正在跑的那一行在小程序自己的文件里）。
// 尺子：每次先在同一页、同一档降速下跑一段固定的活，写进结果；check 按倍数比，不按毫秒比。
// 用法：ENTER_ART=… node live.js 外观 出数.json [check]
const fs = require('fs'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('./have.js'), where = require('./where.js')
const [look, out, check] = process.argv.slice(2), RATE = Number(process.env.RATE || 6), RULE = 60   // 尺子那段活在降速 6 倍的参考机器上大约 60 毫秒：量出来是 90 就都除以 1.5
const LIVE = `window.makeVTime = function () { const st = window.setTimeout.bind(window), si = window.setInterval.bind(window), D = window.Date, p0 = performance.now(), now = () => performance.now() - p0, hooks = new Set(), macro = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; c.port2.postMessage(0) });
  const wait = (ms) => new Promise((r) => st(r, ms)), look = () => { hooks.forEach((h) => h(now())); requestAnimationFrame(look) }; requestAnimationFrame(look);
  return { Date: D, now, setTimeout: st, setInterval: si, clear: (i) => { clearTimeout(i); clearInterval(i) }, raf: (f) => requestAnimationFrame(f), caf: (i) => cancelAnimationFrame(i), hold: () => () => {}, onFrame: (f) => { hooks.add(f); return () => hooks.delete(f) }, reset() {}, macro, paint: () => wait(32), arrive: () => Promise.resolve(), settle: () => wait(20), adv: (ms) => wait(ms) } }`
;(async () => {
  const S = L.site(), file = where(S.html, S.dir), html0 = S.html
  S.html = S.html.replace('window.makeVTime = function makeVTime(takeOver) {', () => LIVE.replace(/\n/g, ' ') + ';window.oldVTime = function makeVTime(takeOver) {'); if (S.html === html0) throw new Error('没换上真钟')
  const T = await L.open({ look, before: HAVE.patch('phone') }), cdp = await T.pg.context().newCDPSession(T.pg)
  await T.pg.evaluate(() => { const f = window.CALL; window.SENT = []; window.CALL = (r) => { window.SENT.push([performance.now(), r.url]); return f(r) } })
  await T.go('/subpackageMember/signup/index'); for (let i = 0; !(await T.page('p._enter && p._enter.ready')); i++) { if (i > 300) throw new Error('票夹没备好'); await T.run(100) }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
  const rule = await T.pg.evaluate(() => { const one = () => { const t = performance.now(), a = new Float64Array(4096); let s = 1; for (let i = 0; i < 1.2e6; i++) { s = (s * 16807) % 2147483647; a[i & 4095] += Math.sqrt(s) } return performance.now() - t }, r = Array.from({ length: 7 }, one).sort((x, y) => x - y); return r[3] })
  await T.skip(1); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 400 })
  await T.pg.evaluate(() => { const M = window.MARK = {}, put = (k, v) => { if (v && !M[k]) M[k] = performance.now() }; window.JOBS = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.JOBS.push([e.startTime, e.duration]))).observe({ type: 'longtask' })
    const see = () => { const q = window.WX.PAGES[window.WX.PAGES.length - 1], p = q.self; if (p && q.route.startsWith('pages')) { const d = p.data, s = d.dice && d.dice.ready && p.selectComponent('#diceStage'), u = s && s.selectComponent('#run-duel'); put('换页', 1); put('接着演', p._enter && d.enterIn && !d.enterIn.pic); put('落地', p._enter && p._enter.landed); put('骰子分包', d.dice && d.dice.ready); put('骰子屏挂上', u); put('骰子画布', u && u._s && u._cv); put('盖着的收掉', d.enterIn && !d.enterIn.on); put('骰子能按', u && u.data.hand); put('真能按', u && u.data.hand && d.enterIn && !d.enterIn.on) } requestAnimationFrame(see) }; see() })
  await cdp.send('Profiler.start'); const at = await T.pg.evaluate(() => (window.MARK['按下'] = performance.now())); await T.start()
  const end = Date.now() + 60000; while (Date.now() < end && !(await T.pg.evaluate(() => window.MARK['真能按']))) await new Promise((r) => setTimeout(r, 250))
  await new Promise((r) => setTimeout(r, 300)); const { profile: p } = await cdp.send('Profiler.stop'), R = await T.pg.evaluate(() => ({ M: window.MARK, J: window.JOBS, S: window.SENT })), k = RULE / rule
  // 采样的钟和页面的钟是同一个（微秒），差一个起点：用第一次按下对
  const by = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(); p.nodes.forEach((n) => (n.children || []).forEach((c) => up.set(c, n.id)))
  const own = new Map(), who = (id) => { if (own.has(id)) return own.get(id); let n = by.get(id), r = null; if (/^\((idle|root)\)/.test(n.callFrame.functionName)) r = { idle: 1 }; else { while (n && !n.callFrame.url) n = by.get(up.get(n.id)); const f = n && file(n.callFrame.lineNumber + 1); r = { app: !!f && !/^(stub|scripts|site)\//.test(f), f: f || '台子', chain: [] }; let m = by.get(id); while (m) { const g = m.callFrame.url && file(m.callFrame.lineNumber + 1); if (g) r.chain.push(m.callFrame.functionName + '@' + g.split('/').slice(-2).join('/')); m = by.get(up.get(m.id)) } if (/^\(program\)/.test(by.get(id).callFrame.functionName)) r = { prog: 1 } } own.set(id, r); return r }
  const z = await T.pg.evaluate(() => performance.timeOrigin), t0 = p.startTime / 1000; void z
  const jobs = R.J.filter((j) => j[0] >= at && (!R.M['盖着的收掉'] || j[0] < R.M['盖着的收掉'] + 400)).map(([s, ms]) => ({ s, ms, app: 0, m: new Map() })); let now = t0, busy = 0
  // 页面 performance.now 和采样时钟的差：拿长占用对采样里的忙段，差最小的那个
  const base = await cdp.send('Performance.enable').then(() => cdp.send('Performance.getMetrics')).then((m) => { const g = (n) => m.metrics.find((x) => x.name === n).value; return g('Timestamp') * 1000 }), pn = await T.pg.evaluate(() => performance.now()), off = base - pn
  p.samples.forEach((id, i) => { const d = (p.timeDeltas[i] || 0) / 1000; now += d; const w = who(id); if (!w.app) return; if (now - off >= at) busy += d; const j = jobs.find((q) => now - off >= q.s && now - off - d <= q.s + q.ms); if (!j) return; j.app += d; new Set(w.chain).forEach((c) => j.m.set(c, (j.m.get(c) || 0) + d)) })
  const span = (a, b) => { const m = {}, f = {}; let u = t0; p.samples.forEach((id, i) => { const d = (p.timeDeltas[i] || 0) / 1000; u += d; const q = u - off; if (q < a || q > b) return; const w = who(id), n = by.get(id).callFrame.functionName, g = w.idle ? '闲' : w.prog ? '浏览器' : /garbage/.test(n) ? '收垃圾' : w.app ? w.f.split('/').slice(-2).join('/') : '台子'; m[g] = (m[g] || 0) + d; if (w.app) { const z = (by.get(id).callFrame.url ? '' : n) || '自己算'; f[z] = (f[z] || 0) + d } }); const T10 = (o, n) => Object.fromEntries(Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([c, v]) => [c, Math.round(v * k)])); return { who: T10(m, 18), call: T10(f, 12) } }
  const rel = (v) => (v ? Math.round((v - at) * k) : null), M = Object.fromEntries(Object.entries(R.M).map(([a, b]) => [a, rel(b)])), sent = R.S.filter((s) => s[0] >= at).map((s) => rel(s[0]) + ' ' + s[1])
  const J = jobs.map((j) => ({ at: Math.round((j.s - at) * k), all: Math.round(j.ms * k), app: Math.round(j.app * k), top: [...j.m].sort((a, b) => b[1] - a[1]).filter(([, v]) => v > j.app * 0.15).slice(0, 12).map(([a, b]) => a + ' ' + Math.round(b * k)).join(' < ') })).sort((a, b) => b.app - a.app)
  const res = { look, rule: +rule.toFixed(1), k: +k.toFixed(2), M, busy: Math.round(busy * k), over100: J.filter((j) => j.app > 100).length, over50: J.filter((j) => j.app > 50).length, sent, '按下到落地': span(at, R.M['落地']), '落地到能按': span(R.M['落地'], R.M['真能按']), jobs: J.slice(0, 30), errors: T.errors.slice(0, 3) }
  fs.writeFileSync(out, JSON.stringify(res, null, 1))
  console.log(look, '尺子', res.rule, '落地→能按', M['真能按'] - M['落地'], '｜', Object.entries(M).map((x) => x.join(' ')).join(' '), '｜脚本一共', res.busy, '超过 100 的', res.over100, '超过 50 的', res.over50, '最长', J.slice(0, 8).map((j) => j.app).join(' '), '｜请求', sent.slice(0, 8).join('，'), T.errors[0] || '')
  await T.close(); process.exit(0); void check
})().catch((e) => { console.log('不过', look, e.message.slice(0, 400)); process.exit(1) })
