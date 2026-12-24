'use strict'
// node --test tests/playrun/q-small/q-small.test.js：「再交一次」不被「还没回来」压着；排序的工具照有没有大词定宽。真的尺寸在 off.test.js 里用浏览器量
const test = require('node:test'), assert = require('node:assert/strict')
const { pickPlayKit } = require('../../../pages/play/utils/playkit-view.js')
const C = require('../../../pages/playrun/components/q-shell/contract.js')
const { layout, MAT } = require('../../../pages/playrun/components/q-order/layout.js')
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js'), { KITS, clone, run } = require('../m5-0/kits.js')
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js')
const SH = 'pages/playrun/components/q-shell', LOOKS = Object.keys(MAT)

/* ---------- 第 39 条：刮板多宽 ---------- */
const items = ['姑娘坐下来，按了录音', '船笛响了，她跑下船去', '座位空了，带子还在转', '有人捡起它，送到这儿'].map((label, i) => ({ id: 'a' + i, label }))
const DICE = { v: 1, enabled: true, judges: {}, words: [] }, px = (font, s) => Array.from(s).length * parseFloat(font.split(' ')[1])
/** 服务器的回话 → 页面的 kit → 外壳的题 → 排版。more 是 sort 那一段多出来的 */
const main = (more, look, r) => C.question(pickPlayKit({ sessionId: 's1', version: 1, playKit: { sort: Object.assign({ prompt: '先后', items }, more) } }), look, { run: r || DICE, stop: 3, node: 'n1' })
const side = (more, look) => { const r = Object.assign({}, DICE, { side: { question: { kind: 'order', kit: 'sort', config: Object.assign({ prompt: '先后', items }, more) } } }); return C.question(C.sideKit(r), look, { run: r, stop: 0 }) }
const wide = (q, look) => { const L = layout(q.items.map((x) => x.label), { w: 390, h: 867, top: 179, bottom: 829 }, look, 'x', px, q.hasWord === false); return [L.cw * L.ts, L.ts, L.bare] }
for (const [name, ask] of [['主线', main], ['支线', side]]) {
  test(`${name}：配了大词，工具不缩，盖住右边那一栏大字`, () => LOOKS.forEach((k) => { const q = ask({ hasWord: true }, k), [w, scale, bare] = wide(q, k); assert.deepEqual([q.hasWord, scale, bare], [true, 1, false], k); assert.ok(w >= 88, `${k} 只有 ${w}`) }))
  test(`${name}：说了没配大词，照旧缩小`, () => LOOKS.forEach((k) => { const q = ask({ hasWord: false }, k), [w, scale, bare] = wide(q, k); assert.deepEqual([q.hasWord, scale, bare], [false, 0.6, true], k); assert.equal(Math.round(w * 10) / 10, 43.2, k) }))
  test(`${name}：老局里没有这一项，也照旧缩小`, () => LOOKS.forEach((k) => { const q = ask({}, k), [w, scale, bare] = wide(q, k); assert.deepEqual([q.hasWord, scale, bare], [false, 0.6, true], k); assert.equal(Math.round(w * 10) / 10, 43.2, k) }))
}
test('没开掷骰的主题：配没配大词都和以前一样', () => LOOKS.forEach((k) => assert.equal(main({ hasWord: true }, k, { v: 1, enabled: false, judges: {} }).hasWord, false, k)))
test('大词判对以前不在题里，判对以后才有', () => { assert.equal(main({ hasWord: true }, 'stardust').word, ''); assert.equal(main({ hasWord: true }, 'stardust', Object.assign({}, DICE, { words: [{ stop: 3, text: '末班船' }] })).word, '末班船') })

