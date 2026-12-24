'use strict'
// node measure.js <目录/名字> <字色 #E4E7E9>：量 shoot.js --state 量 存下的几张图
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright')
const DIR = path.resolve(process.argv[2]), INK = (process.argv[3] || '#E4E7E9').match(/\w\w/g).map((x) => parseInt(x, 16)), W = 390, H = 844
const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }, lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
;(async () => {
  const br = await chromium.launch(), p = await br.newPage()
  const px = async (n) => { const f = path.join(DIR, n + '.png'); if (!fs.existsSync(f)) return null; return p.evaluate(async ([u, W, H]) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(i, 0, 0, W, H); return Array.from(x.getImageData(0, 0, W, H).data) }, ['data:image/png;base64,' + fs.readFileSync(f).toString('base64'), W, H]) }
  const a = await px('整张'), b = await px('两头'), c = await px('最亮')
  if (a && b) { const out = []; for (let y = 0; y < H; y += 1) { let s = 0, m = 0; for (let x = 0; x < W; x += 1) for (let k = 0; k < 3; k += 1) { const d = Math.abs(a[(y * W + x) * 4 + k] - b[(y * W + x) * 4 + k]); s += d; m = Math.max(m, d) } out.push([s / W / 3, m]) } const part = (t, y0, y1) => console.log(t, '平均差', (out.slice(y0, y1).reduce((n, r) => n + r[0], 0) / (y1 - y0)).toFixed(2), '最差一行', Math.max(...out.slice(y0, y1).map((r) => r[0])).toFixed(2), '最差一点', Math.max(...out.slice(y0, y1).map((r) => r[1]))); part('上头', 0, 190); part('中间', 190, 650); part('下头', 650, H) }
  if (c) { const v = []; for (let y = 190; y < 650; y += 1) for (let x = 24; x < 366; x += 1) { const j = (y * W + x) * 4; v.push((Math.max(lum(...INK), lum(c[j], c[j + 1], c[j + 2])) + 0.05) / (Math.min(lum(...INK), lum(c[j], c[j + 1], c[j + 2])) + 0.05)) } v.sort((q, r) => q - r); console.log('最亮那一帧，正文那一片的对比：最差一点', v[0].toFixed(2), '最差 1%', v[v.length / 100 | 0].toFixed(2), '平均', (v.reduce((q, r) => q + r) / v.length).toFixed(2)) }
  await br.close()
})()
