'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('../story-page/kit')

for (const sky of [true, false]) test((sky ? 'Skyline' : 'WebView') + ' 城市 4/7 重进，上一章仍在，首露就在第二章第五站', async t => {
  let session
  const w = await open({ rolls: [15], look: { style: 'CYBER', palette: 'DEFAULT' }, body(d) {
    d.routeState.sessionId = session
    d.chapters[1].name = '一张车票'
    d.chapters[1].blocks.push(...d.chapters[2].blocks.splice(1, 2))
    d.nodes[4].chapterId = 702
    d.nodes.pop()
  } })
  t.after(() => w.close())
  const first = w.call('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  session = first.data.sessionId
  w.call('POST', '/api/play/check/run/points', { topicId: 1, ...first.data.suggest })
  for (let i = 1; i <= 4; i++) {
    w.call('GET', '/dev/stop', { topicId: 1, stop: i, kind: 'image' })
    w.done.add(i)
  }
  const p = w.page, d = p.data, set = p.setData, query = p.createSelectorQuery
  d.sky = sky
  const events = []
  if (!sky) d.enterIn = { short:true, on:true }
  let y = 0, firstTop, reads = 0
  const seatTop = 2320, limit = seatTop + 180 + 160 - 844
  const move = top => { y = Math.min(limit, top); events.push(['move', y, d.order]) }
  p.setData = function (patch, cb) {
    if (patch.chapterGameAnchor) {
      events.push([patch.chapterGameAnchor, d.dice.seat?.id, d.order])
      // Skyline 只接受已挂载的站卡。WebView 故意忽略首个锚点，必须实测纠正。
      if (sky && patch.chapterGameAnchor === 'nextSeat' && d.dice.seat?.see) move(seatTop - 170)
    }
    if (patch.order === 'read' && firstTop == null) firstTop = seatTop - y
    set.call(this, patch, cb)
  }
  p.createSelectorQuery = () => {
    const q = query.call(p), select = q.select, rect = q.boundingClientRect, exec = q.exec
    let last, cb
    q.select = s => { last = s; return select.call(q, s) }
    q.boundingClientRect = f => { if (last === '#nextSeat') cb = f; return rect.call(q, f) }
    q.exec = f => {
      if (last !== '#nextSeat') return exec.call(q, f)
      if (f && d.order === 'gate') reads++
      const at = { top: seatTop - y, height: 180, bottom: seatTop - y + 180 }
      cb?.(at)
      f?.([{ node: { scrollTo: o => move(o.top) }, scrollTop: y, top: 0, height: 844 }, at])
    }
    return q
  }
  await w.enter()
  await w.until(() => d.order === 'read' && w.scene === 'story', '重进正文')
  await sleep(160)
  t.diagnostic(JSON.stringify({ events, firstTop, finalTop: seatTop - y }))
  assert.equal(d.doneCount, 4)
  assert.equal(d.total, 7)
  assert.equal(d.chapter.name, '一张车票')
  assert.equal(d.chapterPrior.length, 1)
  assert.equal(d.dice.seat.id, 9005)
  assert.ok(d.dice.seat.see && !d.playKit.show)
  assert.ok(firstTop >= 170 && firstTop + 180 <= 844, '揭幕前整张站卡可见')
  assert.equal(seatTop - y, firstTop, '露出后不跳')
  if (!sky) {
    assert.equal(reads,2,'一次纠偏后首次量到整卡就露出')
    // WebView 在滚到底时少了 40 CSS px 垫底，内容会整体下掉约 58px（560 宽）。
    const maxY = Math.max(limit - 40, (d.dice.floor || 0) - 844)
    assert.equal(seatTop - Math.min(maxY,y),firstTop)
    assert.equal(d.chapterGameAnchor,'')
    assert.ok(!events.some(([kind,,order])=>kind==='move' && order==='read'))
  }
  assert.deepEqual(w.page.arrivals, [])
})

test('连续正文点第一章，原局同步不改读点、顶栏和进度，返回接最新站', async t => {
  let session
  const w = await open({ rolls: [15], look: { style: 'CYBER', palette: 'DEFAULT' }, body(d) {
    d.routeState.sessionId = session
    d.chapters[2].blocks.push(...d.chapters.pop().blocks.slice(1, 3))
    d.nodes[6].chapterId = 703
    d.nodes.pop()
  } })
  t.after(() => w.close())
  const first = w.call('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  session = first.data.sessionId
  w.call('POST', '/api/play/check/run/points', { topicId: 1, ...first.data.suggest })
  for (let i = 1; i <= 5; i++) {
    w.call('GET', '/dev/stop', { topicId: 1, stop: i, kind: 'image' })
    w.done.add(i)
  }
  const p = w.page, d = p.data
  await w.enter()
  await w.until(() => d.order === 'read' && w.scene === 'story', '第五站后重开')
  const pick = value => p.onPickChapterAct({ detail: { value } })
  assert.equal(d.doneCount, 5)
  assert.equal(pick(0), true)
  await sleep(45)
  assert.ok(p._readBack)
  assert.equal(d.storyBarTitle, '第1章')
  const before = [d.chapterPrior, d.chapterParas]
  for (const n of [5, 6]) {
    w.done.add(n)
    await p.loadData(false)
    await sleep(60)
    assert.equal(d.doneCount, 5)
    assert.equal(d.storyBarTitle, '第1章')
    assert.equal(d.chapterPrior === before[0] && d.chapterParas === before[1], true)
  }
  assert.equal(pick(2), true)
  await w.until(() => d.doneCount === 6 && d.dice.seat?.id === 9007, '回到最新站')
  assert.ok(!p._readBack && !d.storyBarTitle)
  assert.equal(d.chapter.id, 703)
  assert.equal(d.chapterGameAnchor, 'nextSeat')
  assert.deepEqual(p.arrivals, [])
})

test('首次从第三章选第一章，收起目录不得把旧位置写回', async t => {
  const boot = require('../../../pages/play/utils/play-boot')
  const moves = []
  const p = {
    ...require('../../../pages/play/utils/story-continuous').methods,
    data: { chapterFull: true, chapter: { id: 3 }, chapterPrior: [{ id: 1 }], dice: { on: true, scene: 'story' }, chapterPick: {}, sky: false },
    _storyTop: 1510, _storyAt: Date.now(),
    setData(patch, cb) {
      if ('chapterPick.show' in patch) this.data.chapterPick.show = patch['chapterPick.show']
      cb?.()
    },
    createSelectorQuery() {
      const node = { scrollTo({ top }) { moves.push(top); p._storyTop = top } }
      return {
        select() { return this }, fields() { return this }, boundingClientRect() { return this },
        exec(f) { setTimeout(() => f([{ node, top: 0, height: 904, scrollTop: p._storyTop }, { top: 178 - p._storyTop, height: 80 }]), 3) }
      }
    }
  }
  t.after(() => boot.left(p))
  boot.wrapParaLimit(p)
  p.setData({ 'chapterPick.show': true })
  await sleep(50)
  p._scrollToChapter({ id: 1, title: '第一章' })
  await sleep(550)
  assert.deepEqual(moves, [1510, 8])
})

test('回看只接同局最新版本，换局和离页丢弃待用回包', () => {
  const reading = require('../../../utils/play-reading')
  const applied = []
  const p = { data: { dice: { on: true }, chapterFull: true }, _routeState: { sessionId: 1 }, _readBack: true,
    _isPlayAccountCurrent: () => true, setData(_, cb) { cb() } }
  const push = (version, sessionId = 1) => reading.hold(p, { sessionId, version }, () => applied.push(version))
  for (const n of [2, 4, 3]) assert.ok(push(n))
  reading.leave(p)
  assert.deepEqual(applied, [4])
  p._readBack = true
  assert.ok(push(5))
  assert.equal(push(1, 2), false)
  assert.equal(p._heldRoute, null)
  p._readBack = true
  assert.ok(push(6))
  require('../../../pages/play/utils/play-boot').left(p)
  assert.equal(p._heldRoute, null)
})

test('重铺已报零时首帧即恢复，不等下一次测量，手指按着或未归零时不抢', () => {
  const moves = []
  const p = { ...require('../../../pages/playrun/story/quiz').methods({}),
    data: { quiz: {}, dice: { on: true }, chapter: { id: 2 }, sky: false },
    _quizBox: { scrollTo(o) { moves.push(o.top) } }, _storyTo(node, o) { node.scrollTo(o) }, _quizRects() {} }
  p._storyTop = 813
  p._quizStay(813)
  p._storyTop = 0
  p._storyTouching = true
  p._quizStay(813)
  assert.deepEqual(moves, [])
  p._storyTouching = false
  p._quizStay(813)
  assert.deepEqual(moves, [813])
})
