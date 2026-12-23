'use strict'
// 第 3 条：支线的题新题面认不出。要能退回故事，再走到结局
const { open, opening, walk, roll, finish, again, act, run, end, must, sleep, D, ENDING } = require('./lib.js')
const Q = {
  '选字题没有候选字': { kind: 'spell', kit: 'hangman', q: '写下那个词', config: { enabled: true, slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'BLANK' }], pool: [] } },
  '选字用问答填空、有字盘': { kind: 'spell', kit: 'qa', q: '写下那个词', config: { enabled: true, mode: 'TYPE', letterPool: { chars: ['等', '她', '来', '灯'], answerLength: 2 } } },
  '选择题里一半有图': { kind: 'choice', kit: 'qa', q: '哪张', config: { enabled: true, mode: 'PICK', options: [{ id: 'a', label: '甲', img: 'https://x.test/a.jpg' }, { id: 'b', label: '乙' }] } },
  '五张图': { kind: 'image', kit: 'qa', q: '哪张', config: { enabled: true, mode: 'PICK', options: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id, img: 'https://x.test/' + id + '.jpg' })) } },
  '题面是空的': { kind: 'story', kit: 'branch', config: { enabled: true, steps: [] } },
  '不认识的玩法': { kind: 'zz', kit: 'zz', config: {} },
}
const patch = (q) => (r) => { if (r.side && !r.side.done) r.side.question = q }
const ask = (w) => act(w, 'open-question', { where: 'side' })
async function back(w, how) {
  await w.until(() => w.scene === 'quiz' || w.scene === 'story', '开题'); const t0 = Date.now(); let on = false
  while (w.scene === 'quiz' && Date.now() - t0 < 30000) { await sleep(20); const c = w.stage.c.kids['q-shell']; if (c && c.data.on) { on = true; break } }
  if (w.scene === 'quiz' && !on) { const c = w.stage.c.kids['q-shell']; throw new Error(how + '：等了 30 秒还是 scene quiz，锁滚动 ' + D(w).lock + '，外壳画出来了 ' + !!(c && c.data.on) + '，提示条 ' + JSON.stringify(w.stage.c.data.notice)) }
  return on
}
async function ready(q) { const w = await open({ rolls: [15, 19, 18], patch: patch(q), ending: ENDING }); await opening(w); await walk(w, 3); await roll(w, 'mid'); await sleep(80); must(D(w).side, '没有支线'); return w }
for (const [name, q] of Object.entries(Q)) run(name + '：点开 → 退回 → 走到结局', async () => {
  const w = await ready(q); try { ask(w); const on = await back(w, '点开'); if (on) { const k = w.stage.c.kids['q-shell']; const kind = k.data.kind || (k.data.q || {}).kind; k.onClose(); await w.until(() => w.scene === 'story', '返回'); await sleep(40); return '画得出来（' + kind + '），返回回到故事 → ' + (await finish(w)).join(' → ') + ' → card' }
    await sleep(40); must(!D(w).lock, '还锁着'); return '退回故事，支线 ' + D(w).side.d.state + ' → ' + (await finish(w)).join(' → ') + ' → card' } finally { w.close() }
})
const bad = Q['选字题没有候选字']
run('退回以后再点一次、连点两下：还是退得回来', async () => { const w = await ready(bad); try { ask(w); ask(w); await back(w, '连点'); await sleep(60); ask(w); await back(w, '再点'); await sleep(60); return '支线 ' + D(w).side.d.state + ' → ' + (await finish(w)).join(' → ') + ' → card' } finally { w.close() } })
run('退回以后退出重进：能走到结局', async () => { let w = await ready(bad); try { ask(w); await back(w, '点开'); await sleep(60); w = await again(w); await w.enter(); await w.until(() => w.scene === 'story', '进故事'); await sleep(150); return (await finish(w)).join(' → ') + ' → card' } finally { w.close() } })
run('断着网点开，再连上：退得回来', async () => { let off = false; const w = await ready(bad); try { w.o.net = () => off; off = true; ask(w); await back(w, '断网点开'); off = false; await sleep(60); return (await finish(w)).join(' → ') + ' → card' } finally { w.close() } })
run('好的支线题（对照）：点开、做完、走到结局', async () => { const w = await open({ rolls: [15, 19, 18] }); try { await opening(w); await walk(w, 3); await roll(w, 'mid'); await sleep(80); ask(w); const k = () => w.stage.c.kids['q-shell']; await w.until(() => k() && k()._m.view().ph === 'play', '题能动', 6000); k().onAnswer({ detail: { answer: { index: 0 } } }); await w.until(() => w.run.side.done, '做完'); await w.until(() => k()._m.view().ph === 'read' && k()._m.view().ready, '读完', 8000); k().onNext(); await w.until(() => w.scene === 'story', '回故事'); return (await finish(w)).join(' → ') + ' → card' } finally { w.close() } })
end()
