'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const X = '../../../pages/playrun/', { createInkMemory, KEY, MAX } = require(X + 'story/ink-memory.js'), place = require(X + 'story/place.js')
const { SAID, SIDE, makeRun, store } = require('./sample.js')
const me = (user, topic) => () => ({ user, topic })

test('写完存下，关掉重进原样取回：字号、断行、停顿、正文都在', () => {
  const s = store(), run = makeRun()
  createInkMemory(me('1', 5), s).put(run, 8, [SAID])
  assert.deepEqual(createInkMemory(me('1', 5), s).all(run), { 8: [SAID] })
})
test('换用户、换主题、换一局都取不到；换回来还在', () => {
  const s = store(), run = makeRun(); let who = { user: '1', topic: 5 }
  const m = createInkMemory(() => who, s); m.put(run, 8, [SAID])
  who = { user: '2', topic: 5 }; assert.deepEqual(m.all(run), {})
  who = null; assert.deepEqual(m.all(run), {}, '退出登录后还读得到')
  who = { user: '1', topic: 6 }; assert.deepEqual(m.all(run), {})
  who = { user: '1', topic: 5 }; assert.deepEqual(m.all(makeRun({ sessionId: '9000002' })), {})
  assert.deepEqual(m.all(run), { 8: [SAID] })
})
test('没登录、没开掷骰、没有局号：一次都不碰存储', () => {
  const s = store()
  for (const [who, run] of [[() => null, makeRun()], [undefined, makeRun()], [me('', 5), makeRun()], [me('1', 5), makeRun({ enabled: false })], [me('1', 5), makeRun({ sessionId: null })], [me('1', 5), null]]) {
    const m = createInkMemory(who, s); m.put(run, 8, [SAID]); assert.deepEqual(m.all(run), {})
  }
  assert.deepEqual(s.log, [])
})
test('有上限：局数、站数、步数、总大小，新的留下旧的走', () => {
  const s = store()
  for (let i = 0; i < 30; i++) createInkMemory(me('1', 5), s).put(makeRun({ sessionId: 's' + i }), 1, [SAID])
  const all = JSON.parse(s.m.get(KEY)); assert.equal(all.length, MAX.runs); assert.ok(all[0].k.includes('s29'))
  const m = createInkMemory(me('1', 5), s), run = makeRun(); for (let i = 0; i < 99; i++) m.put(run, i, [SAID]); assert.equal(Object.keys(m.all(run)).length, MAX.stops)
  m.put(run, 1, Array(50).fill(SAID)); assert.equal(m.all(run)[1].length, MAX.steps)
  const big = { ...SAID, after: Array(12).fill('字'.repeat(600)) }
  for (let i = 0; i < 12; i++) createInkMemory(me('1', 5), s).put(makeRun({ sessionId: 'b' + i }), 1, [big])
  assert.ok(s.m.get(KEY).length <= MAX.size); assert.ok(createInkMemory(me('1', 5), s).all(makeRun({ sessionId: 'b11' }))[1])
})
test('存储坏了、满了、里面是别的东西：不报错，这一次打开还能用', () => {
  const bad = { getStorageSync() { throw new Error('x') }, setStorageSync() { throw new Error('满了') } }, run = makeRun(), m = createInkMemory(me('1', 5), bad)
  m.put(run, 8, [SAID]); assert.deepEqual(m.all(run), { 8: [SAID] })
  for (const v of ['x', { a: 1 }, [null, 1, { k: 1 }, { k: '["1","5","9000001"]', s: { 8: 'x', y: [SAID], 7: [{ text: 3 }] } }]]) assert.deepEqual(createInkMemory(me('1', 5), { getStorageSync: () => v }).all(run), {})
  const s = store(), n = createInkMemory(me('1', 5), s); n.put(run, 'x', [SAID]); n.put(run, null, [SAID]); n.put(run, 8, []); n.put(run, 8, undefined); n.put(run, 8, [{ text: '字'.repeat(300) }]); assert.equal(s.m.size, 0)
})

