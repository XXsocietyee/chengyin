'use strict'
// 主包里抄的那份（pages/play/utils/dice-plain.js）和分包的原件逐条比：分包改了规则或字，这里就红。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), RUN = path.join(X, 'pages/playrun')
const plain = require(path.join(X, 'pages/play/utils/dice-plain.js')), contract = require(path.join(RUN, 'core/contract.js')), place = require(path.join(RUN, 'story/place.js'))
const { NOTE } = require(path.join(RUN, 'components/run-stage/engine/flow.js')), { still } = require(path.join(RUN, 'components/run-stage/engine/view.js'))
const SAMPLES = require(path.join(X, '../contract/dice-run/samples.json'))
const runs = Object.entries(SAMPLES).map(([name, s]) => [name, s.data || s]).filter(([, r]) => r && r.enabled)
const clone = (v) => JSON.parse(JSON.stringify(v))

test('路径、错误码、提示的字一样', () => {
  assert.equal(plain.STATE, contract.STATE); assert.deepEqual(plain.WHY, contract.WHY); assert.deepEqual(plain.NOTE, NOTE)
  Object.keys(plain.ACTIONS).forEach((k) => assert.equal(plain.ACTIONS[k].url, contract.ACTIONS[k].url, k))
})

test('每个动作交的字段一样', () => {
  assert.ok(runs.length >= 10, '样例没读到')
  const args = { start: ['mian'], points: [{ hp: 5, sta: 6, luck: 4, 多的: 1 }], roll: ['mid', 'end'], reroll: ['mid', 'end'], accept: ['mid', 'end'], heal: ['hp', 'sta', ['sta', undefined, 2]], side: [{ optionId: 'a' }], item: [['use', 1], ['take', 2, 'ask']] }
  assert.deepEqual(Object.keys(args).sort(), Object.keys(plain.ACTIONS).sort(), '新加的动作没比')
  let n = 0
  runs.forEach(([name, run]) => Object.keys(args).forEach((k) => args[k].forEach((a) => { if (k === 'side' && !run.side) return; n += 1; assert.deepEqual(plain.ACTIONS[k].params(run, ...[].concat(a)), contract.ACTIONS[k].params(run, ...[].concat(a)), name + ' ' + k) })))
  assert.ok(n > 100)
})

test('怎么认一份回应：各种回应两边判得一样', () => {
  const codes = [undefined, 200, '200', 400, 401, 404, 409, 429, 500, 520], errs = [undefined, 'DR_ORDER', 'DR_ZERO', '不认识的', ...Object.keys(contract.WHY)], ups = [undefined, 400, 401, 404, 408, 409, 499, 500, 502]
  const seen = new Set(); [null, undefined, {}].forEach((b) => assert.equal(plain.verdict(b), contract.verdict(b)))
  codes.forEach((code) => errs.forEach((errorCode) => ups.forEach((upstreamCode) => [0, 1].forEach((d) => [0, 1].forEach((httpFail) => [0, 1].forEach((intentNotExecuted) => [0, 1].forEach((netFail) => {
    const b = { code, errorCode, upstreamCode, data: d ? {} : null, httpFail: !!httpFail, intentNotExecuted: !!intentNotExecuted, netFail: !!netFail }, v = contract.verdict(b); seen.add(v); assert.equal(plain.verdict(b), v, JSON.stringify(b))
  })))))))
  assert.deepEqual([...seen].sort(), ['conflict', 'login', 'off', 'ok', 'refused', 'unknown', 'unsent', 'update'])
})

test('哪一份更旧：两边判得一样', () => {
  const all = [null, { enabled: false }].concat(...[null, 's1', 's2'].map((sessionId) => [0, 1, 2].map((stateVersion) => ({ enabled: true, sessionId, stateVersion })))); let old = 0
  all.filter(Boolean).forEach((a) => all.forEach((b) => { const v = contract.isStale(a, b); old += v ? 1 : 0; assert.equal(plain.isStale(a, b), v, JSON.stringify([a, b])) })); assert.ok(old)
})

test('路上那颗放在哪一段后面：各种正文、各种摆法，两边一个下标', () => {
  const T = (bk) => ({ kind: 'text', bk, text: bk }), done = (n) => ({ kind: 'stopdone', nodeId: 9000 + n }), card = (n, d) => ({ kind: 'stop', nodeId: 9000 + n, done: !!d }), pic = { kind: 'image' }
  const pages = [[], [T('a')], [card(4)], [T('a'), done(3), T('b'), T('c'), card(4), T('d')], [T('a'), done(3), card(4)], [done(3)], [done(2), T('a'), done(3), pic, T('b'), done(4), T('c')], [T('x'), pic, card(5), T('y')], [T('x'), T('y')], [card(4, true), T('x'), card(5)], [done(3), T('b'), T('b')], [T('q'), done(3), { kind: 'divider' }, T('b'), card(4)]]
  const places = [null].concat(...[1, 2, 9, 0, null].map((afterLine) => ['', 'b', '没有'].map((afterKey) => ['', '701', '702'].map((afterChapter) => ({ afterStop: 3, afterLine, afterKey, afterChapter }))))).flat()
  const answers = [[], [{ stop: 3, nodeId: '9003' }], [{ stop: 3, nodeId: 9003 }, { stop: 4, nodeId: '9004' }]], hit = new Set(); let n = 0, kept = 0
  pages.forEach((ps) => places.forEach((p) => answers.forEach((a) => ['', 'mid', 'end'].forEach((canRoll) => [true, false].forEach((over) => ['701', 702].forEach((ch) => {
    const run = { place: p, answers: a, canRoll, road: { over } }, v = place.midAt(run, ps, ch); n += 1; hit.add(v); assert.equal(plain.midAt(run, ps, ch), v, JSON.stringify([run, ps, ch]))
    if (canRoll !== 'mid') [null, { ch: 701, kind: 'text', bk: 'b', n: 0 }, { ch: 701, kind: 'text', bk: 'a', n: 1 }, { ch: '702', kind: 'stopdone', node: '9003', n: 0 }].forEach((q) => { const r = { ...run, mid: { final: true } }, u = place.midAt(r, ps, ch, q); if (q && u >= 0 && v < 0) kept += 1; assert.equal(plain.midAt(r, ps, ch, q), u, JSON.stringify([r, ps, ch, q])) })
  }))))))
  assert.ok(n > 10000); assert.ok(kept > 100, '没比到掷过以后的'); assert.ok(hit.has(-1) && hit.size >= 5, '没比到各种位置')
})

