'use strict'
// 从票夹按「开始游戏」走到掷骰屏，截落地停稳那一格（撤掉进场画布以前的最后一格）；再掷一下，截分点那一屏。
// ENTER_ART=<网页素材 site 目录> ENTER_SCENE=<场景图目录> node 进场末格.js <进场.png> [色] [分点.png]
const L = require('../../artifacts-enter/all/看/lib.js'), fs = require('fs'), [out, pal, pts] = process.argv.slice(2)
;(async () => {
  const T = await L.open({ look: 'paper', pal: pal || 'default', w: 390, h: 844, scale: 2 }); await T.skip(true)
  await T.go('/subpackageMember/signup/index'); await T.until('p._enter && p._enter.ready', '备好', 20000); await T.run(1200); await T.start()
  let last = 0, seen = null
  for (let i = 0; i < 400; i += 1) {
    const s = await T.page("[p.route.startsWith('sub') ? 0 : 1, Math.round(p._enter ? p._enter.t : 0), d.enterIn && !d.enterIn.on ? 1 : 0]")
    if (s && s[0] && s[2]) break
    if (s && s[0]) { if (s[1] > last) last = s[1]; await T.skip(false); await T.run(33); seen = await T.pg.screenshot({ type: 'png' }) } else await T.run(50)
  }
  if (!seen) throw new Error('没走到'); fs.writeFileSync(out, seen); console.log('进场走到', last, '毫秒', T.errors.slice(0, 2))
  if (pts) {
    await T.skip(true); await T.run(2500); const st = "p.selectComponent('#diceStage')"
    await T.page(`${st}.selectComponent('#run-duel').onCast()`)
    let ok = false
    for (let i = 0; i < 200 && !ok; i += 1) { await T.run(100); ok = await T.page(`!!(${st}.data.d || {})['run-points']`); if (!ok) await T.page(`(() => { const o = ${st}.selectComponent('#run-open'); if (o && ${i} % 10 === 9) ['onHurry', 'onKeep'].forEach((k) => o[k]()) })()`) }
    await T.run(2600); await T.skip(false); await T.run(66); fs.writeFileSync(pts, await T.pg.screenshot({ type: 'png' })); console.log('分点', ok, T.errors.slice(0, 2))
  }
  await T.close()
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1) })
