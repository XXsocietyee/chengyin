'use strict'
// 烘一张底要多久：无头浏览器里跑真的 ground.js、proto-world.js。node perf.js [主线程放慢几倍，默认 1]
// 手机没测过；放慢 4、6 倍只是估个量级。每套先跑一遍热身，再取 7 遍的中位数。改之前 = proto-world.js 自己画的那张。
const path = require('node:path'), { chromium } = require('playwright'), X = path.join(__dirname, '../../..'), { bundle } = require(path.join(X, 'scripts/dice-shot/bundle.js'))
;(async () => {
  const br = await chromium.launch(), p = await br.newPage(), slow = Number(process.argv[2]) || 1
  await p.evaluate((js) => { window.wx = { createOffscreenCanvas: (o) => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }) }; (0, eval)(js) }, bundle(path.join(X, 'pages/playrun/story/ground.js'), 'G') + '\n' + bundle(path.join(X, 'pages/play/utils/proto-world.js'), 'WORLD'))
  if (slow > 1) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: slow })
  const r = await p.evaluate(async () => {
    const mid = (f) => { f(); const t = []; for (let i = 0; i < 7; i += 1) { const a = performance.now(); f(); t.push(performance.now() - a) } return +t.sort((a, b) => a - b)[3].toFixed(1) }, out = {}
    const flush = (c) => c.getContext('2d').getImageData(0, 0, 1, 1)
    for (const [style, palette] of [['PAPER', 'DEFAULT'], ['PAPER', 'BLUE'], ['PAPER', 'RED'], ['PAPER', 'YELLOW'], ['PAPER', 'WHITE'], ['SURVIVAL', 'DEFAULT'], ['STARDUST', 'DEFAULT']]) {
      const look = { style, palette, dice: true }, k = style + ' ' + palette, q = out[k] = {}; let c
      if (style === 'PAPER') q.纸齿一块 = mid(() => { const t = wx.createOffscreenCanvas({ width: G.TILE, height: G.TILE }), x = t.getContext('2d'), id = x.createImageData(G.TILE, G.TILE); G.tooth(id.data, G.TILE, WORLD.PAPER[palette], Math.random); x.putImageData(id, 0, 0); flush(t); t.width = 0 })
      q.整张 = mid(() => { const g = G.open(WORLD, look, 390, 844); c = wx.createOffscreenCanvas({ width: g.w, height: g.h }); g.paint(c.getContext('2d')); flush(c); g.free() })
      q.改之前整张 = mid(() => { const w = WORLD.create(look, 390, 844, {}), b = wx.createOffscreenCanvas({ width: 390, height: 844 }), x = b.getContext('2d'); WORLD.backdrop(w, x); WORLD.draw(w, x, 5000, true); flush(b); WORLD.free(w) })
      q.图多大KB = Math.round((await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.94))).size / 1024)
      const mean = (z) => { const d = z.getContext('2d').getImageData(28, 60, 350, 736).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j += 1) s[j] += d[i + j]; for (let i = 0; i < d.length - 4; i += 4) n += Math.abs(d[i + 1] - d[i + 5]); return s.concat(n).map((v) => +(v / (d.length / 4)).toFixed(2)) }
      const im = new Image(); im.src = c.toDataURL('image/jpeg', 0.94); await im.decode(); const j = wx.createOffscreenCanvas({ width: c.width, height: c.height }); j.getContext('2d').drawImage(im, 0, 0)
      q.红绿蓝和起伏 = mean(c); q.存成jpg以后 = mean(j)
    }
    return out
  })
  console.log(`放慢 ${slow} 倍，毫秒`); console.log(Object.entries(r).map(([k, v]) => k + ' ' + JSON.stringify(v)).join('\n')); await br.close()
})().catch((e) => { console.error(e); process.exit(1) })
