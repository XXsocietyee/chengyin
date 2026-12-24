'use strict'
// 从骰子收掉起一格一格截下来，拼成长图。node film.js 外观 点法(出来就点|每半秒点) 输出.jpg [每格毫秒=300] [分包晚到毫秒] ；LAST_XCX=老代码那份 chengyinhub-xcx 出改前的
const fs = require('fs'), path = require('path'), K = require('../chengyinhub-xcx/tests/playrun/last-roll/kit.js'), [, , look, how, out, gap = '300', pack = '0'] = process.argv, G = +gap
;(async () => {
  const b = await K.launch(), w = await K.open(b, { look, pack: +pack, xcx: K.X }), shots = [], draw = (v) => w.p.evaluate((x) => { window.DRAW = x }, v)
  await w.call('roll'); await w.run(2600, 50); await w.call('cast'); let r = await w.look(); for (let i = 0; i < 400 && r.scene === 'duel' && r.step !== 'leave'; i += 1) { if (i === 70) await draw(1); await w.run(50, 50); r = await w.look() }
  await draw(1); const t0 = r.t; let next = 0, end = 0, done = 0
  for (let i = 0; i < 70 && !done; i += 1) {
    r = await w.look(); shots.push([`${((r.t - t0) / 1000).toFixed(1)} 秒 ${r.what}${r.bad.length ? ' ✗' + r.bad.join('、') : ''}`, await w.p.screenshot({ type: 'jpeg', quality: 80 })])
    if (r.scene === 'ending' && r.step === 'last' && !end) { end = r.t; next = end }
    if (next && r.t >= next && r.t < end + 9000) { await w.tap(); next = how === '出来就点' ? Infinity : r.t + 500 }
    if (r.what === '护照' && r.place && r.place.t > 3000) done = 1
    await w.run(G, 50)
  }
  const q = await b.newPage({ viewport: { width: 1500, height: 600 }, deviceScaleFactor: 1 }); await q.setContent(`<body style="margin:6px;background:#444;color:#fff;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(10,1fr);gap:6px">${shots.map(([k, d]) => `<div>${k}<img style="width:100%;display:block" src="data:image/jpeg;base64,${d.toString('base64')}"></div>`).join('')}</div>`); await q.waitForTimeout(300); await q.screenshot({ path: out, type: 'jpeg', quality: 82, fullPage: true })
  console.log(look, how, shots.length, '格', w.said.join('；'), w.errs.slice(0, 2).join()); await b.close()
})().catch((e) => { console.error(look, e.message.slice(0, 400)); process.exit(1) })
