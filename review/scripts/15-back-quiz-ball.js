'use strict'
// 恢复球、支线题、主线题按系统返回：不用带宠物那一条，story-real 上也能跑。ROOT=<检出目录> node review/scripts/15-back-quiz-ball.js
const fs = require('node:fs'), path = require('node:path'), L = require('./lib.js'), { X, open, opening, act, sleep, must, run, end } = L
const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const guards = [...src.matchAll(/<cy-back-guard\b([^>]*?)\/>/g)].map((m) => ({ show: /show="\{\{([\s\S]*?)\}\}"/.exec(m[1])[1], back: /bind:back="(\w+)"/.exec(m[1])[1], pri: +(/priority="\{\{(\d+)/.exec(m[1]) || [0, 0])[1], off: /wx:if="\{\{sky\}\}"/.test(m[1]) }))
const soft = (o) => (o && typeof o === 'object' ? new Proxy(o, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : t[k] === undefined ? '' : t[k]) }) : o)
const sys = (w) => { const g = guards.filter((x) => !x.off && !!new Function('d', 'with(d){return (' + x.show + ')}')(soft(w.page.data))).sort((a, b) => b.pri - a.pri)[0]; if (!g) return '没人接'; w.page[g.back](); return g.back }
const S = (w) => w.scene + (w.page.data.leavePop.show ? '+问要不要离开' : '')
const check = async (w) => { const h = sys(w); await sleep(80); const s = h + ' → ' + S(w); w.close(); must(!/离开/.test(s) && /→ story/.test(s), s); return s }
run('恢复球', async () => { const w = await open({ rolls: [15], patch: (r) => { if (r.stat && r.phase === 'PLAY') { r.zero = ['hp']; r.stat.hp = 0 } } }); await opening(w).catch(() => {}); await w.until(() => w.scene === 'ball', '恢复球', 6000); return check(w) })
run('支线的题', async () => { const w = await open({ rolls: [15, 19, 18] }); await opening(w); await L.walk(w, 3); await L.roll(w, 'mid'); await sleep(80); act(w, 'open-question', { where: 'side' }); await w.until(() => w.scene === 'quiz' && w.stage.c.kids['q-shell'], '支线题'); await sleep(200); return check(w) })
run('主线的题', async () => { const w = await require(path.join(X, 'tests/playrun/m7-q/kit.js')).open({ kinds: ['choice'], dice: true, rolls: [15] }); await w.opening(); await w.start(1); return check(w) })
end()
