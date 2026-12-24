'use strict'
// 票夹「查看记录」→ 护照 → 左上返回 → 票夹同一张。用法：ENTER_ART=… ENTER_SITE=… node again.js 外观 走法 输出目录 [in|out]   走法：热 慢3 慢12 断网
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), J = require('./join.js'), HAVE = require('../../artifacts-gl/看/have.js')
const [look = 'star', name = '热', out, part = 'in'] = process.argv.slice(2), C = { 热: {}, 慢3: { slow: 3000 }, 慢5: { slow: 5000 }, 慢12: { slow: 12000 }, 断网: { off: true } }[name], STEP = J.STEP
;(async () => {
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look, before: HAVE.patch('phone') }), eye = await T.pg.context().newPage(), rows = []; await J.over(T); await T.skip(1)
  await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket'); await T.until("(d.dice||{}).scene==='read'", '结局', 20000); await T.page("(p._diceTell('ending-bottom'),p._diceGoWallet(),1)")
  await T.until("p.route.startsWith('sub')&&d.walletState==='ready'&&d.glassOn", '票夹', 20000); await T.skip(0); await T.run(1500); await J.cfg(T, C); if (C.off) await T.pg.evaluate(() => { WX.app = WX.app || {}; })
  const see = "(()=>{const s=p.selectComponent&&p.selectComponent('#diceStage'),b=s&&s.selectComponent&&s.selectComponent('#run-passport');return [p.route.startsWith('sub')?'票夹'+(d.enterDim?'盖图':d.enterWait||'')+((d.ticketList||[])[d.currentSwiperTicket]||{}).wGo:'故事页'+((d.dice||{}).scene||''),d.enterIn&&d.enterIn.on?'盖着'+(d.enterIn.again?'再试':'')+(d.enterIn.flip?'翻':''):'',b?(b.data.ready?'护照好了':'护照在备'):''].join(' ')})()"
  let was = null, t = 0; const shoot = async (ms) => { for (const end = t + ms; t < end; t += STEP) { const at = await T.page(see).catch(() => '换页') || '换页', b = await T.shot(), [max, avg, dev] = await eye.evaluate(J.MEASURE, b.toString('base64')); fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), b); rows.push({ t, at, k: 0, max, avg, dev, same: !!was && was.equals(b) }); was = b; await T.run(STEP) } }
  await T.start()
  if (part === 'in') await shoot(C.slow === 12000 ? 14000 : C.off ? 12000 : C.slow === 5000 ? 9600 : C.slow ? 11000 : 5000)
  else { await T.until("(()=>{const s=p.selectComponent('#diceStage'),b=s&&s.selectComponent('#run-passport');return b&&b.data.ready&&d.enterIn&&!d.enterIn.on})()", '护照', 20000); await T.run(1200); await shoot(STEP * 2); await T.page('(p._diceBack(),1)'); await shoot(4500) }
  const g = await T.gone(), j = J.judge({ rows }), e = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多|clearAnimation|this.animate/.test(x)); await T.close()
  console.log(look, name, part, '｜', j.seg.map((s) => s.join(' ')).join(' | '), '｜停住', j.still.map((s) => s.join('-')).join('，') || '没有', '｜空', j.empty.length ? j.empty.length + '格 ' + j.empty[0] : '没有', '｜', g.slice(-1).map((x) => x.kind + x.url).join(), e[0] ? e[0].slice(0, 300) : ''); process.exit(0)
})().catch((e) => { console.log('台子坏了', look, name, part, e.message.slice(0, 300)); process.exit(1) })
