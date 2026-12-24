'use strict'
// 护照合上 → 票夹停稳。用法：ENTER_ART=… ENTER_SITE=… STEP=20 node shut.js 外观 走法 输出目录 [毫秒]
//   走法：记录（票夹 → 查看记录 → 左上返回）；头一次（结局 → 护照 → 合上。左右两张票那一截借「记录」那一趟存下的，放在 输出目录/../near-外观.json）；慢3（记录，回去时接口慢 3 秒）
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), J = require('../../artifacts-join/看/join.js'), HAVE = require('../../artifacts-gl/看/have.js')
const [look = 'star', name = '记录', out, long = '4600'] = process.argv.slice(2), STEP = J.STEP, keep = path.join(out, '../near-' + look + '.json')
;(async () => {
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look, before: HAVE.patch('phone') }); await J.over(T); await T.skip(1)
  await T.pg.evaluate(() => { window.WX.G = window.WX.SITE.app() })   // 真的 globalData
  const book = "(()=>{const s=p.selectComponent&&p.selectComponent('#diceStage');return s&&s.selectComponent('#run-passport')})()"
  await T.pg.evaluate(() => { const g = window.WX, f = g.navigateBack; g.navigateBack = (o) => { f(o); const p = g.PAGES; if (p.length < 2) return; p.pop(); g.SITE.go(/signup/.test(p[p.length - 1].route) ? 'w' : 'p', 900 + p.length); setTimeout(() => { if (o && o.success) o.success({}) }, 0) } })
  if (name === '头一次') {
    const tk = JSON.parse(fs.readFileSync(keep, 'utf8')); await T.pg.evaluate(() => window.WX.PAGES.push({ route: 'pages/index/index', options: {} }))
    await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket'); await T.until("(d.dice||{}).scene==='read'", '结局', 20000); await T.pg.evaluate((t) => { window.WX.G.enterTicket = t }, tk)
    await T.run(1500); await T.page("(p._diceTell('ending-bottom'),1)"); await T.until("d.dice.scene==='ending'", '最后一屏', 9000); await T.run(4500); await T.skip(0); await T.page("(p.selectComponent('#diceStage')._go({ type: 'act', name: 'memento', payload: {} }), 1)")
    for (const s of ['盖章', '回到票夹']) { for (let i = 0; !(await T.pg.evaluate((q) => [...document.querySelectorAll('.rp__btn.is-on')].some((e) => e.innerText.includes(q)), s)); i += 1) { if (i > 300) throw new Error('等不到按钮 ' + s); await T.run(100) } await T.run(200); await T.page(`(${book}.onButton(), 1)`) }
  } else {
    await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket'); await T.until("(d.dice||{}).scene==='read'", '结局', 20000); await T.page("(p._diceTell('ending-bottom'),p._diceGoWallet(),1)")
    await T.until("p.route.startsWith('sub')&&d.walletState==='ready'&&d.glassOn", '票夹', 20000); await T.skip(0); await T.run(1500); await T.start()
    await T.until(`(()=>{const b=${book};return b&&b.data.ready&&d.enterIn&&!d.enterIn.on})()`, '护照', 20000, 100); fs.writeFileSync(keep, JSON.stringify(await T.pg.evaluate(() => window.WX.G.enterTicket)))
    await T.run(1200); if (name === '慢3') await J.cfg(T, { slow: 3000 }); await T.page('(p._diceBack(),1)')
  }
  // BARE=tone 不盖那张图，看垫着的那张；BARE=old 连算好的颜色也不给，就是改前的样子
  for (let t = 0; t <= +long; t += STEP) { if (process.env.BARE) await T.pg.evaluate((o) => { const w = window.WX.G.walletPic; if (w) { w.path = ''; if (o === 'old') delete w.tone } }, process.env.BARE); fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), await T.shot()); await T.run(STEP) }
  const e = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多|clearAnimation|this.animate|Skyline/.test(x)), end = await T.page('[p.route, d.handPic ? "图还盖着" : "", d.glassOn]'); await T.close(); console.log(look, name, end.join(), e.slice(0, 3).join(' / ').slice(0, 400)); process.exit(0)
})().catch((e) => { console.log('台子坏了', look, name, e.message.slice(0, 400)); process.exit(1) })
