'use strict'
// 故事页这半（换页到掷骰屏）每个地方调了多少次画布接口、从画布读回和往显卡传了多少像素。手机上这几样都要跨到原生，处理器采样看不出来。
// 用法：ENTER_ART=… node calls.js 外观
const L = require('../../artifacts-enter/all/看/lib.js'), look = process.argv[2]
const HOOK = () => {
  const N = window.CALLS = { on: false, m: new Map() }, who = () => { const s = (new Error().stack || '').split('\n').slice(3, 9).map((x) => (/at (?:async )?(?:Object\.|Proxy\.)?([\w$.]+|<anonymous>)?.*?:(\d+):\d+\)?$/.exec(x) || [, '', ''])).map((x) => (x[1] || '匿名') + ':' + x[2]); return s.slice(0, 4).join('<') }
  const add = (k, px) => { if (!N.on) return; const q = k + ' ' + who(), v = N.m.get(q) || [0, 0]; v[0]++; v[1] += px || 0; N.m.set(q, v) }
  const wrap = (P, k, px) => { const f = P[k]; P[k] = function (...a) { add(k, px ? px.call(this, a) : 0); return f.apply(this, a) } }
  const C = CanvasRenderingContext2D.prototype, G = WebGLRenderingContext.prototype
  ;['stroke', 'fill', 'fillRect', 'drawImage', 'fillText', 'clearRect', 'createRadialGradient'].forEach((k) => wrap(C, k)); wrap(C, 'getImageData', (a) => a[2] * a[3]); wrap(C, 'putImageData', (a) => a[0].width * a[0].height)
  wrap(G, 'readPixels', (a) => a[2] * a[3]); wrap(G, 'texImage2D', (a) => (a.length > 6 ? (a[8] ? a[3] * a[4] : 0) : (a[5] || {}).width * (a[5] || {}).height)); wrap(G, 'texSubImage2D', (a) => a[4] * a[5]); wrap(G, 'compileShader'); wrap(G, 'getProgramParameter')
}
;(async () => {
  const T = await L.open({ look, before: require('./have.js').patch('phone') + ';(' + HOOK + ')()' })
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.start(); await T.skip(1)
  while (await T.page("p.route.startsWith('sub') && !!p._enter && p._enter.t < 1500")) await T.run(50)
  await T.pg.evaluate(() => { window.CALLS.on = true }); while (!(await T.page("p.route.startsWith('pages') && !!d.enterIn && !d.enterIn.on && d.order === 'dice'"))) await T.run(100)
  const s = L.site(), file = require('./where.js')(s.html, s.dir), short = (k) => k.replace(/:(\d+)/g, (x, n) => { const f = file(+n); return f ? '@' + f.split('/').slice(-2).join('/') : '@台子' })
  const m = [...(await T.pg.evaluate(() => [...window.CALLS.m])).reduce((o, [k, v]) => { const q = short(k), w = o.get(q) || [0, 0]; o.set(q, [w[0] + v[0], w[1] + v[1]]); return o }, new Map())], sum = (re, i, not) => m.filter(([k]) => re.test(k) && !(not && not.test(k))).reduce((n, x) => n + x[1][i], 0), D = /^(stroke|fill|fillRect|drawImage|fillText|clearRect|createRadialGradient) /, M = (n) => (n / 1e6).toFixed(1) + ' 百万'
  console.log(look, '一行：二维画布', sum(D, 0), '次（地 ' + m.filter(([k]) => D.test(k) && /run-ground\//.test(k)).reduce((n, x) => n + x[1][0], 0) + '），读回', sum(/^(getImageData|readPixels) /, 0), '次', M(sum(/^(getImageData|readPixels) /, 1)), '点，上传', sum(/^tex(Sub)?Image2D /, 0), '次', M(sum(/^tex(Sub)?Image2D /, 1)), '点，最大一张', M(Math.max(...m.filter(([k]) => /^tex/.test(k)).map((x) => x[1][1] / x[1][0]))) + '，编译', sum(/^compileShader /, 0), '份')
  const px = m.filter((x) => x[1][1] > 40000).sort((a, b) => b[1][1] - a[1][1]).slice(0, 16), n = m.filter((x) => x[1][0] > 60).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14)
  console.log(look, '像素多的\n' + px.map((x) => '  ' + (x[1][1] / 1e6).toFixed(2) + ' 百万 ×' + x[1][0] + ' ' + x[0]).join('\n') + '\n次数多的\n' + n.map((x) => '  ×' + x[1][0] + ' ' + x[0]).join('\n')); await T.close(); process.exit()
})().catch((e) => { console.log(look, e.message.slice(0, 300)); process.exit(1) })
