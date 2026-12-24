'use strict'
// 录一趟：从票夹按「开始游戏」到掷骰那屏轮到玩家，每 33 毫秒一格（假时钟，不是实时录屏）。
// 用法：ENTER_ART=… node film.js 外观 目录 [宽 高]；文件名 = 序号-哪一页-进场走到第几毫秒-撤了没有
const L = require('./lib.js'), fs = require('fs')
const [look, out, w, h] = process.argv.slice(2)
;(async () => {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
  const T = await L.open({ look, w: +w || 390, h: +h || 844 })
  let n = 0, tail = 0
  const shot = async (tag) => { const b = await T.pg.screenshot({ type: 'jpeg', quality: 90 }); fs.writeFileSync(`${out}/${String(n++).padStart(3, '0')}-${tag}.jpg`, b) }
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.run(1200)
  for (let i = 0; i < 10; i++) { await T.run(33); await shot('w-0-0') }
  await T.start()
  while (tail < 32 && n < 330) {
    await T.run(33)
    const s = await T.page("[p.route.startsWith('sub') ? 'w' : 'p', Math.round(p._enter ? p._enter.t : 0), d.enterIn && !d.enterIn.on ? 1 : 0]")
    if (!s) { await shot('x-0-0'); continue }
    if (s[2]) tail += 1
    await shot(s.join('-'))
  }
  console.log(look, n, T.errors.length); await T.close()
})()
