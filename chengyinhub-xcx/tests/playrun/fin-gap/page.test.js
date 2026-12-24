'use strict'
// 真的 pages/play、真的总控和流程，对着合同里的假服务器走到最后一掷：收场到结局，正文那一层一格不露，场面没了以后一格不空。这里没有画布，看的是页面和组件手上的数据；真的像素在同目录另外几个
const test = require('node:test'), assert = require('node:assert/strict'), { open, sleep } = require(process.env.GAP_PAGE || '../story-page/kit.js')
const END = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }
async function last(o) {
  let w = null
  const mute = (run) => (run && Array.isArray(run.echo) ? { ...run, echo: [] } : run)
  w = await open({ rolls: [15, 19, o.n || 18], serve(r) {
    if (r.url === '/api/play/journey/ending') { setTimeout(() => r.success({ code: 200, data: o.none ? null : { chapter: END } }), o.ask); return true }
    if (!o.said && r.url.startsWith('/api/play/check/run/')) { const q = w.call(r.method, r.url, r.data); r.success(q && q.data ? { ...q, data: mute(q.data) } : q); return true }
    return false
  } })
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '故事')
  const go = async (kind) => { for (let i = 0; i < 20 && w.run.canRoll !== kind; i += 1) { if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
  await go('mid'); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '路上那颗'); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  await go('end')
  const rows = [], c = w.stage.c, d = w.page.data; let on = true, gone = 0
  const see = () => {
    const s = c._s || {}, k = c.kids['run-duel'], e = c.kids['story-ending'], page = !w.page.data.dice.veil && !String(w.page.data.dice.fall).startsWith('down') && w.page.data.chapterFull && !w.page.data.dice.hush, over = !!(w.page.data.chapter || {}).ending
    const out = !!k && k.data.live && k.data.out && !k.data.slow; gone = out ? gone || Date.now() : 0
    return { t: Date.now(), at: s.scene + '/' + s.step, dice: !!k && k.data.live && !(out && Date.now() - gone > 400), old: page && !over, end: page && over || !!(e && e.data.on && (e.data.solo ? e._flow && e._flow.ink(Date.now()) > 0 : e.data.last)) }
  }
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
  const eye = (async () => { while (on) { rows.push(see()); await sleep(1) } })()
  await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => { const r = rows[rows.length - 1]; return r.end && !r.dice && !r.at.startsWith('duel') }, '结局', 9000); await sleep(30); on = false; await eye
  const from = rows.findIndex((r) => r.at === 'duel/leave'), a = rows.slice(from); let bare = 0, most = 0
  a.forEach((r, i) => { bare = !r.dice && !r.end ? bare + (i ? Math.min(30, r.t - a[i - 1].t) : 0) : 0; most = Math.max(most, bare) })   // 这里的钟快十倍：机器卡 3 毫秒就算成 30，再长的一次卡顿不算空，真的毫秒看同目录的像素那几个
  return { w, a, most, old: a.filter((r) => r.old).length }
}
for (const [name, o] of [['赢，写过话', { said: 1, ask: 60 }], ['赢，写过话，结局晚 6 秒', { said: 1, ask: 6000 }], ['赢，没写过话，结局晚 6 秒', { ask: 6000 }], ['输，没写过话，结局晚 6 秒', { ask: 6000, n: 2 }], ['没写过话，也没有结局那一章，晚 6 秒', { ask: 6000, none: 1 }]]) test('真页面：收场到结局不露旧正文、不空黑（' + name + '）', async (t) => {
  const { w, a, most, old } = await last(o); t.after(() => w.close()); t.diagnostic(`最长空 ${Math.round(most)} 毫秒，旧正文 ${old} 格，共 ${a.length} 格；` + a.map((r) => r.at).filter((k, i, q) => k !== q[i - 1]).join(' → '))
  assert.equal(old, 0, '旧正文露了'); assert.ok(most <= 100, '空了 ' + most)
  if (!o.said) assert.ok(a.slice(0, a.findIndex((r) => r.end)).every((r) => r.dice), '话还没回来骰子先没了')
  if (!o.said && !o.none) assert.ok(w.page.data.chapterParas.some((p) => p.text === '故事讲完了。') || o.n === 2, '结局没铺上')
})