test('回声：服务器的字，配本机的笔迹；字对不上就按默认，不张冠李戴', () => {
  const run = makeRun(), item = { nodeId: 9008, name: '天亮以前' }
  assert.deepEqual(place.echoOf(run, item, { 8: [SAID] }), { station: '天亮以前', misses: 0, clean: true, kind: 'said', said: [{ stop: 8, ...SAID }] })
  assert.deepEqual(place.echoOf(run, item, { 8: [{ ...SAID, text: '把门留着' }] }).said, [run.echo[1]])
  assert.deepEqual(place.echoOf(run, item, {}).said, [run.echo[1]]); assert.deepEqual(place.echoOf(run, item).said, [run.echo[1]])
  const bare = makeRun({ echo: [{ stop: 8, text: SAID.text }] }); assert.deepEqual(place.echoOf(bare, item, { 8: [SAID] }).said[0].after, SAID.after, '服务器没给接的正文时用本机那份')
})
test('一站写了几句：各配各的；服务器只剩最后一句也配得上', () => {
  const a = { ...SAID, text: '把灯关掉', lines: ['把灯关掉'] }, two = makeRun({ echo: [{ stop: 8, text: a.text }, { stop: 8, text: SAID.text }] })
  assert.deepEqual(place.echoOf(two, { nodeId: 9008 }, { 8: [a, SAID] }).said.map((q) => q.lines), [a.lines, SAID.lines])
  assert.deepEqual(place.echoOf(makeRun(), { nodeId: 9008 }, { 8: [a, SAID] }).said.map((q) => q.lines), [SAID.lines])
  assert.deepEqual(place.inksOf(two, { 0: [SIDE], 8: [a, SAID] }), { 8: { text: SAID.text, fs: 26, lines: SAID.lines, dwell: SAID.dwell } })
})
test('圆记号：只用服务器给的；没给、给错类型都是 null，不推算', () => {
  const run = makeRun(), at = (r, n) => { const e = place.echoOf(r, { nodeId: n, name: '' }); return [e.misses, e.clean] }
  assert.deepEqual(at(run, 9007), [3, false]); assert.deepEqual(at(run, 9008), [0, true]); assert.deepEqual(at(run, 1), [null, null])
  const no = makeRun({ answers: [{ stop: 7, nodeId: '9007' }], tally: { wrong: 5, first: 1 }, log: [{ stop: 7 }], side: { ...run.side, misses: undefined, clean: undefined } })
  assert.deepEqual(at(no, 9007), [null, null]); assert.deepEqual([place.sideOf(no, 'idle').misses, place.sideOf(no, 'idle').clean], [null, null])
  assert.deepEqual(at(makeRun({ answers: [{ stop: 7, nodeId: '9007', misses: '3', clean: 1 }] }), 9007), [null, null])
  const s = place.sideOf(run, 'idle', { 0: [SIDE] }); assert.deepEqual([s.misses, s.clean, s.said[0].dwell], [2, false, SIDE.dwell])
  const table = makeRun({ answers: [{ stop: 7, nodeId: '9007' }, { stop: 8, nodeId: '9008' }], side: { ...run.side, misses: undefined, clean: undefined }, misses: { 7: 4, 0: 1 } })
  assert.deepEqual(at(table, 9007), [4, null]); assert.deepEqual(at(table, 9008), [null, null]); assert.equal(place.sideOf(table).misses, 1)
  const clean = makeRun({ answers: [{ stop: 7, nodeId: '9007', payload: { index: 1 } }, { stop: 8, nodeId: '9008', payload: null }], side: { ...run.side, done: true, misses: undefined, clean: undefined }, misses: {} })
  assert.deepEqual(at(clean, 9007), [0, true]); assert.deepEqual(at(clean, 9008), [null, null]); assert.equal(place.sideOf(clean).clean, true)
})

test('结局、纪念卡拿到同一份笔迹；字不一样就不用', () => {
  const E = require(X + 'components/story-ending/model.js'), C = require(X + 'components/run-card/model.js'), run = makeRun(), inks = place.inksOf(run, { 0: [SIDE], 8: [SAID] })
  assert.equal(E.normalize(E.fromRun(run, { inks })).said.dwell, SAID.dwell)
  const d = C.normalize({ said: run.echo[1], sideSaid: run.echo[0], inks }, {}); assert.equal(d.said.dwell, SAID.dwell); assert.deepEqual(d.said.lines, SAID.lines); assert.equal(d.sideSaid.dwell, SIDE.dwell)
  assert.equal(C.normalize({ said: { stop: 8, text: '别的话' }, inks }, {}).said.dwell, undefined); assert.equal(C.normalize({ said: '只有字' }, {}).said.text, '只有字')
  const seen = E.normalize(E.fromRun(run, {})), late = E.normalize(E.fromRun(run, { inks })); assert.notEqual(E.keyOf(seen), E.keyOf(late), '笔迹晚到也要重画')
})
test('断行：当时那样断的照旧；版心差几个像素也不改；放不下才重排', () => {
  const ink = require(X + 'components/story-echo/ink.js'), m = (t, fs) => Array.from(t).length * fs * 0.52, q = { text: '先把灯关掉，再推开那扇没有上锁的旧木门', fs: 27, lines: ['先把灯关掉，再推开那扇没', '有上锁的旧木门'] }
  const at = (width, slack) => ink.layout(m, q, { fs: 27, width, slack }).lines.map((l) => l.text)
  assert.deepEqual(at(330, 19.8), q.lines); assert.deepEqual(at(318, 19), q.lines, '题里 334 宽写的，正文窄一点也照旧'); assert.notDeepEqual(at(250, 15), q.lines)
})
test('只有字的时候：默认断行不把词拆开', () => {
  const ink = require(X + 'components/story-echo/ink.js'), m = (t, fs) => Array.from(t).length * fs * 0.52, rows = (text, fs, width) => ink.layout(m, { text }, { fs, width }).lines.map((l) => l.text)
  assert.deepEqual(rows('把那张没寄出去的明信片夹回登记簿里', 26, 330), ['把那张没寄出去的', '明信片夹回登记簿里'])
  assert.deepEqual(rows('留下来陪它等到天亮', 50, 316), ['留下来陪它', '等到天亮'])
  assert.deepEqual(rows(SAID.text, 50, 316), SAID.lines)
})
