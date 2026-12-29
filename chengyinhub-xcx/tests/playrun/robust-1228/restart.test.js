'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X, sleep } = require('../story-page/kit.js')
const { visit, legs, again, ms } = require('../story-page/screens.js')
const { opening, mid } = require('../story-page/page-helpers.js')
const writes = w => w.log.filter(s => s.startsWith('POST /api/play/check/run/'))
const server = w => w.call('GET', '/api/play/check/run/state', {}).data

// 不点返回或继续，只带本机持久化和服务端同一局重建页面。
async function restart(t, w) {
  const opts = { user: w.user, store: w.kept(), done: w.done }
  const saved = server(w)
  w.close()
  const n = await open(opts)
  t.after(() => n.close())
  await n.enter()
  await n.until(() => n.run?.sessionId === saved.sessionId && n.scene !== 'boot', '重新读到原局')
  assert.equal(n.run.stateVersion, saved.stateVersion)
  assert.deepEqual(writes(n), [])
  return n
}

test('开局掷出未继续就中断，重进沿用原骰，分点只交一次', async t => {
  const a = await open({ rolls: [15, 8] })
  t.after(() => { if (!a.page._playDisposed) a.close() })
  await a.enter()
  await a.tap('run-duel')
  await a.until(() => a.run.start, '已掷')
  const b = await restart(t, a)
  assert.deepEqual(b.run.start, server(a).start)
  await b.until(() => b.scene === 'points' || b.scene === 'open', '开场或分点')
  if (b.scene === 'open') await b.tap('run-open')
  await b.tap('run-points')
  await b.until(() => b.run.stat, '分点')
  assert.deepEqual(writes(b), ['POST /api/play/check/run/points'])
  const c = await restart(t, b)
  await c.until(() => c.scene === 'story' && c.page.data.chapterFull, '第一章')
  assert.deepEqual(c.run.stat, server(b).stat)
})

test('章末中断，落在下一章可走的站，不重交上一站', async t => {
  const a = await open({ rolls: [15] })
  t.after(() => { if (!a.page._playDisposed) a.close() })
  await opening(a)
  await a.stop()
  await a.stop()
  await a.until(() => a.page._chapterTrailNext, '章末入口')
  a.page.onStoryDone()
  await a.until(() => a.page.data.chapterGate.endOnly, '章末完成')
  const b = await restart(t, a)
  await b.until(() => b.page.data.chapter.id === 702 && b.page.data.chapterParas.length && b.page.data.order === 'read', '第二章')
  assert.equal(b.page.data.nextNode.nodeId, 9003)
  assert.equal(b.page.data.chapterGate.show, false)
  assert.deepEqual(writes(b), [])
})

test('零体力仍能读到最后一站，自动恢复后能掷完；最后一投回执到达即中断也不重掷', async t => {
  const a = await open({ rolls: [14, 19, 20] })
  t.after(() => { if (!a.page._playDisposed) a.close() })
  await opening(a)
  await mid(a)
  const { crossChapter } = require('../story-page/kit.js')
  let empty = 0
  while (a.done.size < 8) {
    if (a.page._chapterTrailNext) await crossChapter(a)
    if (a.run.stat.sta === 0) {
      empty++
      await ms(4200)
      assert.equal(a.scene, 'story')
      assert.ok(a.page.data.chapterParas.length)
      assert.ok(!a.log.includes('view ball'))
    }
    await a.stop()
  }
  assert.ok(empty > 0)
  await a.until(() => a.scene === 'ball', '最后一站弹球')
  assert.equal(a.run.stat.sta, 0)
  const b = await restart(t, a)
  await b.until(() => b.scene === 'ball', '重进恢复')
  await b.tap('run-ball')
  await b.until(() => b.scene === 'story' && b.run.canRoll === 'end', '能最后一掷')
  assert.equal(writes(b).filter(x => x.endsWith('/heal')).length, 1)
  b.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end' } } })
  await b.tap('run-duel')
  await b.until(() => b.run.end?.final, '最后一投已结算')
  const receipt = server(b)
  const c = await restart(t, b)
  await c.until(() => ['read', 'ending'].includes(c.scene), '进入结局')
  assert.deepEqual(c.run.end, receipt.end)
  assert.deepEqual(c.run.card, receipt.card)
  assert.equal(writes(b).filter(x => x.endsWith('/roll')).length, 1)
})

