'use strict'
// 第 2 条：骰子分包没下到，只按故事流里的文字按钮，从开局走到结局。ROOT 要是带了 #634 的检出
const { open, walk, run, end, must, sleep, D, ENDING } = require('./lib.js')
const dead = () => { const p = Promise.reject(new Error('分包没下来')); p.catch(() => {}); return p }
const list = (w) => D(w).plain || [], btns = (w) => [].concat(...list(w).map((b, bi) => (b.btns || []).map((o, oi) => ({ t: o.t, bi, oi, b })))), names = (w) => btns(w).map((b) => b.t)
const state = (w) => w.call('GET', '/api/play/check/run/state', { topicId: 1 }).data
const paras = (w) => w.page.data.chapterParas.map((p) => String(p.text || '').replace(/[\u2060\u200b\u00a0]/g, ''))
async function press(w, t, n = 1) {
  await w.until(() => names(w).includes(t) && !D(w).wait, '按钮「' + t + '」，现在有 ' + names(w)); const b = btns(w).find((x) => x.t === t)
  for (let i = 0; i < n; i++) w.page.onPlainTap({ currentTarget: { dataset: { b: b.bi, i: b.oi } } })
  await sleep(12); await w.until(() => !D(w).on || !D(w).wait, '按完「' + t + '」')
}
async function enter(w) { await w.enter(); await w.until(() => (w.page.data.chapter.ending && paras(w).length) || state(w).stat || D(w).lost || names(w).length || !D(w).on, '提示条'); await sleep(250); must(D(w).on, '骰子整个关了，回到老样子（第一站会被 DR_NEED_UPDATE 拦住）'); if (w.page.data.order === undefined) must(w.page.data.chapterParas.length, '正文没给'); if (w.page.data.chapter.ending) return; if (!names(w).length && D(w).lost) w.page.onDiceAgain(); await w.until(() => names(w).length || state(w).stat, '按钮路'); await sleep(40) }
async function go(w, o = {}) {
  const n = o.twice ? 2 : 1, seen = []
  for (let i = 0; i < 60; i++) {
    const s = state(w), t = names(w)
    if (w.page.data.chapter.ending || s.phase === 'DONE') break
    if (o.skipMid && s.canRoll === 'mid' && w.done.size < 8) { must(t.includes('掷'), '第 ' + w.done.size + ' 站后没有「掷」'); await walk0(w); continue }
    const side = list(w).find((b) => b.k === 'side'); if (side && side.btns.length) { await press(w, side.btns[0].t, n); seen.push('支线'); continue }
    const b = ['掷', '就这样分', '恢复', '认了'].find((x) => t.includes(x)); if (b) { await press(w, b, n); seen.push(b + (b === '掷' && (s.canRoll || s.phase === 'START') ? '(' + (s.canRoll || 'start') + ')' : '')); if (o.after) await o.after(w, seen); if (o.stopAt && o.stopAt(w)) return seen; continue }
    if (w.done.size >= 8) { await sleep(40); if (!names(w).length && i > 50) throw new Error('走完了没有按钮；' + seen.join('→') + ' ' + JSON.stringify(s.canRoll)); continue }
    await walk0(w); if (o.stopAt && o.stopAt(w)) return seen
  }
  await w.until(() => w.page.data.chapter.ending && paras(w).length, '结局，走过 ' + seen.join('→')); await sleep(40)
  const s = state(w), text = paras(w); s.ending.lines.forEach((l) => must(text.includes(l), '结局少了「' + l + '」')); if (!s.ending.replace && !o.noTale) must(text.includes('故事讲完了。'), '作者原来的结局没讲：' + text.join('|'))
  w.page.onStoryDone(); await w.until(() => w.page.data.showFinish || w.page.finishes, '通关面板'); return seen.concat('结局', '通关')
}
async function walk0(w) { await w.stop(); await sleep(30) }
const base = { ending: ENDING }, P = (o) => open(Object.assign({ pack: dead() }, base, o)), again = (w, o) => { w.close(); return P(Object.assign({ user: w.user, done: w.done, patch: w.o.patch }, o)) }
const T = (name, o, g) => run(name, async () => { const w = await P(o); try { await enter(w); return (await go(w, g)).join(' → ') } finally { w.close() } })
T('全赢', { rolls: [15, 19, 18] }); T('全输', { rolls: [2, 6, 6] }); T('每一下都连点两次', { rolls: [15, 19, 18] }, { twice: true })
T('路上那颗一直不点，走完再掷', { rolls: [15, 19, 18] }, { skipMid: true })
run('连点两次：服务器只收到一次', async () => { const w = await P({ rolls: [15, 19, 18] }); try { await enter(w); await go(w, { twice: true }); must(w.posts.filter((x) => x !== 'heal').join() === 'start,points,roll,side,roll', w.posts.join()); return w.posts.join() } finally { w.close() } })
run('每按一下就退出重进', async () => {
  let w = await P({ rolls: [15, 19, 18] }); const log = []; try { await enter(w); let g = 0
    while (g++ < 30) { const v = state(w).stateVersion; const s = await go(w, { stopAt: (x) => state(x).stateVersion > v }); log.push(s[s.length - 1] || w.done.size + '站'); if (s.includes('通关')) break; w = await again(w); await enter(w) }
    must(log.includes('通关'), log.join('→')); return '重进 ' + (g - 1) + ' 次，走到通关' } finally { w.close() }
})
run('每一下先断网按一次，再连上按', async () => {
  let off = false; const w = await P({ rolls: [15, 19, 18], net: () => off }); try { await enter(w); const was = w.page.onPlainTap
    w.page.onPlainTap = function (e) { off = true; was.call(w.page, e); return sleep(5).then(() => { off = false }) }
    const s = []; for (let i = 0; i < 6; i++) { const t = names(w); if (!t.includes('掷')) break; await press(w, '掷'); await sleep(60); s.push(names(w).join()) }
    must(!state(w).start, '断网还掷出来了'); w.page.onPlainTap = was; return '断网按 ' + s.length + ' 次按钮都还在 → ' + (await go(w)).join(' → ') } finally { w.close() }
})
run('补掷（隔一章）赢了：支线看得到吗', async () => {
  const w = await P({ rolls: [15, 19, 18] }); try { await enter(w); await press(w, '掷'); await press(w, '就这样分'); while (w.done.size < 5) await walk0(w); await press(w, '掷'); await sleep(60); must(state(w).mid.ok, '没赢'); must(list(w).some((b) => b.k === 'side'), '赢了，支线和点数都不出来：' + JSON.stringify(list(w).map((b) => b.k))); return '有支线' } finally { w.close() }
})
run('按钮路：结局正文没拿到（断网一次）', async () => {
  let off = false, box = 0; const w = await P({ rolls: [15, 19, 18], netAll: (r) => off && r.url === '/api/play/journey/ending' }); try { wx.showModal = (o) => { box += 1; off = false; o.success({ confirm: true }) }; await enter(w); off = true; const s = await go(w, { noTale: true, after: null }); void s; const t = paras(w); must(t.includes('故事讲完了。') || box, '作者写的结局没讲、也没问要不要再试：' + t.join('|')); return '问过 ' + box + ' 次' } finally { w.close() }
})
run('走到一半分包回来：换回真画面，走到纪念卡', async () => {
  const L = require('./lib.js'), w = await P({ rolls: [15, 19, 18] }); try { await enter(w); await press(w, '掷'); await press(w, '就这样分'); while (state(w).canRoll !== 'mid') await walk0(w); global.__pack = undefined; w.page.onDiceAgain(); await w.until(() => w.scene === 'story', '真画面'); await sleep(80); return (await L.finish(w)).join(' → ') + ' → card' } finally { w.close() }
})
run('分包先到一半卡住（一直没回音）', async () => { const w = await P({ pack: new Promise(() => {}), rolls: [15, 19, 18] }); try { await w.enter(); await w.until(() => D(w).lost, '提示条'); w.page.onDiceAgain(); await w.until(() => names(w).includes('掷'), '按钮路'); return (await go(w)).join(' → ') } finally { w.close() } })
run('没理提示条，直接去做第一站', async () => { const w = await P({ rolls: [15, 19, 18] }); try { await w.enter(); await w.until(() => D(w).lost, '提示条'); if (w.page.data.order === undefined) must(w.page.data.chapterParas.length, '没正文'); else { must(!w.page.data.chapterParas.length, '没掷就露正文'); return '新次序：没掷完正文不露，绕不过去' } w.page._diceStopped(); await w.until(() => names(w).includes('掷'), '按钮'); return (await go(w)).join(' → ') } finally { w.close() } })
run('分包到了但画面起不来（一启动就抛错）', async () => {
  const path = require('node:path'), L = require('./lib.js'), f = path.join(L.X, 'pages/playrun/entry.js'); const w = await open(Object.assign({ rolls: [15, 19, 18] }, base)); const kit = require(f), was = kit.createHost; kit.createHost = () => { throw new Error('画布起不来') }
  try { await enter(w); must(D(w).lost, '没出提示条'); return (await go(w)).join(' → ') } finally { kit.createHost = was; w.close() }
})
end()
