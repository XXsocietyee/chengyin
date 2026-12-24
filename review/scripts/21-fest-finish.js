'use strict'
// 有节日台词的掷骰主题：「通关」那句什么时候说、说几遍（#745）。ROOT=<检出目录> node review/scripts/21-fest-finish.js
const { open, opening, walk, roll, toCard, run, end, must, sleep, D, ENDING } = require('./lib.js')
run('通关那句只在掷完结尾、打开通关时说一遍', async () => {
  const w = await open({ rolls: [15, 19, 18], ending: ENDING }); try {
    const said = []; w.page._festLine = (m) => { if (m === 'finish') said.push(w.run.end && w.run.end.final ? '掷完结尾以后' : '还没掷结尾') }
    await opening(w); await walk(w, 3); await roll(w, 'mid'); while (w.done.size < 8) await walk(w, w.done.size + 1)
    await w.until(() => D(w).end && D(w).end.state === 'idle', '结尾骰子'); await sleep(200); const before = said.length
    w.page.openFinish(); await sleep(50)   // 走完最后一站，页面自己会叫这一下（index.js 8298、8308、8325）
    const held = !w.page.data.showFinish; await roll(w, 'end'); await toCard(w); w.page._diceFinish(); await sleep(100)
    const t = '通关被挡着等结尾 ' + held + '；说了 ' + said.length + ' 遍：' + said.join('、'); must(before === 0 && said.length === 1 && said[0] === '掷完结尾以后', t); return t
  } finally { w.close() }
})
end()
