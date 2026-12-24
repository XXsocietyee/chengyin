'use strict'
// 分完点 → 路线地图 → 章节门 → 第一章。用法：node chap.js 外观 走法 输出目录 [从几毫秒-到几毫秒]，从按下「定了」算起
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('../../artifacts-gl/看/have.js'), J = require('./join.js')
const [look = 'star', name = '热', out, part = '0-6000'] = process.argv.slice(2), STEP = J.STEP, [from, to] = part.split('-').map(Number), C = { 热: {}, 慢3: { slow: 3000 }, 断网: { off: true } }[name]
;(async () => {
  if (out) fs.mkdirSync(out, { recursive: true })
  const T = await L.open({ look, before: HAVE.patch('phone') }), eye = await T.pg.context().newPage(), rows = []; let was = null
  T.say('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  await T.pg.evaluate(() => { const f = window.CALL; window.CALL = async (r) => { const x = await f(r); if (r.url === '/api/play/nodes') x.data.nodes.forEach((n, i) => { n.latitude = 0.001 + i * 0.0009; n.longitude = 0.001 + (i % 3) * 0.0011 }); return x }; window.WX.PAGES.push({ route: 'pages/index/index', options: {} }) })
  await T.skip(1); await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket'); await T.until("(d.dice || {}).scene === 'points'", '分点', 20000); await T.run(5000); await J.cfg(T, C)
  const ok = await T.page("(() => { const c = p.selectComponent('#diceStage').selectComponent('#run-points'); c.onHurry(); return !!c._flow })()"); if (!ok) throw new Error('分点没开'); await T.run(1200); await T.page("(p.selectComponent('#diceStage').selectComponent('#run-points').onGo(), 1)")
  const SEE = "[(d.order === 'dice' ? '骰子' + d.dice.scene : d.order) + ((d.routeFly || {}).show ? '地图' : '') + ((d.chapterGate || {}).show ? '章节门' : '') + (d.dice.scene === 'points' ? '+分点' : ''), 0]"
  // 地图走完、那张卡停稳以后按「进入第一章」
  let pressed = false; const enter = () => T.pg.evaluate(() => { const e = [...document.querySelectorAll('*')].filter((x) => x.offsetWidth && !x.children.length && /^进入第一章$/.test((x.textContent || '').trim())).pop(); if (!e) return false; e.setAttribute('data-hit', '1'); return true })
  for (let t = 0; t <= to; t += STEP) { await T.skip(t < from - STEP); if (t) await T.run(STEP); if (!pressed && t >= 9000 && await enter()) { pressed = true; await T.pg.evaluate(() => window.SHOT.live.step({ tap: '[data-hit]' })) } if (t < from) continue; const s = await T.page(SEE), b = await T.shot(), [max, avg, dev] = await eye.evaluate(J.MEASURE, b.toString('base64')); if (out) fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), b); rows.push({ t, at: s[0], k: 0, max, avg, dev, same: !!was && was.equals(b) }); was = b }
  const e = T.errors.concat((await T.report()).errors).filter((x) => !/微信单边最多|clearAnimation|this.animate/.test(x)), j = J.judge({ rows }); await T.close()
  console.log(look, '第一章', name, '｜', j.seg.map((s) => s.join(' ')).join(' | '), '｜停住', j.still.map((s) => s.join('-')).join('，') || '没有', '｜空', j.empty.length ? j.empty.length + '格 ' + j.empty[0] + '…' + j.empty[j.empty.length - 1] : '没有', e.slice(0, 2).join(' / ').slice(0, 300)); process.exit(0)
})().catch((e) => { console.log('台子坏了', look, name, e.message.slice(0, 500)); process.exit(1) })
