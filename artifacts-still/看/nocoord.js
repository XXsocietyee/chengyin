'use strict'
// 一个坐标都没有的路线：结局 → 护照（没有路线图）。改自 artifacts-join/看/home.js，只把站点的坐标拿掉。用法：node nocoord.js 外观 热 输出目录 take
// 用法：ENTER_ART=… ENTER_SITE=… node home.js 外观 走法 输出目录 [段]   段：take 点收下前后；map 路线图到护照；shut 护照合上到票夹；back 骰子屏上点返回回票夹
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('../../artifacts-gl/看/have.js'), J = require('../../artifacts-join/看/join.js')
const [look = 'star', name = '热', out, part = 'shut'] = process.argv.slice(2), STEP = J.STEP
const CASES = { 热: {}, 慢3: { slow: 3000 }, 慢12: { slow: 12000 }, 断网: { off: true } }
const SEE = "[p.route.startsWith('sub') ? '票夹' + (d.walletState === 'ready' ? (d.ticketList[d.currentSwiperTicket] || {}).wTitle + ' ' + (d.ticketList[d.currentSwiperTicket] || {}).wGo + (d.glassOn ? '' : ' 垫着') : d.walletState) : (d.dice || {}).scene || d.order || '骨架', d.enterIn && d.enterIn.on ? 1 : 0]"
;(async () => {
  if (out) fs.mkdirSync(out, { recursive: true })
  const C = CASES[name], T = await L.open({ look, before: HAVE.patch('phone') }), eye = await T.pg.context().newPage(), rows = []; let was = null, t = 0
  // 台子的 navigateBack 只记一笔；这里真的退回去：票夹还在下面，重新露出来
  await T.pg.evaluate(() => { const g = window.WX, f = g.navigateBack; g.navigateBack = (o) => { f(o); const p = g.PAGES; if (p.length < 2) return; p.pop(); g.SITE.go(/signup/.test(p[p.length - 1].route) ? 'w' : 'p', 900 + p.length); setTimeout(() => { if (o && o.success) o.success({}) }, 0) } })
  const stage = (code) => T.page(`(() => { const s = p.selectComponent('#diceStage'); return ${code} })()`), shoot = async (ms, end) => { for (const to = t + ms; t < to; t += STEP) { const s = await T.page(SEE).catch(() => null) || ['没页面', 0], b = await T.shot(), [max, avg, dev] = await eye.evaluate(J.MEASURE, b.toString('base64')); if (out) fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), b); rows.push({ t, at: s[0], k: 0, max, avg, dev, same: !!was && was.equals(b) }); was = b; if (end && await end()) return; await T.run(STEP) } }
  if (part === 'back') {
    await J.played(T).catch(() => {}); await T.go('/subpackageMember/signup/index'); await T.until("d.walletState === 'ready' && d.glassOn", '票夹', 20000); await T.skip(1); await T.start(); await T.until("p.route.startsWith('pages') && ['read', 'dice'].includes(d.order) && !(d.enterIn && d.enterIn.on)", '进了故事', 20000); await T.run(2500); await T.skip(0); await J.cfg(T, C)
    await shoot(STEP * 3); await T.page('(p.goBackDetail(), 1)'); await shoot(Math.min(6000, 1500 + (C.slow || 0)))
  } else {
    await J.over(T); await T.pg.evaluate(() => { const f = window.CALL; window.CALL = async (r) => { const x = await f(r); if (r.url === '/api/play/nodes') x.data.nodes.forEach((n) => { delete n.latitude; delete n.longitude }); return x }; window.WX.PAGES.push({ route: 'pages/index/index', options: {} }) }); await T.skip(+process.env.SKIP || 0); await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket')
    await T.until("(d.dice || {}).scene === 'read'", '讲结局', 20000); await T.run(1500); await T.page("(p._diceTell('ending-bottom'), 1)"); await T.until("d.dice.scene === 'ending'", '最后一屏', 9000); await T.run(4500)
    if (part === 'take') { await T.skip(0); await shoot(STEP * 5) }
    await J.cfg(T, C); await stage("(s._go({ type: 'act', name: 'memento', payload: {} }), 1)"); if (part === 'take') await shoot(2600); else {
      if (part === 'map') { await T.run(STEP); for (let i = 0; i < 300 && await T.page("d.dice.scene !== 'passport'"); i += 1) await T.run(50); await T.skip(0); await shoot(2400) }
      else {
        const btn = (s) => `[...document.querySelectorAll('.rp__btn.is-on')].some((e) => e.innerText.includes('${s}'))`, press = async (s) => { for (let i = 0; !(await T.pg.evaluate(btn(s))); i += 1) { if (i > 500) throw new Error('等不到按钮 ' + s); await T.run(50) } await T.run(200); await stage("(s.selectComponent('#run-passport').onButton(), 1)") }
        await press('盖章'); await press('回到票夹'); for (let i = 0; i < 400 && !(await T.page('!!p._diceHome || (window.HOP = 0)')) && i < Number(process.env.LEAD || 1200) / 50; i += 1) await T.run(50); await T.skip(0); await shoot(3600 + Math.min(4000, C.slow || 0))
      }
    }
  }
  const e = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多|clearAnimation/.test(x)), g = await T.gone(); await T.close()
  const j = J.judge({ rows }); if (out) fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify({ look, name, part, rows, ...j }))
  console.log(look, part, name, '｜', j.seg.map((s) => s.join(' ')).join(' | '), '｜停住', j.still.map((s) => s.join('-')).join('，') || '没有', '｜空', j.empty.length ? j.empty.length + '格 ' + j.empty[0] : '没有', '｜换页', g.slice(-1).map((x) => x.kind + x.url).join(), e.slice(0, 2).join(' / ').slice(0, 300)); process.exit(0)
})().catch((e) => { console.log('台子坏了', look, name, part, e.message.slice(0, 500)); process.exit(1) })
