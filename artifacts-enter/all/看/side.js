'use strict'
// 小程序那半的定格：真的从票夹点「开始游戏」，走到这几毫秒各截一张，拿来和网页 proto/run/enter-shot.mjs 同一毫秒并排（拼图用 side.py）。
// 用法：ENTER_ART=… ENTER_SITE=… node side.js 外观 目录 '[0,300,600]'；中间的格子只走逻辑不画，一套约半分钟
const L = require('./lib.js'), fs = require('fs')
const [look, out, list] = process.argv.slice(2), at = JSON.parse(list)
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const T = await L.open({ look })
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.run(1200)
  await T.shot(`${out}/票夹.png`)
  await T.start(); await T.skip(1)
  const where = "[p.route.startsWith('sub') ? 'w' : 'p', p._enter ? p._enter.t : 0, d.enterIn ? (d.enterIn.on ? 1 : 2) : 0, d.enterIn && d.enterIn.pic ? 1 : 0]"
  let i = 0
  for (let n = 0; n < 1500 && i < at.length; n += 1) {
    const s = await T.page(where); if (!s) { await T.run(16); continue }
    const over = s[2] === 2
    if (over || s[1] >= at[i] - 112) { await T.skip(0); for (let k = 0; k < 6; k += 1) { const c = await T.page(where); if (c && c[1] >= at[i] - 24) break; await T.run(16) } await T.run(16); const q = await T.page(where); await T.shot(`${out}/${String(at[i]).padStart(5, '0')}.png`); console.log(look, at[i], q && q.join(' ')); i += 1; await T.skip(1); if (over) { await T.run(200) } continue }
    await T.run(16)
  }
  if (T.errors.length) console.log(T.errors.slice(0, 3)); await T.close()
})().catch((e) => { console.log(look, e.message.slice(0, 600)); process.exit(1) })
