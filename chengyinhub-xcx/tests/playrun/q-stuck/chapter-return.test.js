'use strict'
// 只用合成站点。把第 5 站排在第二章末，和默认每章两站的样例分开测。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const tail = require('../../../pages/play/utils/story-tail.js')

function reader(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const moves = [], box = { scrollTop: 3300, bottom: 800, height: 800, width: 390, node: { scrollTo: (o) => moves.push(o.top) } }
  const p = Object.assign(tail.methods(), {
    data: { sky: true, dice: { on: true }, chapterFull: true, chapter: { id: 3 }, quiz: {}, playKit: {} },
    _sky: true, _storyTop: 3300, _storyAt: Date.now(), moves, box,
    setData(d, cb) {
      for (const k in d) {
        if (k.startsWith('dice.')) this.data.dice[k.slice(5)] = d[k]
        else this.data[k] = d[k]
      }
      if (cb) cb()
    },
    createSelectorQuery() {
      let sel
      const q = { select(s) { sel = s; return q }, fields: () => q, boundingClientRect: () => q,
        exec(f) {
          if (sel === '#storyTail') f([{ top: 3000 - p._storyTop, height: p.data.tail }])
          else p.reply = () => f([box])
        } }
      return q
    },
  })
  p._tailOn()
  return p
}

for (const key of ['lock', 'veil']) test('量章底途中盖上又立刻返回，迟到的框不滚动，下一次照常收空白 ' + key, (t) => {
  const p = reader(t)
  p.setData({ 'dice.mid': null })
  t.mock.timers.tick(80)
  const late = p.reply
  p.setData({ ['dice.' + key]: true })
  p.setData({ ['dice.' + key]: false })
  late()
  assert.deepEqual(p.moves, [])
  assert.equal(p.data.tail, tail.TALL)
  t.mock.timers.tick(80)
  assert.notEqual(p.reply, late)
  p.reply()
  assert.deepEqual(p.moves, [2198])
})

test('快滑时滚动区不回话，不能把之前的章底和 240 毫秒以后的滚动位置相加', (t) => {
  const p = reader(t)
  p._tailBox = p.box
  p.setData({ 'dice.end': null })
  t.mock.timers.tick(80)
  p._storyTop += 950
  t.mock.timers.tick(240)
  assert.deepEqual(p.moves, [2198])
})

test('等滚动区回话时已经滑回正文，不再往上拽', (t) => {
  const p = reader(t)
  p._tailBox = p.box
  p.setData({ 'dice.end': null })
  t.mock.timers.tick(80)
  p._storyTop = 1600
  t.mock.timers.tick(240)
  assert.deepEqual(p.moves, [])
})

test('上一站的下滚测量在换章或手动滑动之后才到，不拉回旧位置', (t) => {
  const p = reader(t)
  p._flowAfterDone = require('../../../pages/play/utils/flow-walk.js').methods({})._flowAfterDone
  p._quizPin = () => false
  p.data.nodes = [{ chapterId: 3, done: false }]
  p._flowAfterDone(true)
  p.data.nodes[0].done = true
  p._flowAfterDone(false)
  p.data.chapter.id = 4
  p.reply()
  assert.deepEqual(p.moves, [])
  p.data.nodes = [{ chapterId: 4, done: false }]
  p._flowAfterDone(true)
  p.data.nodes[0].done = true
  p._flowAfterDone(false)
  p._storyTouchAt = Date.now()
  p.reply()
  assert.deepEqual(p.moves, [])
})

test('章名已开始飞，玩家又滑动抬手，立即露出原位章名，不把滑动算成点按', (t) => {
  const p = reader(t)
  p._wayDone = require('../../../pages/playrun/story/way.js').methods({})._wayDone
  p.data.dice.fly = { fly: { to: { x: 30, y: 170 } } }
  p._wayT = setTimeout(() => p._wayDone(), 800)
  require('../../../pages/play/utils/play-look.js').methods().skipReveal.call(p)
  assert.equal(p.data.dice.fly, null)
  assert.equal(p._wayT, null)
  assert.equal(p.data.readSkip, undefined)
})

