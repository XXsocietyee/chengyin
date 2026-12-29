'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js')
const { layerOf } = require('./order.js')
const xml = require('node:fs').readFileSync(require.resolve('../../../pages/play/dice-card.wxml'), 'utf8')
const go = /class="dc-go dc-action"[^>]*catchtap="(\w+)"/.exec(xml)[1]
const state = '/api/play/check/run/state'

async function resume(t, style, change, ticket = false) {
  let session, release
  const slow = new Promise(resolve => { release = resolve })
  const w = await open({ rolls: [15], look: { style, palette: 'DEFAULT' },
    body: d => { d.routeState.sessionId = session },
    pack: id => id.includes('/playrun/') ? slow : undefined,
    serve(r) {
      if (r.url !== state || !change) return
      const reply = w.call(r.method, r.url, r.data)
      change(reply.data)
      r.success(reply)
      return true
    }
  })
  t.after(() => { w.close(); release() })
  const first = w.call('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  session = first.data.sessionId
  w.call('POST', '/api/play/check/run/points', { topicId: 1, ...first.data.suggest })
  for (const stop of [1, 2]) {
    w.call('GET', '/dev/stop', { topicId: 1, stop, kind: 'image' })
    w.done.add(stop)
  }
  if (ticket) {
    const note = { look: style, short: true, pic: '/ticket.png', go: { x: 1, y: 2, w: 3, h: 4 } }
    require('../../../subpackagePass/enter/run.js').give(note)
    w.app.globalData.enter = { ...note, since: Date.now() }
    w.page._enterStart()
    t.after(() => w.page._enter?.off())
  }
  await w.enter()
  await w.until(() => w.page._diceSoon?.over, '慢分包时先核本局')
  const d = w.page.data
  assert.equal(String(w.page._routeState.sessionId), session)
  const tap = () => w.page[go]({ type: 'tap', currentTarget: { dataset: { nodeid: 9003, ch: d.chapter.id } } })
  return { w, d, tap, release, session }
}

for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) test(style + ' 第三站：分包悬停能读，早按无写入，接回原位置和点数', async t => {
  const { w, d, tap, release, session } = await resume(t, style)
  await w.until(() => layerOf(d) === 'story' && !d.chWait && d.chapterParas.some(p => p.in && p.text), '先露正文', 1400)
  assert.equal(d.dice.ready, false)
  assert.ok(d.dice.lock && d.dice.cards[9003] && d.dice.seat.see)
  const shape = () => [d.chapter.id, d.chapterParas.map(p => [p.kind, p.text, p.nodeId]), d.dice.seat.id, d.dice.seat.h, d.dice.cards[9003].name]
  const before = shape()
  tap(); tap()
  assert.deepEqual(w.page.arrivals, [])
  assert.ok(!d.dice.going)
  const touch = type => w.page.onStationTouch({ type, currentTarget: { dataset: { nodeid: 9003, ch: d.chapter.id } }, touches: [] })
  touch('touchstart')
  const set = w.page.setData
  const layers = []
  w.page.setData = (patch, cb) => { set(patch, cb); layers.push(layerOf(d)) }
  release()
  await w.until(() => w.scene === 'story' && !d.dice.lock, '接回')
  await sleep(80)
  assert.equal(w.run.sessionId, session)
  assert.deepEqual(shape(), before)
  assert.deepEqual([...new Set(layers)], ['story'])
  assert.equal(w.log.filter(x => x === 'GET ' + state).length, 1)
  assert.equal(w.log.some(x => x.startsWith('POST ')), false)
  touch('touchend'); tap()
  await sleep(80)
  assert.deepEqual(w.page.arrivals, [], '按下时还在等分包，松开时不能误进站')
  touch('touchstart'); touch('touchend'); tap(); tap()
  await w.until(() => w.page.arrivals.length, '接回以后可点')
  await sleep(80)
  assert.deepEqual(w.page.arrivals, [9003])
})

test('继续游戏短交接：已核局、正文已到，盖图不等骰子', async t => {
  const { w, d } = await resume(t, 'PAPER', null, true)
  await w.until(() => layerOf(d) === 'story' && !d.chWait, '盖图撤掉', 1400)
  assert.equal(d.dice.ready, false)
  assert.equal(d.nextNode.nodeId, 9003)
})

test('等分包时另一端走过本站，接上后按新版本重读，不能复用旧回执', async t => {
  const { w, d, release } = await resume(t, 'STARDUST')
  await w.until(() => layerOf(d) === 'story', '第三站')
  w.call('GET', '/dev/stop', { topicId: 1, stop: 3, kind: 'image' })
  w.done.add(3)
  w.page.loadData()
  await w.until(() => d.nextNode?.nodeId === 9004, '服务器已在第四站')
  release()
  await w.until(() => w.scene === 'story' && !d.dice.lock, '新局面接回')
  assert.equal(w.run.road.now, 4)
  assert.equal(w.log.filter(x => x === 'GET ' + state).length, 2)
  assert.deepEqual(w.page.arrivals, [])
})

for (const patch of [{ phase: 'ASK' }, { phase: 'POINTS' }, { phase: 'DONE' }, { zero: ['hp'] }, { sessionId: '999' }, { road: { nodeId: '9004' } }]) {
  test('不提前放行 ' + JSON.stringify(patch), async t => {
    const { d } = await resume(t, 'STARDUST', run => Object.assign(run, patch))
    await sleep(100)
    assert.equal(d.order, 'dice')
    assert.notEqual(layerOf(d), 'story')
  })
}

test('正文已露，分包一直不回：保留原站和按钮版重试，迟到分包不能接管', async t => {
  const { w, d, release } = await resume(t, 'STARDUST')
  await w.until(() => layerOf(d) === 'story', '正文', 1400)
  await w.until(() => w.page._plain?.run && !d.dice.lock, '原地走按钮版', 4500)
  release(); await sleep(80)
  assert.ok(!w.stage.c && !d.dice.lock && d.nextNode.nodeId === 9003)
  assert.equal(w.page.arrivals.length, 0)
})