test('背包三格、我的状态、结算：分包没来时用的那份，数和分包里的一样', () => {
  const items = require(path.join(RUN, 'components/panel-items/index.js')), real = require(path.join(RUN, 'components/panel-run/index.js')), build = require(path.join(X, 'pages/playkit/components/proto-sheets/build.js'))
  const nodes = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ nodeId: 9000 + n, name: '第' + n + '站', done: n < 4, picUrl: n === 1 ? 'https://example.com/a.jpg' : '' })), art = () => ''
  let n = 0
  runs.forEach(([name, run]) => [{}, { hp: '生命', luck: '幸运值' }, { hp: '心气', stamina: '脚力', luck: '手气' }].forEach((names) => {
    const base = { names, items: [], clues: [], pendingRows: [] }, a = plain.panelItems.bag(base, run), b = items.bag(base, run, { nodes, chapterId: 701, art }); n += 1
    assert.deepEqual([a.valueRows, a.names], [b.valueRows, b.names], name)
    assert.deepEqual(plain.panelRun.char(run, { names, total: 8, actions: 3 }), real.char(run, { names, total: 8, actions: 3 }), name)
    const src = { nodes, sec: 600, km: '3', right: 9, wrong: 9, hpFull: true, names, achievements: ['第一次走完'], endings: [null, { code: (run.ending || {}).endingId || 'x', title: '结局 · 灯亮了' }] }
    if (!run.tally) return
    const p = plain.panelRun.sheet('recap', build.recapView(src), run, src), q = real.sheet('recap', build.recapView(src), run, src)
    assert.deepEqual([p.score, p.line, p.facts, p.ending, p.chips], [q.score, q.line, q.facts, q.ending, q.chips.filter((c) => c !== '全程一次答对')], name)
    assert.deepEqual(plain.panelRun.sheet('record', build.recordView(src), run, src), real.sheet('record', build.recordView(src), run, src), name)
  }))
  assert.ok(n >= 30)
})

test('按钮和字：每一步都和静态画面的一样', () => {
  const used = new Set()
  const same = (name, run, s) => {
    const v = still({ run, broken: { 'run-duel': 1, 'run-open': 1, 'run-points': 1, 'run-ball': 1 }, step: '', kind: '', visit: 1, ...s }), b = plain.due(run); assert.ok(v && b, name)
    used.add(s.scene + v.do); assert.equal(b.btns[0].t, v.btn, name); assert.equal(b.btns[0].op, v.do, name); if (v.btn2) { assert.equal(b.btns[1].t, v.btn2); assert.equal(b.btns[1].op, v.do2) } else assert.equal(b.btns.length, 1)
    if (v.rows) assert.deepEqual(b.rows.map((r) => r.t), v.rows.slice(0, s.scene === 'ball' ? 1 : 3).map((r) => r.name + ' ' + r.n), name)
    if (v.num !== undefined) { assert.equal(b.num, v.num, name); assert.equal(b.word, v.text, name) } else if (v.text) assert.deepEqual(b.text, v.text.split('\n').filter(Boolean), name)
  }
  runs.forEach(([name, run]) => {
    if (run.phase === 'START') same(name, run, { scene: 'open' })
    else if (run.phase === 'POINTS') same(name, run, { scene: 'points' })
    else if (run.phase === 'ASK') same(name, run, { scene: 'duel', kind: run.end ? 'end' : 'mid' })
    else if (run.phase !== 'DONE' && run.zero.length) same(name, run, { scene: 'ball' })
    else if (run.phase !== 'DONE' && run.canRoll) same(name, run, { scene: 'duel', kind: run.canRoll })
  })
  assert.deepEqual([...used].sort(), ['ballheal', 'duelreroll', 'duelroll', 'openstart', 'pointspoints'])
})

test('作者写了路上不弹的那一站：不弹恢复，要掷的时候先恢复', () => {
  const run = clone(runs.find(([, r]) => r.zero.length && r.phase !== 'DONE' && !r.road.over)[1]); run.place = Object.assign({}, run.place, { noBall: [run.road.now] })
  run.canRoll = ''; assert.equal(plain.due(run), null); run.canRoll = 'mid'; const b = plain.due(run); assert.equal(b.where, 'mid'); assert.equal(b.btns[0].op, 'heal')
})

test('主包这份不同步引用分包，也不用老系统没有的写法', () => {
  ['dice-plain.js', 'dice-run.js'].forEach((f) => { const s = fs.readFileSync(path.join(X, 'pages/play/utils', f), 'utf8'); assert.doesNotMatch(s, /require\(['"][^'"]*playrun/, f); assert.doesNotMatch(s.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /Object\.hasOwn|structuredClone|\.at\(|\.findLast|\.replaceAll/, f) })
})