test('跳过路上骰，做完第 5 站自动进第三章，收恢复球后直去末站，补掷后能开最后一掷', async (t) => {
  const { open, X, sleep } = require('../m7-bag/kit.js'), { component } = require('../story-page/mount.js')
  const w = await open({ rolls: [15, 19, 18], body(d) {
    const second = d.chapters[1]
    second.blocks.push(...d.chapters[2].blocks.splice(1, 2))
    d.nodes[4].chapterId = second.chapterId
  } })
  t.after(() => w.close())
  const p = w.page, d = p.data
  await w.enter(); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points')
  await w.until(() => w.scene === 'story', '开章')
  await w.stop(); await w.stop()
  p.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: null } } })
  await w.until(() => d.chapter.id === 702 && !p._wayT, '点进第二章')
  await w.stop(); await w.stop(); await w.stop()
  assert.equal(d.chapter.id, 702)
  assert.equal(d.dice.way.way.slow, true)
  const c = component(path.join(X, 'pages/playrun/components/story-side/index'), { show: true, data: d.dice.way, reduced: true })
  const eyes = {}
  c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(s, f) { eyes[s] = f }, disconnect() {} })
  c.createSelectorQuery = () => { let send; const q = { select: () => q, fields(o, f) { send = f; return q }, exec: () => send(null) }; return q }
  c.on.act = (e) => p.onDiceAct(e)
  c.up()
  try {
    await w.until(() => eyes['.sd__end'], '章底观察器')
    eyes['.sd__end']({ intersectionRatio: 0 })
    eyes['.sd__end']({ intersectionRatio: 1 })
    await w.until(() => d.chapter.id === 703 && !p._wayT, '自动进入第三章')
    assert.equal(d.dice.mid.d.state, 'idle')
  } finally { c.gone() }
  await w.stop()
  p.onDiceAct({ detail: { type: 'next', payload: { kind: 'next', from: null } } })
  await w.until(() => d.chapter.id === 704 && !p._wayT, '点进第四章')
  const beforeZero = w.log.length
  await w.stop()
  await w.until(() => w.run.zero.includes('sta') && d.chapterFull && !d.chapterGate.show, '体力归零留在第四章')
  // 驱动没有视口，给正文实测入口提供可见行，由页面决定是否显形。
  const queryRows = wx.createSelectorQuery
  wx.createSelectorQuery = () => {
    const q = { in: () => q, select: () => q, selectAll: () => q, boundingClientRect: () => q,
      exec: cb => cb([{ top: 0, bottom: 800, height: 800 }, d.chapterParas.map((_, i) => ({ top: 100 + 90 * i, bottom: 180 + 90 * i, height: 80 }))]) }
    return q
  }
  try { p._settleStory() } finally { wx.createSelectorQuery = queryRows }
  const text = d.chapterParas.filter(row => row.kind === 'text')
  assert.ok(text.length && text.every(row => row.in), '先读完正文')
  await sleep(400) // 快钟走过 4 秒，超过原先的自动弹球时间
  assert.equal(w.scene, 'story')
  assert.equal(w.stage.c.kids['run-ball'], undefined)
  assert.ok(!w.log.slice(beforeZero).includes('view ball'), '读正文途中不能弹球')
  assert.equal(w.op('heal'), 0)
  p.openThemeBackpack()
  assert.equal(d.themeBackpackOpen, true)
  assert.equal(w.press('HEAL'), true)
  await w.until(() => w.scene === 'ball' && w.stage.c.kids['run-ball']?.data.canTap, '玩家主动恢复后出现弹球按钮')
  await w.tap('run-ball')
  await w.until(() => w.scene === 'story', '收球')
  assert.equal(w.op('heal'), 1)
  assert.ok(w.run.stat.sta > 0)
  await w.stop()
  assert.equal(d.chapter.id, 704)
  assert.equal(d.allDone, true)
  const roll = (kind) => p.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } })
  roll('mid')
  await w.tap('run-duel'); await w.until(() => w.run.mid, '补掷')
  if (!w.run.mid.final) await w.tap('run-duel', 1)
  await w.tap('run-duel')
  await w.until(() => w.scene === 'story' && d.dice.end && d.dice.end.state === 'idle', '末站恢复')
  assert.equal(d.chapter.id, 704)
  // 正文点按的滚动区查询迟到，返回时最后一掷已锁住列表。
  const query = p.createSelectorQuery, moves = []
  let late
  p.createSelectorQuery = () => {
    const q = { select: () => q, fields: () => q, exec: (f) => { late = f } }
    return q
  }
  try { p.onStoryTap({ target: { dataset: {} }, detail: { y: 300 } }) } finally { p.createSelectorQuery = query }
  assert.equal(typeof late, 'function')
  roll('end')
  await w.until(() => w.scene === 'duel', '最后一掷')
  assert.ok(d.dice.lock)
  late([{ scrollTop: 700, height: 800, scrollHeight: 3500, node: { scrollTo: (o) => moves.push(o.top) } }])
  assert.deepEqual(moves, [])
  await w.tap('run-duel')
  await w.until(() => w.run.end, '最后一掷回执')
})

test('第一题首次绘制超时，回退面板仍在第一站，不算完成或滑到章底', async (t) => {
  const { start, sleep } = require('./kit.js')
  const w = await start({ kinds: ['choice'], cut: true }), p = w.page
  t.after(() => w.close())
  await w.opening()
  w.clear()
  p.setData({ reducedMotion: false })
  // 只在这个合成场景模拟同步挂载耗时。正常的 end.test.js 仍按原钟等题打开。
  const watch = p._quizWatch
  t.mock.method(p, '_quizWatch', function (q) {
    assert.equal(w.scene, 'quiz')
    assert.equal(w.done.size, 0)
    assert.equal(w.lag, 0)
    assert.equal(this._storyTapStale(this.data.chapter.id), true)
    q.at -= 2650
    return watch.call(this, q)
  }, { times: 1 })
  await w.at(1)
  w.read(1)
  await sleep(60)
  p.onStoryTap({})
  await w.until(() => w.log.includes('page question-closed'), '首题绘制超时回退')
  assert.equal(w.scene, 'story')
  assert.ok(w.old() && w.kit.show)
  assert.equal(w.done.size, 0)
  assert.equal(String(p.data.chapter.id), '701')
  assert.equal(w.log.includes('way next'), false)
  assert.ok(!p.data.dice.way && !p.data.dice.fly)
})
