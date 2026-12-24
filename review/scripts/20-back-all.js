'use strict'
// 掷骰那几屏一屏一屏按系统返回（#753）：到没到故事、问没问离开、会不会自己又弹出来、再点能不能接着做。ROOT=<检出目录> node review/scripts/20-back-all.js
const fs = require('node:fs'), path = require('node:path'), L = require('./lib.js'), { X, open, opening, act, sleep, must, run, end, walk, roll, D } = L
const src = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
const guards = [...src.matchAll(/<cy-back-guard\b([^>]*?)\/>/g)].map((m) => ({ show: /show="\{\{([\s\S]*?)\}\}"/.exec(m[1])[1], back: /bind:back="(\w+)"/.exec(m[1])[1], pri: +(/priority="\{\{(\d+)/.exec(m[1]) || [0, 0])[1], off: /wx:if="\{\{sky\}\}"/.test(m[1]) }))
const soft = (o) => (o && typeof o === 'object' ? new Proxy(o, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : t[k] === undefined ? '' : t[k]) }) : o)
const sys = (w) => { const g = guards.filter((x) => !x.off && !!new Function('d', 'with(d){return (' + x.show + ')}')(soft(w.page.data))).sort((a, b) => b.pri - a.pri)[0]; must(g, '没人接返回'); w.page[g.back](); return g.back }
const asked = (w) => !!w.page.data.leavePop.show
/** 按一下返回，等它落稳，再等 6 秒（页面里的）、再重读两次，看会不会自己又打开 */
async function back(w, home = ['story']) {
  const n = w.page.data.chapterParas.length, from = w.scene, h = sys(w); must(!asked(w), from + ' 按返回问了要不要离开（' + h + '）')
  await w.until(() => home.includes(w.scene), from + ' 按返回以后回到 ' + home, 3000)
  await sleep(300); w.page._diceStopped(); await sleep(150); w.page.loadData(); await sleep(250)
  must(home.includes(w.scene), '回来以后自己又打开了 ' + w.scene); must(!asked(w), '弹了离开'); must(w.page.data.chapterParas.length >= n, '正文少了')
  must(D(w).lock === false && !D(w).veil, '故事锁着：lock=' + D(w).lock + ' veil=' + D(w).veil)
  return h
}
const again = async (w) => { sys(w); await sleep(30); must(asked(w), '在故事里再按，没有问要不要离开'); w.page.closeLeaveConfirm(); await sleep(400) }
const P = (o) => open(Object.assign({ rolls: [15, 19, 18] }, o))
const zero = (box) => ({ patch: (r) => { if (box.on && r.stat && r.phase === 'PLAY') { r.zero = ['hp']; r.stat.hp = 0 } } })
const T = (name, o, fn) => run(name, async () => { const w = await P(o); try { return await fn(w) } finally { w.close() } })

for (const rm of [false, true]) {
  const N = rm ? '减弱动态 ' : '', S = rm ? { store: { play_reduced_motion: true } } : {}
  T(N + '开局', S, async (w) => { let left = 0; w.page.goBackDetail = () => { left += 1 }; await w.enter(); await w.until(() => w.scene === 'open', '开局'); sys(w); await sleep(60); must(left === 1 && !asked(w), '离开 ' + left + ' 次'); must(!w.page.data.chapterParas.length, '正文露了'); return '还没有故事，直接离开' })
  T(N + '分点', S, async (w) => { let left = 0; w.page.goBackDetail = () => { left += 1 }; await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '掷'); await w.tap('run-duel'); await w.tap('run-open'); await w.until(() => w.scene === 'points', '分点'); sys(w); await sleep(60); must(left === 1, '离开 ' + left + ' 次'); return '直接离开' })
  T(N + '路上掷骰，没掷', S, async (w) => { await opening(w); await walk(w, 3); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.scene === 'duel', '掷骰'); await sleep(120); const h = await back(w); must(D(w).mid && D(w).mid.d.state === 'idle', '骰子 ' + JSON.stringify(D(w).mid && D(w).mid.d.state)); await again(w); await roll(w, 'mid'); must(w.run.mid.final, '没掷成'); return h })
  T(N + '路上掷骰，刚扔出去就按', S, async (w) => { await opening(w); await walk(w, 3); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.stage.c.kids['run-duel'], '掷骰'); await sleep(120); w.stage.c.kids['run-duel'].onCast(); const h = await back(w); await sleep(200); const d = D(w).mid && D(w).mid.d.state; if (!w.run.mid) await roll(w, 'mid'); must(w.run.mid, '没掷成'); return h + '，骰子那块 ' + d + '，掷了 ' + w.posts.filter((x) => x === 'roll').length + ' 次' })
  T(N + '路上掷骰，问要不要重掷时按', Object.assign({ rolls: [15, 6, 18] }, S), async (w) => { await opening(w); await walk(w, 3); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.stage.c.kids['run-duel'], '掷骰'); await sleep(120); w.stage.c.kids['run-duel'].onCast(); await w.until(() => w.stage.c.kids['run-duel'] && w.stage.c.kids['run-duel'].data.ask, '问重掷 ' + JSON.stringify(w.run.mid), 9000); const h = await back(w); must(!w.run.mid.final, '自己认了'); must(D(w).mid.d.state === 'idle', '那颗 ' + D(w).mid.d.state); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.stage.c.kids['run-duel'] && w.stage.c.kids['run-duel'].data.ask, '再点接着问', 9000); await sleep(40); w.stage.c.kids['run-duel'].onAccept(); await w.until(() => w.run.mid.final, '认了'); return h })
  const z = { on: false }
  T(N + '恢复球', Object.assign({}, S, zero(z)), async (w) => { z.on = false; await opening(w); await walk(w, 1); z.on = true; w.page._diceStopped(); await w.until(() => w.scene === 'ball', '恢复球', 6000); const h = await back(w); await again(w); z.on = true; await w.stop(); await w.until(() => w.scene === 'ball', '走完下一站再来', 6000); await back(w); return h + '；下一站以后又来一次，还能退' })
  T(N + '支线的题', S, async (w) => { await opening(w); await walk(w, 3); await roll(w, 'mid'); await sleep(80); const go = () => act(w, 'open-question', { where: 'side' }); go(); await w.until(() => w.scene === 'quiz' && w.stage.c.kids['q-shell'], '支线题'); await sleep(200); const h = await back(w); await again(w); go(); await w.until(() => w.scene === 'quiz' && w.stage.c.kids['q-shell'], '再点打开'); return h })
  T(N + '宠物', S, async (w) => { await opening(w); await walk(w, 1); await w.until(() => w.stage.c.data.d['run-pet'], '宠物'); const go = () => w.stage.c._page ? 0 : 0; w.page._diceTell('pet-open'); await w.until(() => w.scene === 'pet', '宠物模式'); await sleep(200); const h = await back(w); await again(w); w.page._diceTell('pet-open'); await w.until(() => w.scene === 'pet', '再进'); return h })
  T(N + '结尾掷骰，没掷', Object.assign({ ending: L.ENDING }, S), async (w) => { await opening(w); await walk(w, 3); await roll(w, 'mid'); for (let i = 0; i < 9 && w.done.size < 8; i++) await walk(w, w.done.size + 1); await w.until(() => D(w).end && D(w).end.state === 'idle', '结尾骰子'); act(w, 'open-roll', { kind: 'end', from: null }); await w.until(() => w.scene === 'duel', '掷'); await sleep(120); const h = await back(w); await again(w); await roll(w, 'end'); return h })
  T(N + '结尾最后一屏、纪念卡', Object.assign({ ending: L.ENDING }, S), async (w) => { await opening(w); await walk(w, 3); await roll(w, 'mid'); for (let i = 0; i < 9 && w.done.size < 8; i++) await walk(w, w.done.size + 1); await w.until(() => D(w).end && D(w).end.state === 'idle', '结尾骰子'); await roll(w, 'end'); await L.toCard(w); await sleep(100); const h = await back(w, ['read', 'story', 'off']); must(!w.page.data.showFinish, '开了通关'); await again(w); return h + ' → ' + w.scene })
}
end()
