'use strict'
// 没掷骰的纸本：把电脑上现在的样子（index.wxss 的 .look-tex，多层背景 + 混合模式，浏览器画得对）原样拍成一张 1080×2340 的静图，手机上直接铺。
// 用法：node flat.js 出图目录(png)。再由 flat.py 压成 webp。
const path = require('node:path'), X = path.join(__dirname, '../../../../chengyinhub-xcx')
process.chdir(X); process.on('uncaughtException', () => {})
const K = require(path.join(X, 'tests/playrun/story-paper/page.js')), { chromium } = require('playwright')
;(async () => {
  const br = await chromium.launch()
  await Promise.all(K.PALS.map(async (pal) => {
    const d = await K.data('paper', pal, false), p = await K.sheet(br, { w: 390, h: 845, dpr: 1080 / 390 })
    await K.put(p, Object.assign({}, d, { paper: null })); await p.addStyleTag({ content: '.fx-story__hd,.chfull__stage,.chfull>*:not(.look-tex):not(.look-tint){visibility:hidden!important}.chfull__stage *,.fx-story__hd *{visibility:hidden!important}' })
    await p.waitForTimeout(300); await p.screenshot({ path: path.join(process.argv[2], 'flat-' + pal + '.png') }); console.log(pal, d.lookClass, d.worldBg === '', (d.chapter || {}).atmosphereClass)
  }))
  await br.close(); process.exit()
})()
