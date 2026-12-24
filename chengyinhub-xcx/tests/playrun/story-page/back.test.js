'use strict'
// 按返回（左上角、左边缘侧滑、安卓返回键）先回故事：真故事页 + 真总控。只有在故事里再按，才问要不要离开。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, sleep, X } = require('./kit.js')
const leaving = (w) => !!w.page.data.leavePop.show

test('开局按返回：正文出来，小骰子在第一站前，不问离开；点它接着掷；再按一次返回才问', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await w.enter(); await w.until(() => w.scene === 'open', '开局')
  let left = 0; w.page.goBackDetail = () => { left += 1 }
  w.page.openLeaveConfirm()
  assert.equal(w.page.data.dice.fall.split('#')[0], 'up', '按下去那一刻那一页就开始立起来')
  assert.ok(w.page.data.chapterParas.length, '正文已经在后面了')
  assert.equal(w.stage.c.data.back, true)
  await w.until(() => w.scene === 'story', '回到故事')
  assert.deepEqual([w.page.data.dice.lock, w.page.data.dice.veil, leaving(w), left], [false, false, false, 0])
  const { mid, gate } = w.page.data.dice, last = w.page.data.chapterParas.length - 1
  assert.deepEqual([mid.at, gate, mid.d.kind, mid.d.state], [last, last, 'start', 'idle'])   // 这份样例第一站还没露出来：跟在最后一段后面
  await sleep(60); assert.equal(w.scene, 'story', '不自己再开')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'start', from: null } } }); await w.until(() => w.scene === 'open', '接着开局')
  await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); const n = w.run.start.n
  w.page.openLeaveConfirm(); await w.until(() => w.scene === 'story', '掷完回故事'); assert.equal(w.page.data.dice.mid.d.kind, 'start')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'start', from: null } } }); await w.until(() => w.scene === 'points', '直接分点'); assert.equal(w.run.start.n, n, '掷过的点数还在')
  await w.tap('run-points'); await w.until(() => w.scene === 'story' && w.run.stat, '分完')
  assert.equal(w.page.data.dice.gate, -1); assert.equal(w.page.data.dice.mid, null)
  w.page.openLeaveConfirm(); assert.equal(leaving(w), true, '在故事里再按才问离开')
})

test('小骰子摆在第一站前面那一段；分完点就没有了', () => {
  const { gateAt } = require(path.join(X, 'pages/playrun/story/place.js')), paras = [{ kind: 'text' }, { kind: 'text' }, { kind: 'image' }, { kind: 'game', nodeId: 1 }, { kind: 'text' }]
  assert.equal(gateAt({ enabled: true, phase: 'START' }, paras), 2); assert.equal(gateAt({ enabled: true, phase: 'POINTS' }, paras.slice(3)), 0)
  assert.equal(gateAt({ enabled: true, phase: 'PLAY' }, paras), -1); assert.equal(gateAt({ enabled: true, phase: 'START' }, []), -1)
})

/* ---------- 题：有掷骰、没掷骰都走同一个出口 ---------- */
const PQ = require(path.join(X, 'pages/play/utils/play-quiz.js')), LIVE = require(path.join(X, 'pages/playrun/story/quiz.js'))
function quizPage(stop) {
  const kit = { type: 'qa', sessionId: 7, passed: false }, told = [], closed = []
  const p = Object.assign({ data: { playKit: { show: true, quiz: 'on', kit, readyForBase: false }, quiz: { show: !stop, veil: true, data: {} }, advancedPlay: { node: { nodeId: 11 } }, helpPanel: {} },
    setData(o) { Object.keys(o).forEach((k) => { const a = k.split('.'), z = a.pop(); a.reduce((q, x) => q[x], p.data)[z] = o[k] }) },
    _diceStage: { tell: (n) => told.push(n) }, closePlayKit() { closed.push(1); p._quizShut() } }, PQ.methods(), LIVE.methods({ passed: () => false, lookOf: () => 'stardust', mineMap: () => ({}) }))
  p._quizNow = { key: '11|7', kit, type: 'qa', nodeId: '11', stop, sent: true, hints: [] }
  return { p, told, closed }
}

test('没掷骰的题：立刻开始退场，600 毫秒后才收；连按只算一次；做过的下次还给它', async () => {
  const { p, told, closed } = quizPage(0)
  p._quizHear('keep', { state: { picks: [2, 5] } })
  assert.equal(p._quizBackOut(), true); assert.equal(p._quizBackOut(), true)
  assert.equal(p.data.quiz.data.back, true); assert.equal(closed.length, 0)
  await new Promise((r) => { setTimeout(r, 680) })
  assert.deepEqual([closed.length, p.data.quiz.show, p.data.playKit.quiz, told.length], [1, false, '', 0])
  assert.deepEqual(p._quizKept({ key: '11|7' }), { picks: [2, 5] }); assert.equal(p._quizKept({ key: '12|7' }), null, '别的题拿不到')
})

test('掷骰里的题：请总控退场，它说收好了才收；左上角和返回键一样', async () => {
  const { p, told, closed } = quizPage(3)
  assert.equal(p._quizBackOut(), true); assert.deepEqual(told, ['back']); assert.equal(closed.length, 0)
  p._quizHear('close', {}); assert.equal(closed.length, 1)
  await new Promise((r) => { setTimeout(r, 1050) }); assert.equal(closed.length, 1, '保底那一下不再收第二次')
})

test('已经答对、只差继续的：返回不接，照旧往下讲', () => {
  const { p } = quizPage(0); p.data.playKit.readyForBase = true
  assert.equal(p._quizBackOut(), false)
})
