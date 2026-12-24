'use strict'
// 从换页到故事页盖上交接那张图，脚本占住多久（这段时间屏上是容器的黑底）。处理器降速 6 倍，第一次开故事页。只比改前改后，不是真机的数。
// 用法：ENTER_ART=… ENTER_SITE=… node gap.js 外观
const L = require('../../artifacts-enter/all/看/lib.js')
;(async () => {
  const T = await L.open({ look: process.argv[2] || 'star' }), c = await T.pg.context().newCDPSession(T.pg)
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.skip(true)
  await T.pg.evaluate(() => { const s = window.WX.SITE, go = s.go; s.go = function (w, k) { const t = performance.now(); const set = this.setData; go.call(this, w, k); window.GAP = window.GAP || performance.now() - t; const e = document.querySelector('.enter-in'); window.COVER = window.COVER || !!(e && e.querySelector('img,image,.enter-in__cv')) } })
  await c.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await T.start(); await T.until("p.route.startsWith('pages')", '换页', 9000, 100)
  console.log(process.argv[2], '换页到盖上', Math.round(await T.pg.evaluate(() => window.GAP)), '毫秒，同一下就盖上：', await T.pg.evaluate(() => window.COVER))
  await T.close(); process.exit(0)
})().catch((e) => { console.log('不过', e.message.slice(0, 300)); process.exit(1) })
