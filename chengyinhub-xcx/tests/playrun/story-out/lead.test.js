'use strict'
// 第 19 条：做完一站回到故事，那一行落稳以后正文自己往下带，直到接下来该点的那一样整个露出来，不压屏底、宠物和它的话。
// 页面、总控、外壳、算带多少的都是真的；这里没有版面，每一样在长卷里的位置由用例给，滚动真的改位置。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep } = require('../m7-q/kit.js')
const ID = '9001', ROW = 1500, FLY = 760

/** 一块会滚的正文。at = { 选择器: [长卷里离顶, 高] }，low = 宠物那几块在屏上的 [离顶, 高] */
function paper(w, o) {
  const H = o.h || 844, W = o.w || 390, p = w.page, was = p.createSelectorQuery, find = p.selectComponent, s = { top: 900, sets: [], H, seen: (k) => { const [y, h] = o.at[k]; return [y - s.top, y - s.top + h] } }
  const win = global.wx.getWindowInfo; global.wx.getWindowInfo = () => Object.assign({}, win(), { windowHeight: H, windowWidth: W })
  const max = (o.end || 9000) - H, node = { scrollTo(q) { s.top = Math.min(max, Math.max(0, q.top)); s.sets.push(q) }, scrollIntoView() {} }
  const box = () => ({ node, scrollTop: s.top, scrollHeight: max + H, height: H, width: W, top: 0, left: 0, bottom: H }), rect = (y, h) => ({ left: 20, top: y, width: W - 40, height: h, right: W - 20, bottom: y + h })
  const known = (sel) => (sel === '.chfull__scroll' ? box : o.at[sel] ? () => (o.blindBelow && o.at[sel][0] - s.top > H ? null : rect(o.at[sel][0] - s.top, o.at[sel][1])) : o.low && o.low[sel] ? () => rect(...o.low[sel]) : null)
  const query = (real) => { const q = real || { exec: (f) => f([]) }, r = q.exec, hit = []; let sel = '', n = 0
    const pick = (f) => (x) => { sel = x; if (f) f.call(q, x); return q }, seat = (f) => (...a) => { const k = known(sel); if (k) hit.push([n, k]); n += 1; if (f) f.apply(q, a); return q }
    q.select = pick(q.select); q.selectAll = pick(q.selectAll); ['boundingClientRect', 'fields'].forEach((k) => { q[k] = seat(q[k]) })
    q.exec = (f) => r.call(q, (res) => { const out = (res || []).slice(); hit.forEach(([i, k]) => { out[i] = k() }); f(out) }); return q }
  const part = { data: { line: '' }, createSelectorQuery: () => query(), selectComponent: () => part }
  p.createSelectorQuery = () => query(was())
  p.selectComponent = (q) => (q === '#echo-' + ID ? { spot: (cb) => cb({ left: 10, top: ROW - s.top, width: 12, height: 12 }) } : /^#(diceMid|diceSide|diceWay|diceEnd)$/.test(q) ? part : find(q))
  const stage = p._diceStage, kid = stage.selectComponent; stage.selectComponent = (q) => (q === '#pet' ? (o.low ? part : null) : kid.call(stage, q))
  return s
}
async function done(t, o) {
  const w = await open({ dice: true, rolls: [15], kinds: ['choice'], body: o.body }); t.after(() => w.close()); const win = global.wx.getWindowInfo; t.after(() => { global.wx.getWindowInfo = win })
  w.page.data.reducedMotion = false; await w.opening(); await w.start(1); const s = paper(w, o); await w.give('choice', true); await w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready && w.page._quizLaid && Math.abs(ROW - s.top - s.H * 276 / 844) <= 1, '落点量好', 6000)
  if (o.still) w.page.data.reducedMotion = true
  if (o.data) { const real = w.page._quizAhead; w.page._quizAhead = function () { o.data(w.page.data); return real.call(this) } }   // 换一种接下来该点的
  s.sets.length = 0; await w.go(); s.from = s.top; s.t = Date.now()
  await w.until(() => w.done.has(1) && !w.page.data.quiz.data, '落地'); if (o.then) await o.then(w, s); await sleep(o.long || 350); return { w, s }
}
const NEXT = '#chapter-game-9002', ends = (s, k, floor) => { const [a, b] = s.seen(k); assert.ok(b <= floor && b > floor - 3, k + ' 的底在 ' + b + '，该在 ' + floor + ' 上面一点'); return a }

