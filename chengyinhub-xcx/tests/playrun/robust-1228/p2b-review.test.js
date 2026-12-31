'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const H = require('../../helpers/route-playthrough-page.js')
const { createRequestClient } = require('../../../utils/transport/request-client.js')

test('队员回看第一章，放行收回又放行，推进到第三章后退出回看', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  H.installGlobals()
  const requests = []
  const client = createRequestClient({ getBaseUrl: () => '', getUserID: () => 7,
    wxRequest: request => requests.push(request) })
  const app = { globalData: {}, getUserID: () => 7, sendRequest: r => client.send(r) }
  global.getApp = () => app
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  p._playOwner = p._playMember()
  p._boundPlayOwner = () => p._playOwner
  t.after(() => { p._stopLeadPoll(); p._playDisposed = true })
  const nodes = [1, 2, 3].map(id => ({ chapterId: id, nodeId: id, sortId: id, name: '站' + id,
    done: id === 1, hasAdvanced: true }))
  const chapterCards = nodes.map(({ chapterId: id }) => ({ id, title: '章' + id,
    blocks: [{ type: 'text', content: String(id) }, { type: 'node', nodeId: id, locationRequired: false }] }))
  Object.assign(p.data, { nodes, chapterCards, activityId: 10, chapter: p._chapterFromCard(chapterCards[1]) })
  p.data.dice.on = true
  p._routeState = { sessionId: '1', routeMode: 'LINEAR', status: 'ACTIVE', currentNodeId: 2,
    recommendedNodeId: 2, nodeStates: { 1: 'COMPLETED', 2: 'PLAYABLE', 3: 'DISCOVERED_LOCKED' } }
  p._bootDone(nodes)
  p.rebuild()
  const poll = () => {
    const job = p.loadTeamProgress()
    const r = requests.at(-1)
    assert.equal(r.url, '/api/club/lead/team-progress')
    return chapter => {
      const reply = { statusCode: 200, data: { code: 200, data: { exists: true,
        status: 2, total: 2, currentChapterId: chapter, members: [] } } }
      r.success(reply)
      r.complete(reply)
      return job
    }
  }
  await poll()(2)
  assert.equal(p.onPickChapter({ currentTarget: { dataset: { idx: 0 } } }), true)
  assert.equal(p._chapterReadCursor.id, 1)
  const late = poll()
  await poll()(1)
  await late(2)
  assert.ok(p._leadHolds(2))
  await poll()(3)
  assert.equal(p._leadHolds(3), false)
  nodes[1].done = true
  Object.assign(p._routeState, { currentNodeId: 3, recommendedNodeId: 3,
    nodeStates: { 1: 'COMPLETED', 2: 'COMPLETED', 3: 'PLAYABLE' } })
  p.data.chapterCards = chapterCards.map(card => ({ ...card }))
  p.rebuild()
  assert.equal(p.data.chapter.id, 1)
  assert.equal(p.data.nextNode.nodeId, 3)
  assert.equal(p._lastActiveChapterId, 3)
  await p.continueChapterStory()
  assert.equal(p._chapterReadCursor, null)
  assert.equal(p.data.chapter.id, 3)
  assert.deepEqual(p.arrivals, [])
  assert.deepEqual(p.serverLog, [])
  assert.ok(requests.every(r => r.method === 'GET'))
})
