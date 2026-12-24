// 600 字（服务器收的上限）一次断行要多久
const path = require('path'), B = require(path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel/engine/bubble.js')), T = '窗外的雨下了一整夜灯还亮着，你把那张旧票翻过来看背面有一行很小的字。'
for (const n of [200, 400, 600]) { const t = performance.now(); B.even(T.repeat(20).slice(0, n), 13); console.log(n, '字，纸条一次', (performance.now() - t).toFixed(0) + 'ms') }
const t = performance.now(); B.layout(T.repeat(20).slice(0, 600), { W: 390, bottom: 400, top: 60, cap: { left: 290, bottom: 90 } }); console.log('600 字，气泡一次', ((performance.now() - t) / 1000).toFixed(1) + '秒')
