'use strict'
// 分完点那张路线地图露出来那一下「起点」和「跳过」叠不叠。用法：ENTER_ART=… ENTER_SITE=… node skip.js 外观 宽 高 输出目录
// 每 40 毫秒一格，从地图露出来起：两个框叠没叠、「跳过」的透明度。
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('../../artifacts-gl/看/have.js'), J = require('../../artifacts-join/看/join.js')
const [look = 'star', w = '390', h = '844', out] = process.argv.slice(2)
;(async () => {
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look, w: +w, h: +h, before: HAVE.patch('phone') })
  T.say('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  await T.pg.evaluate(() => { const f = window.CALL; window.CALL = async (r) => { const x = await f(r); if (r.url === '/api/play/nodes') x.data.nodes.forEach((n, i) => { n.latitude = 0.001 + i * 0.0009; n.longitude = 0.001 + (i % 3) * 0.0011 }); return x }; window.WX.PAGES.push({ route: 'pages/index/index', options: {} }) })
  await T.skip(1); await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket'); await T.until("(d.dice || {}).scene === 'points'", '分点', 20000); await T.run(5000)
  const ok = await T.page("(() => { const c = p.selectComponent('#diceStage').selectComponent('#run-points'); c.onHurry(); return !!c._flow })()"); if (!ok) throw new Error('分点没开'); await T.run(1200); await T.page("(p.selectComponent('#diceStage').selectComponent('#run-points').onGo(), 1)")
  const look1 = () => T.pg.evaluate(() => { const b = document.querySelector('.fv__skip'), a = document.querySelector('.m3start .m3lab'); if (!b || !a) return null; const r = a.getBoundingClientRect(), s = b.getBoundingClientRect(); return { op: +getComputedStyle(b).opacity, hit: r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top, at: [s.left, s.top, s.width, s.height].map(Math.round).join() } })
  for (let i = 0; !(await T.page('!!(d.routeFly || {}).show') && await look1()); i += 1) { if (i > 600) throw new Error('没等到路线图'); await T.run(20) }   // 分点那会儿就备在底下了，露出来才算
  const rows = []; for (let t = 0; t <= 1000; t += 40) { const q = await look1(); if (q) rows.push({ t, ...q }); fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), await T.shot()); await T.run(40) }
  await T.close()
  const seen = rows.filter((r) => r.hit && r.op > .05)
  console.log(look, w, '框叠着', rows.filter((r) => r.hit).map((r) => r.t).join() || '没有', '｜叠着又看得见', seen.map((r) => r.t + ':' + r.op.toFixed(2)).join() || '没有', '｜位置', [...new Set(rows.map((r) => r.at))].join(' '), '｜透明度', rows.map((r) => r.t + ':' + r.op.toFixed(1)).join(' ')); process.exit(0)
})().catch((e) => { console.log('台子坏了', look, w, e.message.slice(0, 500)); process.exit(1) })
