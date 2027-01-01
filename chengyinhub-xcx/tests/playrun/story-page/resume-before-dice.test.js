'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('./kit.js')
const { layerOf } = require('./order.js')
const xml = require('node:fs').readFileSync(require.resolve('../../../pages/play/dice-card.wxml'), 'utf8')
const go = /class="dc-go dc-action"[^>]*catchtap="(\w+)"/.exec(xml)[1]
const state = '/api/play/check/run/state'

async function resume(t, style, change, ticket = false, before) {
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
  if (before) before(w)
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

test('第三站续玩：已走站不再查本地门，同一次铺章只过一次续玩存储', async t => {
  let phase = '', checks = 0, reads = 0
  const { w, d, release } = await resume(t, 'STARDUST', null, false, w => {
    const p = w.page
    for (const name of ['_orderOpened', 'openChapterFull']) {
      const original = p[name]
      p[name] = function (...args) {
        const before = phase
        phase = name
        try { return original.apply(this, args) } finally { phase = before }
      }
    }
    const get = wx.getStorageSync
    wx.getStorageSync = key => {
      if (key.startsWith('cy_story_resume:')) {
        if (phase === '_orderOpened') checks++
        if (phase === 'openChapterFull') reads++
      }
      return get(key)
    }
  })
  await w.until(() => layerOf(d) === 'story' && !d.chWait, '读第三站')
  assert.ok(d.dice.cards[9003] && d.chapterParas.some(p => p.in && p.text))
  assert.deepEqual({ checks, reads }, { checks: 0, reads: 1 })
  release()
  await w.until(() => w.scene === 'story', '舞台接回')
  for (const url of [state, '/api/play/nodes']) assert.equal(w.log.filter(k => k === 'GET ' + url).length, 1)
})

test('只在同步铺章中复用同一局，换号、写、清、读失败和下个回调都重新读', async t => {
  const sr = require('../../../pages/play/utils/story-resume.js')
  const a = { memberId: 1, topicId: 1, routeSessionId: 'a' }
  const other = { ...a, memberId: 2 }, next = { ...a, routeSessionId: 'b' }
  const old = global.wx, disk = new Map()
  t.after(() => { global.wx = old })
  let error = true, reads = 0
  global.wx = {
    getStorageSync(k) { reads++; if (error) { error = false; throw Error('暂不可读') } return disk.get(k) },
    setStorageSync(k, v) { disk.set(k, v) }, removeStorageSync(k) { disk.delete(k) },
  }
  disk.set(sr.draftKey(a, 1).slice(0, -3), { runId: 'a', gates: [701] })
  sr.duringChapter(() => {
    assert.deepEqual(sr.read(a), {})
    assert.deepEqual(sr.read(a).gates, [701])
    assert.deepEqual(sr.read({ ...a }).gates, [701])
    assert.equal(reads, 2)
    assert.deepEqual(sr.read(other), {})
    assert.deepEqual(sr.read(next), {})
    sr.patch(a, { typed: ['x'] })
    assert.deepEqual(sr.read(a).typed, ['x'])
    assert.deepEqual(sr.read(a).gates, [701])
    sr.clear(a)
    assert.deepEqual(sr.read(a), {})
  })
  assert.throws(() => sr.duringChapter(() => { sr.read(a); throw Error('退出') }), /退出/)
  const before = reads
  await Promise.resolve()
  sr.read(a); sr.read(a)
  assert.equal(reads, before + 2)
})

for (const delay of ['清单回调', '校验分包']) test('续玩不画开场底，首行后仍接回真实清单并区分耗时：' + delay, async t => {
  let reply, allow, asked = 0
  const pending = new Promise(resolve => { allow = resolve })
  t.after(allow)
  const marks = []
  const { w, d } = await resume(t, 'STARDUST', null, false, w => {
    w.app.globalData._firstClock = { mark(k) { marks.push(k) }, stop() {} }
    // 每例隔离飞越模块缓存，用真正的清单请求回调和校验，仅控制分包何时交付。
    const file = require.resolve('../../../pages/play/utils/play-fly.js')
    const req = require('node:module').createRequire(file), m = {}
    req.async = async id => {
      if (id.endsWith('/fly-geo.js')) { asked++; await pending }
      return req(id)
    }
    new Function('require', 'module', require('node:fs').readFileSync(file, 'utf8'))(req, m)
    w.page._flyPrep = m.exports.methods()._flyPrep
    wx.request = opt => {
      if (!opt.url.includes('/maps/')) return
      reply = () => {
        const path = w.page.data.nodes.map((_, i) => [i * 10, i * 10])
        opt.success({ statusCode: 200, data: { W: 200, H: 200, path, stops: path.map((p, i) => [...p, i]) } })
      }
      if (delay === '校验分包') reply()
    }
  })
  await sleep(260)
  assert.equal(layerOf(d), 'story')
  assert.ok(!d.chWait && d.chapterParas.some(p => p.in && p.text))
  assert.equal(asked, delay === '校验分包' ? 1 : 0)
  assert.equal(w.page._flyDrawn, false, '超过两秒也不启动开场画布')
  assert.equal(marks.includes('mapReply'), asked === 1)
  assert.ok(!marks.includes('mapGeo'))
  if (!asked) reply()
  allow()
  await w.until(() => w.page._stationMap?.layout?.baked, '站卡收到清单')
  assert.ok(marks.indexOf('mapReply') >= 0 && marks.indexOf('mapGeo') > marks.indexOf('mapReply'))
  assert.equal(w.page._flyLayout, w.page._stationMap.layout)
  assert.equal(asked, 1)
  assert.equal(layerOf(d), 'story')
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

test('WebView 票夹预排当章到第四站，页面首批铺好席位，不重取局状态', async t => {
  let sessionId
  const w = await open({ rolls:[15], look:{style:'SURVIVAL'}, body:d=>{d.routeState.sessionId=sessionId} })
  t.after(()=>{ w.page._enter?.off(); w.close() })
  const first = w.call('POST','/api/play/check/run/start',{topicId:1,pet:'peng'})
  sessionId = first.data.sessionId
  w.call('POST','/api/play/check/run/points',{topicId:1,...first.data.suggest})
  for(const stop of [1,2,3]) {
    w.call('GET','/dev/stop',{topicId:1,stop,kind:'image'})
    w.done.add(stop)
  }
  const ask = url => new Promise(success=>w.app.sendRequest({url,method:'GET',data:{topicId:1,pet:'peng',sessionId},success}))
  const record = { owner:'1', topicId:'1', at:Date.now(), epoch:'0', generation:'0', sessionId,
    nodes:ask('/api/play/nodes'), state:ask(state) }
  const ahead = require('../../../subpackagePass/enter/ahead')
  await ahead.prepare('SURVIVAL',record,()=>true,()=>{},()=>{})
  assert.equal(String(record.draft?.seat),'9004')
  assert.deepEqual([...record.draft.lines.keys()],['第2章开头。','走过第3站。\n往前走。'])
  const hits = t.mock.method(record.draft.lines,'get')
  const note = {look:'SURVIVAL',short:true,pic:'',go:{x:1,y:2,w:3,h:4}}
  require('../../../subpackagePass/enter/run').give(note)
  Object.assign(w.app.globalData,{recordSoon:record,enter:{...note,since:Date.now()}})
  const p = w.page
  p._enterStart()
  await w.enter()
  await w.until(()=>p.data.order==='read'&&p.data.dice.seat?.see,'原站')
  assert.equal(w.log.filter(v=>v==='GET '+state).length,1)
  assert.equal(String(p.data.dice.seat.id),'9004')
  assert.ok(hits.mock.callCount()>=2)
  assert.ok(p.data.chapterParas.some(row=>row.text?.includes('往前走')))
  assert.ok(!p._draft && !record.draft)
})
