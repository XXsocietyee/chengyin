// 作者写满上限的一句话，开局/路上轮到你掷时那一格要算多久。QROOT 指那份代码（要有 run-duel/test/shell.js，或给 KIT）
const path = require('path'), { shell } = require(path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel/test/shell.js'))
const T = '窗外的雨下了一整夜灯还亮着，你把那张旧票翻过来看背面有一行很小的字，写着一个你没去过的地方。'
;(async () => { for (const n of [20, 60, 120, 200]) { const text = T.repeat(6).slice(0, n), s = shell({ name: 'mid-win', case: { say: text } }); try { let max = 0; for (let i = 0; i < 260; i++) { const t = performance.now(); await s.go(16); max = Math.max(max, performance.now() - t) } console.log(n, '字：最慢一格', max.toFixed(0) + 'ms', '气泡显示了', (s.c.data.bubLines || '').replace(/\n/g, '').length, '字') } finally { s.w.end() } } process.exit(0) })()
