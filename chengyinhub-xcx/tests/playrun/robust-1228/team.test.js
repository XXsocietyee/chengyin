'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const H = require('../../helpers/route-playthrough-page.js')
const xml = fs.readFileSync(path.join(__dirname, '../../../pages/play/index.wxml'), 'utf8')
const flush = () => new Promise(r => setImmediate(r))
const progress = (chapter, values) => ({ code: 200, data: { exists: true, status: 2, currentChapterId: chapter,
  chapterName: String(chapter), total: 2, members: [], ...values } })

// 两个页面各自持有 app 和请求队列。只在网络边界回放带领场的进度。
function member(t, id) {
  H.installGlobals()
  const requests = []
  const app = { globalData: {}, getUserID: () => id, getAuthorization: () => 'fixture', sendRequest: r => requests.push(r) }
  global.getApp = () => app
  global.getCurrentPages = () => []
  wx.getLocation = o => o.success({ latitude: 0, longitude: 0 })
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  p._playOwner = p._playMember()
  p._boundPlayOwner = () => p._playOwner
  p.data.activityId = 10
  p.data.lead = { exists: true, status: 1, isLeader: id === 1, meArrived: false, total: 2, arrived: 0 }
  p.data.chapterCards = [{ id: 1 }, { id: 2 }]
  t.after(() => p._stopLeadPoll())
  const tap = text => {
    const tag = xml.split('\n').find(line => line.includes('>' + text + '</cy-btn>'))
    const visible = tag.match(/wx:if="\{\{(.+?)\}\}"/)[1]
    assert.ok(new Function('lead', 'return ' + visible)(p.data.lead))
    p[tag.match(/bindtap="(\w+)"/)[1]]()
  }
  const list = op => requests.filter(r => r.url === '/api/club/lead/' + op)
  return { p, tap, list, polls: () => list('team-progress') }
}

test('两人同时双击签到、一人掉线；已签到的人不回退，重连只读队伍进度', async t => {
  const a = member(t, 1), b = member(t, 2)
  for (const m of [a, b]) {
    m.tap('我到了')
    m.tap('我到了')
    assert.equal(m.list('arrive').length, 1)
  }
  a.list('arrive')[0].success({ code: 200 })
  b.list('arrive')[0].fail({ errMsg: 'request:fail' })
  await flush()
  const both = progress(1, { status: 1, arrived: 2, meArrived: true })
  a.polls()[0].success({ ...both, data: { ...both.data, isLeader: true } })
  await flush()
  assert.equal(a.p.data.lead.arrived, 2)
  assert.equal(b.p.data.lead.meArrived, false)
  const pending = b.p.loadTeamProgress()
  b.polls()[0].success(both)
  await pending
  assert.ok(b.p.data.lead.meArrived)
  assert.equal(b.p.data.lead.arrived, 2)
  assert.equal(b.list('arrive').length, 1)
  a.tap('开始行程')
  a.tap('开始行程')
  assert.equal(a.list('start').length, 1)
  a.list('start')[0].success({ code: 200 })
  await flush()
  a.polls()[1].success(progress(1, { isLeader: true }))
  await flush()
  assert.equal(a.p.data.lead.status, 2)
})

test('队伍进度从第二章退回第一章，迟到的旧放行不能重新开放第二章', async t => {
  const m = member(t, 2)
  const cues = []
  m.p.diegetic = text => cues.push(text)
  const load = () => m.p.loadTeamProgress()
  const first = load()
  m.polls()[0].success(progress(2))
  await first
  assert.equal(m.p._leadHolds(2), false)
  const stale = load(), now = load()
  m.polls()[2].success(progress(1, { nextChapterId: 2 }))
  await now
  m.polls()[1].success(progress(2))
  await stale
  assert.equal(m.p.data.lead.currentChapterId, 1)
  assert.ok(m.p._leadHolds(2))
  assert.equal(m.list('unlock-chapter').length, 0)
  assert.deepEqual(cues, [], '退回上一章不能告诉玩家已放行')
  const released = load()
  m.polls()[3].success(progress(2))
  await released
  assert.equal(m.p._leadHolds(2), false)
  assert.deepEqual(cues, ['队长放行了「2」'])
})

test('轮询切后台停止，旧回应不能放行；前台只恢复一条轮询，掉线后退避再接', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const m = member(t, 2), p = m.p
  p.data.chapter = { id: 2 }
  p.data.chapterGate = { show: true, held: true }
  const first = p.loadTeamProgress()
  m.polls()[0].success(progress(1))
  await first
  t.mock.timers.tick(4000)
  assert.equal(m.polls().length, 2)
  p.onHide()
  m.polls()[1].success(progress(2))
  await flush()
  t.mock.timers.tick(12000)
  assert.equal(m.polls().length, 2)
  assert.equal(p.data.chapterGate.held, true)
  p.onShow()
  p.onShow()
  t.mock.timers.tick(4000)
  assert.equal(m.polls().length, 3)
  m.polls()[2].fail({ errMsg: 'request:fail' })
  await flush()
  assert.equal(p.data.leadLoadError, true)
  t.mock.timers.tick(7999)
  assert.equal(m.polls().length, 3)
  t.mock.timers.tick(1)
  assert.equal(m.polls().length, 4)
  m.polls()[3].success(progress(2))
  await flush()
  assert.equal(p.data.leadLoadError, false)
  assert.equal(p.data.chapterGate.held, false)
})
