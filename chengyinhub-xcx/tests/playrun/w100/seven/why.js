'use strict'
// L5-449 改前改后示意：加值那一行的小图（真的爪印 SVG、真的东西图 tools/run-assets，排法是示意）。node why.js
const fs = require('node:fs'), path = require('node:path'), X = path.join(__dirname, '../../../..')
const { art } = require(path.join(X, 'pages/playrun/components/run-duel/engine/art.js'))
const pic = (f) => 'data:image/webp;base64,' + fs.readFileSync(path.join(X, '../tools/run-assets/pet-props/pic', f)).toString('base64')
;(async () => {
  const paw = art('paper', { ink: '#2A1E12' }).paw
  const col = (name, src) => `<div style="width:195px;padding:14px 0;text-align:center"><b>${name}</b>${src.map((s) => `<div style="display:flex;gap:6px;justify-content:center;align-items:center;margin-top:12px;font:600 14px sans-serif"><img src="${s}" style="width:18px;height:18px;object-fit:contain">做成过的事 +3</div>`).join('')}</div>`
  const br = await require('playwright').chromium.launch(), p = await br.newPage({ viewport: { width: 390, height: 80 }, deviceScaleFactor: 2 })
  await p.setContent(`<body style="margin:0;display:flex;background:#2b2722;color:#f3ead6;font:13px sans-serif">${col('改前', [paw])}${col('改后', [pic('o-clock-all.webp')])}`)
  await p.screenshot({ path: path.join(__dirname, 'shots/L5-449-加值小图.jpg'), quality: 85 }); await br.close()
})()