test('短正文：下一站整行露出来，做完那一行还在屏上；飞着的时候不动', async (t) => {
  const { s } = await done(t, { at: { [NEXT]: [2060, 110] } })
  assert.equal(s.from, ROW - 276, '那一行落在离顶 276'); ends(s, NEXT, 844 - 47); assert.ok(ROW - s.top > 100, '做完那一行滚没了')
  assert.equal(s.sets.length, 1, '一次带到位'); assert.equal(s.sets[0].animated, true)
})
test('本来就整行露着：不动', async (t) => { const { s } = await done(t, { at: { [NEXT]: [1650, 110] } }); assert.deepEqual([s.sets.length, s.top], [0, s.from]) })
test('长正文：两样放不下，先保证下一站', async (t) => { const { s } = await done(t, { at: { [NEXT]: [2900, 110] } }); ends(s, NEXT, 797) })
test('手机上不在屏上的行量不到：先往下走，量到了再停准', async (t) => { const { s } = await done(t, { at: { [NEXT]: [2900, 110] }, blindBelow: true, long: 700 }); ends(s, NEXT, 797) })
test('宠物和它的话：停在它们上面', async (t) => {
  const { s } = await done(t, { at: { [NEXT]: [2060, 110] }, low: { '.rp__hit': [700, 120], '.rp__fold': [690, 30], '.rp__say': [630, 50] } }); ends(s, NEXT, 630 - 47)
})
test('320 宽：带多少按量到的算', async (t) => { const { s } = await done(t, { w: 320, h: 693, at: { [NEXT]: [2060, 130] } }); assert.ok(Math.abs(s.from - (ROW - 693 * 276 / 844)) <= 1); ends(s, NEXT, 693 - 47) })
test('减弱动态：直接到位', async (t) => { const { s } = await done(t, { still: true, at: { [NEXT]: [2060, 110] } }); ends(s, NEXT, 797); assert.ok(s.sets.every((x) => x.animated === false)) })
test('手指碰到了就停，不抢', async (t) => {
  const { s } = await done(t, { at: { [NEXT]: [2900, 110] }, blindBelow: true, then: async (w, q) => { await w.until(() => q.sets.length, '动了'); w.page.onDicePet({ type: 'touchstart', currentTarget: { dataset: {} }, touches: [{ clientX: 200, clientY: 400 }] }); q.top += 5; q.n = q.sets.length; q.was = q.top } })
  assert.deepEqual([s.sets.length, s.top], [s.n, s.was])
})
test('路上先要掷骰：露全的是骰子那一行', async (t) => {
  const { s } = await done(t, { at: { [NEXT]: [2900, 110], '.sd': [2100, 90] }, data: (d) => { d.dice.mid = { at: d.chapterParas.findIndex((p) => p.kind === 'stopdone') + 1, d: { state: 'idle' } } } }); ends(s, '.sd', 797)
})
test('有支线：露全的是支线的入口；做完了的支线不算', async (t) => {
  const side = (state) => (d) => { const at = d.chapterParas.findIndex((p) => p.kind === 'stopdone') + 1; d.dice.mid = { at, d: { state: 'done' } }; d.dice.side = { at, d: { state } } }
  const a = await done(t, { at: { [NEXT]: [2900, 110], '.sd__go': [2100, 60] }, data: side('idle') }); ends(a.s, '.sd__go', 797)
  const b = await done(t, { at: { [NEXT]: [2100, 110], '.sd__go': [1700, 60] }, data: side('done') }); ends(b.s, NEXT, 797)
})
const last = (d) => { d.chapterParas = d.chapterParas.filter((p) => p.kind !== 'game') }
test('要走过去的下一站：地图卡整张露出来，卡下面留的空不算', async (t) => { const { s } = await done(t, { at: { '.st': [2100, 300] }, data: (d) => { last(d); d.dice.way = { stop: { id: 9002 } } } }); ends(s, '.st', 797) })
test('章末：下一章的名字升到位，差一点到底，不会自己翻章', async (t) => {
  const { s } = await done(t, { at: { '.sd__way': [1800, 717] }, end: 2517, data: (d) => { last(d); d.dice.way = { way: { kind: 'next', title: '第二章' } } } })
  const [a, b] = s.seen('.sd__way'), ratio = (844 - a) / (b - a); assert.ok(ratio >= 0.98, '名字还没升到位 ' + ratio); assert.ok(b - 2 > 844, '底线露出来了，会自己翻章')
})
test('最后一章走完：结尾那颗骰子滚到位', async (t) => { const { s } = await done(t, { at: { '.sd-end__run': [2300, 433] }, data: (d) => { last(d); d.dice.way = null; d.dice.end = { state: 'idle' } } }); const [a, b] = s.seen('.sd-end__run'); assert.ok((844 - a) / (b - a) > 0.98 && b > 846) })
