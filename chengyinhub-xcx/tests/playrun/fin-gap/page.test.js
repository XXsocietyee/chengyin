'use strict'
// 真的 pages/play、真的总控和流程，对着合同里的假服务器走到最后一掷：收场到结局，正文那一层一格不露，场面没了以后一格不空。这里没有画布，看的是页面和组件手上的数据；真的像素在同目录另外几个
const test = require('node:test'), assert = require('node:assert/strict'), { open, sleep } = require(process.env.GAP_PAGE || '../story-page/kit.js')
const END = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }
/** 从头走到结尾那颗骰子前 */
async function toEnd(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '故事')
  const go = async (kind) => { for (let i = 0; i < 20 && w.run.canRoll !== kind; i += 1) { if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }
  await go('mid'); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '路上那颗'); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
  await go('end')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
}
async function last(o) {
  let w = null
  const mute = (run) => (run && Array.isArray(run.echo) ? { ...run, echo: [] } : run)
  w = await open({ rolls: [15, 19, o.n || 18], serve(r) {
    if (r.url === '/api/play/journey/ending') { setTimeout(() => r.success({ code: 200, data: o.none ? null : { chapter: END } }), o.ask); return true }
    if (!o.said && r.url.startsWith('/api/play/check/run/')) { const q = w.call(r.method, r.url, r.data); r.success(q && q.data ? { ...q, data: mute(q.data) } : q); return true }
    return false
  } })
  await toEnd(w)
  const rows = [], c = w.stage.c, d = w.page.data; let on = true, gone = 0
  const see = () => {
    const s = c._s || {}, k = c.kids['run-duel'], e = c.kids['story-ending'], page = !w.page.data.dice.veil && !String(w.page.data.dice.fall).startsWith('down') && w.page.data.chapterFull && !w.page.data.dice.hush, over = !!(w.page.data.chapter || {}).ending
    const out = !!k && k.data.live && k.data.out && !k.data.slow; gone = out ? gone || Date.now() : 0
    const dd = w.page.data.dice, bar = w.page.data.chapterFull && !/is-dz/.test(dd.hud || '') && dd.fold !== 'in', said = !!(e && e.data.at === 'solo' && e._flow && !e._flow.s.wrote && e._flow.ink(Date.now()) < 1)
    return { bar, said, t: Date.now(), at: s.scene + '/' + s.step, dice: !!k && k.data.live && !(out && Date.now() - gone > 400), old: page && !over, end: page && over || !!(e && e.data.on && (e.data.solo ? e._flow && e._flow.ink(Date.now()) > 0 : e.data.last)) }
  }
  const eye = (async () => { while (on) { rows.push(see()); await sleep(1) } })()
  await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => { const r = rows[rows.length - 1]; if (o.said && !(c.kids['story-ending'] && c.kids['story-ending']._flow && c.kids['story-ending']._flow.ink(Date.now()) >= 1)) return false; return r.end && !r.dice && !r.at.startsWith('duel') }, '结局', 9000); await sleep(30); on = false; await eye
  const from = rows.findIndex((r) => r.at === 'duel/leave'), a = rows.slice(from); let bare = 0, most = 0
  a.forEach((r, i) => { bare = !r.dice && !r.end ? bare + (i ? Math.min(30, r.t - a[i - 1].t) : 0) : 0; most = Math.max(most, bare) })   // 这里的钟快十倍：机器卡 3 毫秒就算成 30，再长的一次卡顿不算空，真的毫秒看同目录的像素那几个
  return { w, a, most, old: a.filter((r) => r.old).length }
}
for (const [name, o] of [['赢，写过话', { said: 1, ask: 60 }], ['赢，写过话，结局晚 6 秒', { said: 1, ask: 6000 }], ['赢，没写过话，结局晚 6 秒', { ask: 6000 }], ['输，没写过话，结局晚 6 秒', { ask: 6000, n: 2 }], ['没写过话，也没有结局那一章，晚 6 秒', { ask: 6000, none: 1 }]]) test('真页面：收场到结局不露旧正文、不空黑（' + name + '）', async (t) => {
  const { w, a, most, old } = await last(o); t.after(() => w.close()); t.diagnostic(`最长空 ${Math.round(most)} 毫秒，旧正文 ${old} 格，共 ${a.length} 格；` + a.map((r) => r.at).filter((k, i, q) => k !== q[i - 1]).join(' → '))
  if (o.said) { const till = a.map((r) => r.said).lastIndexOf(true); assert.ok(till > 0); assert.equal(a.slice(0, till + 1).filter((r) => r.bar).length, 0, '那句话写完以前顶上露了章名') } else if (!o.none) assert.equal(a.filter((r) => r.bar && !r.end).length, 0, '章名比正文先出来')
  assert.equal(old, 0, '旧正文露了'); assert.ok(most <= 100, '空了 ' + most)
  if (!o.said) assert.ok(a.slice(0, a.findIndex((r) => r.end)).every((r) => r.dice), '话还没回来骰子先没了')
  if (!o.said && !o.none) assert.ok(w.page.data.chapterParas.some((p) => p.text === '故事讲完了。') || o.n === 2, '结局没铺上')
})

test('真页面：结局一直没回来，骰子留在屏上，「再试一次」弹得出来、点得动，点「先跳过」走到最后一屏', async (t) => {
  const asked = []; let n = 0; const w = await open({ rolls: [15, 19, 18], wx: (x) => { x.showModal = (m) => { if (m.title === '没连上') asked.push(m); else m.success({ confirm: true }) } }, serve(r) {
    if (r.url === '/api/play/journey/ending') { n += 1; setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000); return true }
    if (r.url.startsWith('/api/play/check/run/')) { const q = w.call(r.method, r.url, r.data); r.success(q && q.data ? { ...q, data: { ...q.data, echo: [] } } : q); return true }
    return false
  } }); t.after(() => w.close()); await toEnd(w); const c = w.stage.c, held = () => c._s.scene === 'duel' && c._s.step === 'leave' && !!c.kids['run-duel'] && c.kids['run-duel'].data.live && c.kids['run-duel'].data.slow
  await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => asked.length === 1, '弹窗', 9000); assert.ok(held(), '弹窗出来时骰子不在了'); assert.equal(w.page.data.dice.veil, true, '旧正文露在底下'); await sleep(200); assert.ok(held(), '等人点的时候骰子自己走了')
  const was = n; asked[0].success({ confirm: true }); await w.until(() => asked.length === 2, '再试一次，还是没有', 9000); assert.equal(n, was + 1, '再试没有真的再问'); assert.ok(held())
  asked[1].success({ confirm: false }); await w.until(() => c._s.scene === 'ending' && c._s.step === 'last' && c.kids['story-ending'] && c.kids['story-ending'].data.at === 'last', '最后一屏'); assert.ok(!c.kids['run-duel'], '骰子还挂着')
  const z = (f, re) => Number(re.exec(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../..', f), 'utf8'))[1]); assert.ok(z('components/cy/modal-host/index.wxss', /\.mh-layer\.is-sky\{[^}]*z-index:(\d+)/) > z('pages/play/index.wxss', /\.dice-stage \{ left: 0; top: 0; z-index: (\d+)/), '弹窗压在骰子底下，点不到')
})
