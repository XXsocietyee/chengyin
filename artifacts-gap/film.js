'use strict'
// 从「你赢了」开始退，每 80 毫秒截一格，拼成一张。node film.js 外观 输出.jpg [没写过话=0|1] [结局晚到毫秒=60] [总长=1440] [从多少毫秒起=0] [赢|平|输|掷出20|幸运] [一格多少毫秒=80]；GAP_XCX=老代码那份 chengyinhub-xcx 出改前的
const K = require('../chengyinhub-xcx/tests/playrun/fin-gap/kit.js'), [, , look, out, mute = '0', ask = '60', len = '1440', from = '0', end = '赢', gap = '80'] = process.argv
;(async () => {
  const b = await K.launch(), shots = []
  const r = await K.leave(b, { look, said: mute === '0', chapter: 1, ask: +ask, end, frame: +gap }, +len, async (w, q, t) => { if (t >= +from) shots.push([`${t} 毫秒${q.scene < 0.02 && q.end <= 0.1 ? ' ✗空' : ''}${q.old > 0.02 ? ' ✗旧正文' : ''}`, await w.p.screenshot({ type: 'jpeg', quality: 85 })]) })
  const p = await b.newPage({ viewport: { width: 1700, height: 600 }, deviceScaleFactor: 1 }); await p.setContent(`<body style="margin:6px;background:#444;color:#fff;font:13px sans-serif"><div style="display:grid;grid-template-columns:repeat(9,1fr);gap:6px">${shots.map(([k, d]) => `<div>${k}<img style="width:100%;display:block" src="data:image/jpeg;base64,${d.toString('base64')}"></div>`).join('')}</div>`); await p.waitForTimeout(300); await p.screenshot({ path: out, type: 'jpeg', quality: 82, fullPage: true })
  console.log(look, shots.length, '格', JSON.stringify(r.sum), r.errs.slice(0, 2).join()); await b.close()
})().catch((e) => { console.error(look, e.message.slice(0, 400)); process.exit(1) })
