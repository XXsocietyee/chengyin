'use strict'
// 四套真骰子（run-die，WebGL 那份）各从等着扔到落定，收成那台手机的样子再滚一遍：点数对、没报错、不黑，和不收的比画面差不多。用法：node die.js
const path = require('path'), X = path.join(__dirname, '../../chengyinhub-xcx'), HAVE = require('./have.js'), { bundle } = require(path.join(X, 'pages/playrun/components/run-die/test/browser.js')), { launch } = require(path.join(X, 'scripts/dice-shot/browser.js'))
const RUN = async (look) => {
  let s = 7; Math.random = () => { s = s * 48271 % 2147483647; return s / 2147483647 }
  const c = document.createElement('canvas'); document.body.append(c); const get = c.getContext.bind(c); c.getContext = (t, o) => get(t, Object.assign({}, o, { preserveDrawingBuffer: true }))
  const S = window.RD.createScene({ canvas: c, W: 390, H: 844, dpr: 1, look, pal: 'default', canvas2d: (w, h) => { const q = document.createElement('canvas'); q.width = w; q.height = h; return q }, clock: { now: () => 0, raf: () => 0, caf() {} } }), D = window.RD.makeDie(S, {}), out = []
  const see = () => { const q = document.createElement('canvas'); q.width = 130; q.height = 281; const x = q.getContext('2d'); x.drawImage(c, 0, 0, 130, 281); const d = x.getImageData(0, 0, 130, 281).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(Math.round((d[i] + d[i + 1] + d[i + 2]) / 3)); out.push(v) }
  S.tick(1200); see(); D.throw([0, -1.2]); S.tick(200); see(); let done = null; D.land(15).then((r) => { done = r }); for (let i = 0; !done && i < 500; i++) { S.tick(16.7); await 0; await 0 } S.tick(300); see()
  return { out, done: !!done, deriv: S.deriv }
}
;(async () => {
  const b = await launch(), js = bundle(), bad = [], got = {}
  await Promise.all(['full', 'phone', 'bare'].map(async (kind) => { const p = await b.newPage(), err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.setContent('<body></body>'); await p.evaluate(HAVE.patch(kind)); await p.addScriptTag({ content: js }); got[kind] = {}; for (const l of ['stardust', 'cyber', 'paper', 'survival']) got[kind][l] = await p.evaluate(RUN, l); if (err.length) bad.push(kind + ' 报错 ' + err[0].slice(0, 200)) }))
  for (const kind of ['phone', 'bare']) for (const l in got.full) { const a = got.full[l], c = got[kind][l]; if (!a.done || !c.done) bad.push(l + kind + ' 没落定'); c.out.forEach((v, i) => { const far = v.reduce((s, n, j) => s + Math.abs(n - a.out[i][j]), 0) / v.length; if (Math.max(...v) < 12) bad.push(l + kind + i + ' 整片黑'); if (far > 2) bad.push(l + kind + i + ' 差 ' + far.toFixed(1)) }) }
  console.log(bad.length ? '不过' : '过', '真骰子四套，各三格', bad.join('；')); await b.close(); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.log('不过 真骰子', e.message.slice(0, 300)); process.exit(1) })
