'use strict'
// L5-207 示意图：四套外观各配色，宠物模式地面顶上的平均色上放状态栏白块 / 黑块，写对比度。node bar.js
const path = require('node:path'), X = path.join(__dirname, '../../../..'), RUN = path.join(X, 'pages/playrun/components')
const S = require(path.join(RUN, 'scene-pic/scene.js')), { lum } = require(path.join(X, 'pages/play/utils/dice-bar.js'))
;(async () => {
  let min = 99, html = '<body style="margin:0;width:390px;background:#777;font:13px sans-serif">'
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const pal of Object.keys(S.setOf(look, 'default').pals)) {
    const top = S.tones(look, pal).top, l = lum(top), black = (l + 0.05) / 0.05 >= 1.05 / (l + 0.05), r = black ? (l + 0.05) / 0.05 : 1.05 / (l + 0.05), c = black ? '#000' : '#fff'
    min = Math.min(min, r)
    html += `<div style="height:44px;background:rgb(${top});color:${c};display:flex;align-items:center;justify-content:space-between;padding:0 14px;margin-bottom:2px"><i style="width:44px;height:14px;background:${c}"></i><b>${look} ${pal} · ${black ? '黑字' : '白字'} ${r.toFixed(1)}</b><i style="width:66px;height:14px;background:${c}"></i></div>`
  }
  const br = await require('playwright').chromium.launch(), p = await br.newPage({ viewport: { width: 390, height: 200 }, deviceScaleFactor: 2 })
  await p.setContent(html); await p.screenshot({ path: path.join(__dirname, 'shots/L5-207-状态栏.jpg'), fullPage: true, quality: 85 }); await br.close(); console.log('最低对比度', min.toFixed(2))
})()
