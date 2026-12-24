'use strict'
// 答错把心扣没了、恢复球盖在题上时按系统返回：球先不让它自己补完（heal 不回话），看按几下、停在哪。
// ROOT=<检出目录> node review/scripts/19-back-ball-on-quiz.js
const fs = require('node:fs'), path = require('node:path'), X = path.join(path.resolve(process.env.ROOT), 'chengyinhub-xcx')
const { open, sleep } = require(path.join(X, 'tests/playrun/m7-q/kit.js'))
const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const guards = [...src.matchAll(/<cy-back-guard\b([^>]*?)\/>/g)].map((m) => ({ show: /show="\{\{([\s\S]*?)\}\}"/.exec(m[1])[1], back: /bind:back="(\w+)"/.exec(m[1])[1], pri: +(/priority="\{\{(\d+)/.exec(m[1]) || [0, 0])[1], off: /wx:if="\{\{sky\}\}"/.test(m[1]) }))
const soft = (o) => (o && typeof o === 'object' ? new Proxy(o, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : t[k] === undefined ? '' : t[k]) }) : o)
const sys = (w) => { const g = guards.filter((x) => !x.off && !!new Function('d', 'with(d){return (' + x.show + ')}')(soft(w.page.data))).sort((a, b) => b.pri - a.pri)[0]; if (!g) return '没人接'; w.page[g.back](); return g.back }
const state = (w) => w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
const at = (w) => { const s = w.stage.c._s, d = w.page.data; return s.scene + '/' + (s.step || '-') + ' 题' + (w.shell ? '在' : '不在') + ' 球' + (w.stage.c.kids['run-ball'] ? '在' : '不在') + ' 正文' + (d.quiz && d.quiz.veil ? '收着' : '露着') + ' 锁' + !!(d.quiz && d.quiz.lock) + ' playKit=' + d.playKit.show + (d.leavePop.show ? ' 问要不要离开' : '') }
;(async () => {
  let hold = true; const w = await open({ kinds: ['match'], dice: true, rolls: [15] }), send = w.app.sendRequest, held = []
  w.app.sendRequest = (r) => { if (hold && /\/run\/heal$/.test(r.url)) { held.push(r); return } return send.call(w.app, r) }
  await w.opening(); while (state(w).stat.hp > 1) w.call('GET', '/dev/wrong', { topicId: 1, stop: 2, kind: 'image' }); w.page._diceStopped(); await w.until(() => w.run.stat.hp === 1, '剩 1'); await w.start(1)
  w.answer({ pairs: [['b', '3']] }); await w.until(() => w.run.zero.includes('hp'), '扣到零')
  const k = w.shell.kids[Object.keys(w.shell.kids).find((x) => /^q-/.test(x))]; if (k) k.triggerEvent('feel', { name: 'wrong' })
  await w.until(() => w.stage.c.kids['run-ball'], '来球', 9000); await sleep(60); console.log('球来了　　', at(w))
  let bad = 0
  for (let n = 1; n <= 3; n++) { const h = sys(w), t = []; for (const ms of [5, 60, 200]) { await sleep(ms); t.push(at(w)) } console.log('第 ' + n + ' 下返回 ' + h + '\n   ' + t.join('\n   ')); if (w.scene === 'story' && !w.stage.c.kids['run-ball']) { bad = n > 1; break } if (n === 3) bad = 1 }
  console.log(bad ? '坏　一下返回回不到故事' : '好　一下就回故事'); w.close(); process.exit(bad ? 1 : 0)
})().catch((e) => { console.log('坏　' + e.stack.slice(0, 500)); process.exit(1) })
