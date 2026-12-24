'use strict'
// 字看不看得清：同一批「只剩底」的图里，正文那一片（y 420–700）对字色的对比度，取平均和最差的 1%；顶栏那一条按 dice-bar.js 算要压多深。
// node contrast.js <改之前的目录> <改之后的目录>
const fs = require('node:fs'), path = require('node:path'), { chromium } = require('playwright'), X = path.join(__dirname, '../../..')
const bar = require(path.join(X, 'pages/play/utils/dice-bar.js')), LC = require(path.join(X, 'pages/play/utils/look-colors.js')), [was, now] = process.argv.slice(2)
;(async () => {
  const br = await chromium.launch(), p = await br.newPage()
  const read = (f, left) => p.evaluate(async ([src, left]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return [[24, 420, 342, 280], [60, 46, 270, 59]].map(([a, b, w, h]) => Array.from(x.getImageData(left + a, 904 + b, w, h).data).filter((v, k) => k % 4 < 3)) }, ['data:image/png;base64,' + fs.readFileSync(f).toString('base64'), left])
  const mean = (d) => [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 3) s += d[i]; return s * 3 / d.length })
  console.log('| 主题 | 正文对比 平均：改之前 → 之后（网页） | 最差 1%：改之前 → 之后（网页） | 顶栏淡影：改之前 → 之后（网页） |\n|---|---|---|---|')
  for (const [look, cn] of [['paper', '纸本'], ['survival', '末世'], ['stardust', '星尘']]) for (const pal of ['default', 'blue', 'red', 'yellow', 'white']) {
    const f = (d) => path.join(d, pal, `正文-${cn}.png`), ink = bar.rgb(LC.colorsFor({ style: look.toUpperCase(), palette: pal.toUpperCase(), dice: true }).ink), il = bar.lum(ink)
    const one = async (d, left) => { const [text, top] = await read(f(d), left), v = []; for (let i = 0; i < text.length; i += 3) v.push(bar.contrast(il, bar.lum(text.slice(i, i + 3)))); v.sort((a, b) => a - b); return [bar.contrast(il, bar.lum(mean(text))), v[Math.floor(v.length / 100)], bar.depth(ink, mean(top)).a] }
    const w = await one(now, 0), a = await one(was, 398), b = await one(now, 398)
    console.log(`| ${cn} ${pal} | ${[0, 1, 2].map((k) => `${a[k].toFixed(2)} → ${b[k].toFixed(2)}（${w[k].toFixed(2)}）`).join(' | ')} |`)
  }
  await br.close()
})().catch((e) => { console.error(e); process.exit(1) })
