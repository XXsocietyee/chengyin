'use strict'
// 真钟、处理器放慢 6 倍，从按下起连着截：看有没有空格、露没露加载页。软件显卡画得慢，格子疏，毫秒不当手机的数。
// 用法：ENTER_ART=… ENTER_SITE=… node slow6.js 外观 热|继续 输出目录
const fs = require('fs'), path = require('path'), L = require('../../artifacts-enter/all/看/lib.js'), HAVE = require('../../artifacts-gl/看/have.js'), J = require('./join.js')
const [look = 'star', name = '热', out] = process.argv.slice(2), LIVE = /const LIVE = `([\s\S]*?)`\n/.exec(fs.readFileSync(path.join(__dirname, '../../artifacts-gl/看/live.js'), 'utf8'))[1]
;(async () => {
  const S = L.site(), was = S.html; S.html = was.replace('window.makeVTime = function makeVTime(takeOver) {', () => LIVE.replace(/\n/g, ' ') + ';window.oldVTime = function makeVTime(takeOver) {'); if (S.html === was) throw new Error('没换上真钟')
  fs.mkdirSync(out, { recursive: true }); const T = await L.open({ look, before: HAVE.patch('phone') }), eye = await T.pg.context().newPage(), cdp = await T.pg.context().newCDPSession(T.pg), rows = []
  if (name === '继续') await J.played(T)
  await T.go('/subpackageMember/signup/index'); for (let i = 0; !(await T.page(name === '继续' ? 'd.glassOn' : 'p._enter && p._enter.ready')); i += 1) { if (i > 300) throw new Error('票夹没备好'); await T.run(100) }
  await T.run(600); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 }); const t0 = Date.now(); await T.start()
  for (let end = 0; Date.now() - t0 < 40000 && end < 4;) { const t = Date.now() - t0, s = await T.page(J.SEE).catch(() => null) || ['换页中', 0], b = await T.shot(), [max, avg, dev] = await eye.evaluate(J.MEASURE, b.toString('base64')); fs.writeFileSync(path.join(out, String(t).padStart(5, '0') + '.png'), b); rows.push({ t, at: s[0], k: s[1], max, avg, dev }); if (/^(骰子open|read正文)/.test(s[0])) end += 1 }
  const seg = []; rows.forEach((r) => { const z = seg[seg.length - 1]; if (z && z[0] === r.at) z[2] = r.t; else seg.push([r.at, r.t, r.t]) })
  const bad = rows.filter((r) => (r.max < 12 || r.avg < 0.6 || r.dev < 0.8) && !(look === 'star' && r.k >= 3300 && r.k <= 3450)); console.log(look, name, '放慢 6 倍', rows.length + '格', seg.map((s) => s.join(' ')).join(' | '), '空', bad.map((r) => r.t + r.at).join() || '没有', T.errors[0] || ''); await T.close(); process.exit(0)
})().catch((e) => { console.log('台子坏了', e.message.slice(0, 400)); process.exit(1) })