test('结局、护照关闭前后重建页面，编号和奖励不变，重复合上只回一次票夹', async t => {
  const w = await visit({ style: 'paper' }, [])
  t.after(() => w.close())
  await legs(w, ['open', 'points', 'map', 'gate', 'read', 'mid', 'end'])
  await w.until(() => w.page.data.chapter.ending && w.scene === 'read', '结局正文')
  const receipt = server(w)
  await again(w)
  await w.until(() => w.page.data.chapter.ending && w.scene === 'read', '重进结局')
  assert.deepEqual(writes(w), [])
  await legs(w, ['tale'])
  await w.until(() => w.scene === 'passport', '首次护照')
  assert.equal(w.stage.c.data.d['run-passport'].trips[0].serial, receipt.card.serial)
  await again(w)
  await w.until(() => w.scene === 'ending' || w.scene === 'passport', '重进收下纪念处')
  if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => w.scene === 'passport', '打开同一本护照')
  let trips = 0
  global.wx.navigateBack = global.wx.redirectTo = global.wx.reLaunch = o => { trips++; o.success?.() }
  const tag = fs.readFileSync(X + '/pages/playrun/components/run-stage/index.wxml', 'utf8').match(/<run-passport [^>]*>/)[0]
  const close = () => w.stage.c[tag.match(/bind:done="(\w+)"/)[1]]({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} })
  close()
  close()
  await sleep(60)
  assert.equal(trips, 1)
  assert.deepEqual(writes(w), [])
  await again(w)
  await w.until(() => w.scene === 'passport' && w.stage.c.data.d['run-passport']?.seen, '重进是盖过章的护照')
  assert.deepEqual(server(w), receipt)
  assert.deepEqual(writes(w), [])
})

test('护照盖章前后暂停、恢复与连点，重复帧不多盖、不提前合上', () => {
  const dir = X + '/subpackagePass/run-passport/'
  const { createFilm, STAMP, BACK } = require(dir + 'film.js')
  const { measure, fit, FOOT } = require(dir + 'kit.js')
  const Z = measure(390, 844)
  const book = { Z, F: fit(Z, FOOT), ms: require(dir + 'times.js').long('paper', false), sheets: 0, scene() {}, shot() {}, pace() {} }
  let now = 0, id = 0, button, stamps = 0, done = 0
  const frames = new Map()
  const clock = { now: () => now, raf(f) { frames.set(++id, f); return id }, caf(i) { frames.delete(i) } }
  const film = createFilm({ book, clock, on: {
    frame() {}, title() {}, wallet() {}, feel() {}, time() {},
    button(v) { button = v }, sound(s) { if (s === 'stamp') stamps++ }, done() { done++ }
  } })
  function advance() {
    for (let i = 0; i < 600; i++) {
      assert.equal(frames.size, 1)
      const [key, draw] = frames.entries().next().value
      frames.delete(key)
      now += 16
      draw()
    }
  }
  film.run()
  advance()
  for (const expected of [STAMP, BACK]) {
    assert.equal(button, expected)
    const before = film.place
    film.pause()
    now += 30000
    assert.equal(frames.size, 0)
    film.run()
    film.run()
    assert.deepEqual(film.place, before)
    if (expected === STAMP) {
      film.press()
      film.press()
      advance()
    }
  }
  assert.equal(stamps, 1)
  assert.equal(done, 0)
  film.off()
  assert.equal(frames.size, 0)
})
