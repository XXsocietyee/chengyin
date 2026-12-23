'use strict'
// 第 1 条：路上那颗骰子没点就往前走
const { open, opening, walk, roll, finish, again, mid, run, end, must, act, sleep, D, ENDING } = require('./lib.js')
const P = {
  '没写放哪': null,
  '写了本章的一段': (r) => { r.place.afterKey = 't3' },
  '写了那一段但被删了': (r) => { r.place.afterKey = 'zz' },
  '写在下一章开头': (r) => { r.place.afterChapter = '703'; r.place.afterKey = 'o2' },
  '写在下一章、那一段被删了': (r) => { r.place.afterChapter = '703'; r.place.afterKey = 'zz' },
  '写在下一章、没写哪一段': (r) => { r.place.afterChapter = '703' },
  '写在前一章': (r) => { r.place.afterChapter = '701'; r.place.afterKey = 't2' },
  '放在一章最后一站后面': (r) => { r.place.afterStop = 4; if (r.canRoll === 'mid' && r.answers.length < 4) r.canRoll = null },
}
const side = (w) => (D(w).side ? '支线「' + D(w).side.d.title + '」' + D(w).side.d.state : '支线没有')
for (const [name, patch] of Object.entries(P)) {
  for (const n of [6, 8]) run(name + '：没点，走到做完 ' + n + ' 站再掷，走到纪念卡', async () => {
    const w = await open({ rolls: [15, 19, 18], patch, ending: ENDING }); try {
      await opening(w); const log = []; for (let i = 3; i <= n; i++) { await walk(w, i); log.push(i + '站 ' + (w.run.canRoll || '-') + ' ' + mid(w)) }
      must(D(w).mid, log.join('；') + ' ← 骰子没了'); await roll(w, 'mid'); await sleep(60)
      const after = '掷完 ' + mid(w) + '，赢=' + w.run.mid.ok + '，' + side(w); const s = await finish(w); return log.join('；') + '；' + after + '；' + s.join(' → ') + ' → card'
    } finally { w.close() }
  })
}
run('补掷赢了：结果和支线看得到、做得了', async () => {
  const w = await open({ rolls: [15, 19, 18] }); try { await opening(w); await walk(w, 5); await roll(w, 'mid'); await sleep(80); must(w.run.mid.ok && w.run.side, '没赢'); must(D(w).mid, '掷完骰子和点数从画面上消失；' + side(w) + '，服务器给的支线「' + w.run.side.title + '」没地方点（第 ' + w.page.data.chapter.id + ' 章）'); must(D(w).side, '支线没有'); return mid(w) + ' ' + side(w) } finally { w.close() }
})
run('补掷输了：看得到结果和错过的那句', async () => {
  const w = await open({ rolls: [15, 6, 18] }); try { await opening(w); await walk(w, 5); await roll(w, 'mid'); await sleep(80); must(D(w).mid, '掷完骰子、点数、错过的那句都不在画面上'); return mid(w) + ' ' + D(w).mid.d.miss } finally { w.close() }
})
run('作者写的那一段被删了，当场掷赢：支线还在', async () => {
  const w = await open({ rolls: [15, 19, 18], patch: P['写了那一段但被删了'] }); try { await opening(w); await walk(w, 3); const a = mid(w); await roll(w, 'mid'); await sleep(80); must(D(w).side, a + ' → 掷完 ' + mid(w) + ' ' + side(w)); return a + ' → ' + mid(w) } finally { w.close() }
})
run('在原来那一章当场掷赢，走到下一章：支线还能做吗（对照）', async () => {
  const w = await open({ rolls: [15, 19, 18] }); try { await opening(w); await walk(w, 3); await roll(w, 'mid'); await sleep(80); const a = mid(w) + ' ' + side(w); await walk(w, 5); return a + ' → 下一章 ' + mid(w) + ' ' + side(w) } finally { w.close() }
})
run('走两章以后往回翻、再往前翻：骰子还在，掷得了', async () => {
  const w = await open({ rolls: [15, 19, 18] }); try {
    await opening(w); await walk(w, 6); const a = mid(w), p = w.page; must(D(w).mid, '没有')
    const card = (id) => p.data.chapterCards.find((c) => String(c.id) === id); const r = [p._scrollToChapter(card('701')), p.onPriorUnfold({ currentTarget: { dataset: { id: '701' } } }), p._scrollToChapter(card(String(p.data.chapter.id)))]; await sleep(80); p.openChapterFull(); await sleep(60)
    const b = mid(w); must(D(w).mid, a + ' → 翻回来没了'); await finish(w); return a + ' → ' + b + ' → card'
  } finally { w.close() }
})
run('中途退出重进：没点，做完 4、6、8 站时各退一次', async () => {
  let w = await open({ rolls: [15, 19, 18] }); const log = []; try { await opening(w); for (const n of [4, 6, 8]) { await walk(w, n); log.push(n + '站 ' + mid(w)); w = await again(w); await w.enter(); await w.until(() => w.scene === 'story', '进故事'); await sleep(200); log.push('重进 ' + mid(w)); must(D(w).mid, log.join('；')) } await finish(w); return log.join('；') + ' → card' } finally { w.close() }
})
run('写在下一章开头，做完那一站就退出重进', async () => {
  let w = await open({ rolls: [15, 19, 18], patch: P['写在下一章开头'] }); const log = []; try { await opening(w); for (const n of [3, 4, 5]) { await walk(w, n); log.push(n + '站 ' + mid(w)); w = await again(w); await w.enter(); await w.until(() => w.scene === 'story', '进故事'); await sleep(200); log.push('重进 ' + mid(w)) } must(D(w).mid, log.join('；')); await finish(w); return log.join('；') + ' → card' } finally { w.close() }
})
run('补掷时断网，再连上：还是那一掷，只掷一次', async () => {
  let off = false; const w = await open({ rolls: [15, 19, 18], net: () => off }); try { await opening(w); await walk(w, 6); act(w, 'open-roll', { kind: 'mid', from: null }); await w.until(() => w.scene === 'duel', '掷骰'); await sleep(100); off = true; const c = w.stage.c.kids['run-duel']; c.onCast(); await sleep(300); const n = w.stage.c.data.notice; off = false; await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事'); await sleep(60); await finish(w); return '断网时提示「' + (n && n.text) + '」；接上以后 ' + w.run.mid.total + ' → card' } finally { w.close() }
})
run('补掷每一下都连点两次：只掷一次', async () => {
  const w = await open({ rolls: [15, 19, 18] }); try { await opening(w); await walk(w, 6); await roll(w, 'mid', true); must(w.posts.filter((x) => x === 'roll').length === 1, '掷了 ' + w.posts.filter((x) => x === 'roll').length + ' 次'); must(w.scene === 'story', w.scene); await sleep(60); await finish(w); return 'roll 请求 ' + w.posts.filter((x) => x === 'roll').length + ' 次（含结尾）→ card' } finally { w.close() }
})
end()
