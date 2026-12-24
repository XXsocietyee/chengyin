'use strict'
// 处理器降速 6 倍，量脚本被谁占住：每次连续占用、每个函数一共多少。票夹那半（停稳到备好）、故事页那半（换页到掷骰屏）分开记。显卡不真画，只算脚本。
// 用法：ENTER_ART=… node slow.js 外观 出数据的.json [check]。check：故事页这半单次超过 50 毫秒就红（降速 6 倍的毫秒）
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('./have.js')
const [look, out, check] = process.argv.slice(2), RATE = 6
;(async () => {
  const S = L.site()   // 量的这一份：假时钟每个定时器之间真的让一次，长占用才分得开
  if (!/await macro\(\); \/\* 量 \*\//.test(S.html)) S.html = S.html.replace('guard(hit.fn, hit.args);\n          await null;', 'guard(hit.fn, hit.args);\n          await macro(); /* 量 */')
  const T = await L.open({ look, before: HAVE.patch('phone') }), cdp = await T.pg.context().newCDPSession(T.pg)
  await T.pg.evaluate(() => { window.LONG = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.LONG.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask' }); const P = HTMLCanvasElement.prototype })
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
  const part = async (f) => {
    await T.pg.evaluate(() => { window.LONG.length = 0 }); await cdp.send('Profiler.start'); const t0 = Date.now(); await f(); const all = Date.now() - t0, { profile: p } = await cdp.send('Profiler.stop')
    await T.pg.evaluate(() => new Promise((r) => setTimeout(r, 80))); const long = (await T.pg.evaluate(() => window.LONG.slice())).map((x) => x[1]).sort((a, b) => b - a)
    const by = new Map(p.nodes.map((n) => [n.id, n])), up = new Map(), self = new Map(), total = new Map(); p.nodes.forEach((n) => (n.children || []).forEach((c) => up.set(c, n.id)))
    const name = (n) => { const c = n.callFrame; return (c.functionName || '匿名') + (c.url ? ':' + (c.lineNumber + 1) : '') }
    p.samples.forEach((id, i) => { const d = (p.timeDeltas[i] || 0) / 1000, seen = new Set(); let n = by.get(id); const k = name(n); self.set(k, (self.get(k) || 0) + d); while (n) { const q = name(n); if (!seen.has(q)) { seen.add(q); total.set(q, (total.get(q) || 0) + d) } n = by.get(up.get(n.id)) } })
    const top = (m, k) => [...m].filter(([q]) => !/^\((root|idle|program)/.test(q)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([q, v]) => [q, Math.round(v)])
    return { all, busy: Math.round([...self].filter(([q]) => !/^\((idle|program|root)/.test(q)).reduce((s, x) => s + x[1], 0)), long, self: top(self, 28), total: top(total, 45) }
  }
  await T.go('/subpackageMember/signup/index'); await T.until("d.glassOn", '票夹', 20000)
  const wallet = await part(() => T.until('p._enter && p._enter.ready', '备好', 20000)); await T.start(); await T.skip(1)
  while (await T.page("p.route.startsWith('sub') && !!p._enter && p._enter.t < 1500")) await T.run(50)
  const play = await part(async () => { while (!(await T.page("p.route.startsWith('pages') && !!d.enterIn && !d.enterIn.on && d.order === 'dice'"))) await T.run(100) })
  const bad = play.long.filter((n) => n > 50); fs.writeFileSync(out, JSON.stringify({ look, wallet, play }, null, 1))
  const say = (n, p) => console.log(look, n, '脚本一共', p.busy, '超过 50 的', p.long.filter((x) => x > 50).length, '次，最长', p.long.slice(0, 8).join(' ')); say('票夹那半', wallet); say('故事页这半', play)
  await T.close(); process.exit(check && bad.length ? 1 : 0)
})().catch((e) => { console.log('不过', look, e.message.slice(0, 300)); process.exit(1) })
