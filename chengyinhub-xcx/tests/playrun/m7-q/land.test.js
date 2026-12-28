'use strict'
// 开着掷骰：答对、点「继续」，成品图落在行首小记号的正中，落地以后正文不再滚；下面几段等到点了才出字，下一站的地图卡同时出来
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js')
const H = 844, MARK = { x: 10, y: 1500, w: 12, h: 12 }, AT = { x: 12, y: 112, w: 366, h: 508 }

/** 一块真会滚的正文：小记号写死在正文的 1500 处，屏幕上的位置随 scrollTop 变 */
function paper(w) {
  const p = w.page, was = p.createSelectorQuery, find = p.selectComponent, s = { top: 900, sets: [] }
  const node = { scrollTo(o) { s.top = Math.max(0, o.top); s.sets.push(o) }, scrollIntoView() {} }, box = () => ({ node, scrollTop: s.top, scrollHeight: 4000, height: H, width: 390, top: 0, left: 0, bottom: H })
  p.createSelectorQuery = () => {
    const q = was(), r = q.exec, hit = []; let sel = '', n = 0
    const pick = (f) => (...a) => { sel = a[0]; f.apply(q, a); return q }, seat = (f) => (...a) => { if (sel === '.chfull__scroll') hit.push(n); n += 1; f.apply(q, a); return q }
    q.select = pick(q.select); q.selectAll = pick(q.selectAll); ['boundingClientRect', 'fields', 'scrollOffset'].forEach((k) => { q[k] = seat(q[k]) })
    q.exec = (f) => r((res) => f && f(res.map((x, i) => (hit.includes(i) ? box() : x))))
    return q
  }
  p.selectComponent = (q) => (q === '#echo-9001' ? { spot: (cb) => setImmediate(() => cb({ left: MARK.x, top: MARK.y - s.top, width: MARK.w, height: MARK.h })) } : find(q))
  return s
}
/** 图飞到哪：外壳写在 img.move 里的那一下，从原来的框算出落地的正中 */
function landed(img) {
  const m = /translate\((-?[\d.]+)px, ?(-?[\d.]+)px\) scale\((-?[\d.e-]+)\)/.exec(img.move); assert.ok(m, '没飞：' + img.move)
  const b = Object.fromEntries([...img.box.matchAll(/(left|top|width|height):(-?[\d.]+)px/g)].map((x) => [x[1], +x[2]]))
  return { x: b.left + +m[1] + b.width * +m[3] / 2, y: b.top + +m[2] + b.height * +m[3] / 2 }
}

test('成品图的正中和小记号的正中差不到 1 像素，落地后 1 秒 scrollTop 不变', async (t) => {
  const w = await open({ dice: true, rolls: [15], kinds: ['match'] }); t.after(() => w.close()); w.page.data.reducedMotion = false; await w.opening(); await w.start(1)
  await w.give('match', false); const s = paper(w)
  // 成品图由题组件画，这里没有画布：最后一对判对时交一张同样大的
  w.shell.onSettle({ detail: { seq: 99, image: 'wxfile://done.png', at: AT } })
  for (const a of require('./kit.js').KINDS.match.steps.right) { const q = w.shell._m.view().receipt.seq; w.answer(a); await w.until(() => w.shell._m.view().receipt.seq > q, '判完'); w.shell.onSettle({ detail: { seq: w.shell._m.view().receipt.seq, image: 'wxfile://done.png', at: AT } }); await w.until(() => w.ph === 'play' || w.ph === 'read', '演完', 8000) }
  await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
  await w.until(() => w.shell.data.data.home, '落点量好了')
  const after = () => w.paras().slice(w.paras().findIndex((p) => p.kind === 'stopdone') + 1).filter((p) => p.kind === 'text')
  assert.ok(after().length, '下面没有字'); assert.ok(after().every((p) => !p.in), '读回复的时候下面几段就出字了')
  const shell = w.shell, still = shell.data.img.move; shell.onNext(); await w.until(() => shell.data.img && shell.data.img.move !== still, '起飞')
  const at = landed(shell.data.img), mark = { x: MARK.x + MARK.w / 2, y: MARK.y - s.top + MARK.h / 2 }, off = [at.x - mark.x, at.y - mark.y]
  assert.ok(Math.abs(off[0]) <= 1 && Math.abs(off[1]) <= 1, '偏了 ' + off)
  await sleep(640); const top = s.top, sets = s.sets.length
  for (let i = 0; i < 10; i += 1) { await sleep(100); assert.equal(s.top, top, '落地后又滚了') }
  assert.equal(s.sets.length, sets); assert.ok(w.done.has(1), '这一站没记上')
})

test('点了「继续」，下面几段才放行；没开掷骰的不等', async (t) => {
  const w = await open({ dice: true, rolls: [15], kinds: ['choice'] }); t.after(() => w.close()); w.page.data.reducedMotion = false; await w.opening(); await w.start(1); await w.give('choice', true); await w.until(() => w.ph === 'read' && w.page._landWait, '先压着')
  assert.equal(w.page._penBusy(w.paras().slice(-1)[0], w.paras().length - 1, [], {}), true); await w.go(); assert.equal(w.page._landWait, null)
  const p = await open({}); t.after(() => p.close()); await p.enter(); await p.start(1); await p.give('choice', true); assert.equal(p.page._landWait, undefined)
})
test('接着的一站要走过去：章底只有空位，不是「轻点」那一行；服务器回话以后还是它，点了走原来的到站', async (t) => {
  const w = await open({ dice: true, rolls: [15], kinds: ['choice'], placed: true, body: (d) => { d.chapters[0].blocks.find(b => String(b.nodeId) === '9001').locationRequired = false; d.nodes[1].name = '阁楼的箱子'; d.nodes[1].address = '白塔渡口' } }), p = w.page; t.after(() => w.close()); w.page.data.reducedMotion = false; await w.opening()
  await w.start(1); await w.give('choice', true); await w.until(() => (p.data.dice.seat || {}).id === 9002, '铺好'); assert.equal(p.data.dice.gate, false, '还在读回复就露出来了')
  await w.go(); const c = p.data.dice.seat; assert.deepEqual([c.name, c.addr, c.see], ['继续', '', false])
  await w.until(() => w.done.has(1) && w.scene === 'story', '走完'); await sleep(900); assert.equal(p.data.dice.seat.id, c.id, '服务器回话以后空位没了')
  let n = 0; p.continueChapterStory = () => { n += 1; return Promise.resolve() }; const m = p.data.dice.cards[c.id]
  assert.deepEqual([m.name, m.addr, m.place, p.data.dice.seat.see], ['阁楼的箱子', '白塔渡口', true, true])
  p.onSeatGo({ currentTarget: { dataset: { nodeid: m.id, ch: m.ch } } })
  assert.equal(p._going.id, '9002'); assert.equal(n, 1)
})
