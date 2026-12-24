// 排一个气泡、一张纸条要多久（热过以后取中间值）。QROOT 指那份代码
const path = require('path'), B = require(path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel/engine/bubble.js')), T = '窗外的雨下了一整夜灯还亮着，你把那张旧票翻过来看背面有一行很小的字。'
const mid = (f) => { const a = []; for (let i = 0; i < 9; i++) { const t = performance.now(); f(); a.push(performance.now() - t) } return a.sort((x, y) => x - y)[4].toFixed(1) }
for (const n of [15, 30, 60, 100, 140, 200]) { const t = T.repeat(9).slice(0, n); console.log(n, '字：气泡', mid(() => B.layout(t, { W: 390, bottom: 400, top: 60, cap: { left: 290, bottom: 90 } })), 'ms；纸条', mid(() => B.even(t, 7.4)), 'ms') }