/* ---------- 第 38 条：按钮在提示下面 ---------- */
const SIZE = { 390: [867, 47, 34], 320: [693, 20, 0] }
function clock() { let now = 0, L = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x) } }, go(ms) { const end = now + ms; for (;;) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn() } now = end } } }
/** 开一道题。rows 题面几行；key 第一块点得到的地方多高；note 真机上那条提示的底边 */
function page(kind, W, o) {
  const [H, bar, safe] = SIZE[W], clk = clock(), q = KITS[kind], top = bar + 4 + 32 + 20
  global.wx.getWindowInfo = () => ({ windowWidth: W, windowHeight: H, statusBarHeight: bar, pixelRatio: 2, screenHeight: H, safeArea: { bottom: H - safe } })
  global.wx.getMenuButtonBoundingClientRect = () => ({ left: W - 94, top: bar + 4, bottom: bar + 36, right: W - 7, width: 87, height: 32 }); require('../../../utils/nav-safe-area.js').resetWindowCacheForTest()
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk }, all: (i, sel) => (o.key && /q-order__key|qm__key/.test(sel) ? Array.from({ length: 8 }, (_, n) => ({ left: 16, top: o.key + n * 70, width: 340, height: 70 })) : []),
    measure: (i, sel) => ({ left: 0, top: 0, width: 334, height: sel === '.qs__stem' ? 32.4 * (o.rows || 1) : 90 }) })
  let bad = 0, st = { run: o.plain ? { v: 1, enabled: false, judges: {} } : run(), stop: 3 }
  const kit = clone(q.kit), got = [], props = () => ({ show: true, look: q.look, pal: 'default', pet: 'peng', run: st.run, data: { kit, stop: o.plain ? undefined : 3, node: 'n1', checkFail: bad, hints: [], from: [] } }), s = env.mount(SH, props(), { act: (e) => got.push(e.detail), done() {}, feel() {} })
  if (o.note) s.selectOwnerComponent = () => ({ createSelectorQuery: () => { let f; const a = { select: () => a, boundingClientRect(g) { f = g; return a }, exec() { f({ top, bottom: o.note, height: o.note - top }) } }; return a } })
  clk.go(50); s.onAnswer({ detail: { answer: kind === 'match' ? { pairs: [['l1', 'r1']] } : kind === 'sorting' ? { bin: 'b1', rows: ['i1', 'i3', 'i2', 'i4'], in: ['i1', 'i3'] } : q.right } }); assert.equal(got.filter((x) => x.type === 'check').length, 1); bad = 1; s.setProps(props()); clk.go(100)
  return { s, got, clk, at: () => s.data.st.top || s.data.msgTop }
}
const chrome = (W) => { const { resolveMenuChrome } = require('../../../utils/nav-safe-area.js'), b = SIZE[W][1]; return resolveMenuChrome({ windowWidth: W, statusBarHeight: b }, { left: W - 94, top: b + 4, bottom: b + 36, right: W - 7 }).contentTop + W * 128 / 750 }
for (const W of [390, 320]) for (const rows of [1, 2]) test(`${W} 宽、题面 ${rows} 行：按钮整颗在提示下面`, () => ['order', 'match', 'spell', 'sorting'].forEach((k) => { const P = page(k, W, { rows }); assert.equal(P.s.data.phase, 'off'); assert.ok(P.at() >= chrome(W) + 8, `${k} ${P.at()} ${chrome(W)}`); assert.ok(P.at() >= P.s.data.msgTop) }))
test('真机上那条提示比算的高：量到了就再往下让', () => { const P = page('order', 390, { note: 192 }); assert.equal(P.at(), 200) })
test('题满了：往下让到按钮下面、底下不出屏；手一碰题回原位；松开的时候按钮不动', () => {
  const P = page('match', 390, { key: 201 }), t = P.s.data.st, at = P.at(); assert.ok(201 + t.push >= at + 44, JSON.stringify(t)); assert.ok(t.from + t.push + 560 * t.zoom <= Math.max(P.s.data.f.bottom, 761) + 1, JSON.stringify(t))
  P.s.onTouch({ currentTarget: { dataset: { lid: '1' } } }); assert.deepEqual([P.s.data.st.push, P.at()], [0, at])
})
test('题离得远：一动不动，第一下就按得到题', () => assert.equal(page('match', 390, { key: 248 }).s.data.st.push, 0))
test('没开掷骰的主题没有那条提示：按钮还在原来的地方，题也不动', () => { const P = page('order', 390, { plain: true, key: 201 }); assert.deepEqual([P.s.data.phase, P.at(), P.s.data.st.push], ['off', P.s.data.msgTop, 0]) })
test('再点「再交一次」：按钮收，同一份又发出去', () => { const P = page('match', 390, { key: 201 }); P.s.onRetry(); assert.deepEqual([P.s.data.phase, P.s.data.st.off, P.s.data.st.push], ['judging', false, 0]); const c = P.got.filter((x) => x.type === 'check'); assert.equal(c.length, 2); assert.deepEqual(c[0], c[1]) })
test('那一份一发出去，提示条同一下就没了', () => {
  let s = flow.create(); const go = (e) => { const r = flow.next(s, e); s = r.state; return r }
  s = Object.assign(s, { scene: 'quiz', run: Object.assign(run(), { v: 1, sessionId: 's', stateVersion: 1, zero: [], road: {}, place: {}, answers: [], misses: {} }), quiz: { stop: 3 }, notice: { id: 'x', why: 'slow', text: flow.NOTE.slow, btn: '', do: '' } })
  const r = go({ type: 'act', name: 'check', payload: { stop: 3, payload: { order: ['a'] } } }); assert.equal(s.notice, null); assert.equal(r.view.notice, null); assert.equal(r.ask && r.ask.op, 'check')
})
