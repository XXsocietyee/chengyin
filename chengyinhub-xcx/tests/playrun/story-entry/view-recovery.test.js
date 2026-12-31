'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start, again } = require('../story-gate/kit.js')
const resume = require('../../../pages/play/utils/story-resume.js')

function stall(page, reply) {
  const hits = []
  const query = page.createSelectorQuery.bind(page)
  page.renderer = 'skyline'
  wx.getDeviceInfo = () => ({ platform: 'android' })
  page.createSelectorQuery = () => {
    const q = query(), select = q.select.bind(q)
    q.select = sel => {
      if (!['.play', '#lookTx'].includes(sel)) return select(sel)
      hits.push(sel)
      return { boundingClientRect: () => ({ exec(cb) { if (reply && sel === '.play') cb([]) } }) }
    }
    return q
  }
  wx.restartMiniProgram = ({ path }) => { hits.reopen = path }
  return hits
}

test('真实页面判对后断网停帧，重进同局只补一次到站，不重判或消耗第二次开题', async t => {
  const a = await start(t, {}), page = a.page
  page.onStoryDone()
  await a.until(a.can, '开题')
  const scope = page._runSessionScope()
  const hits = stall(page), refresh = page.refreshRouteState
  page.refreshRouteState = () => { a.off = true; return refresh.call(page) }
  await a.give('choice', true)
  await a.until(() => a.ph === 'read', '判对')
  await a.until(() => !!hits.reopen, '确认停帧后请求重开', 7000)
  assert.deepEqual(Array.from(hits), ['.play', '#lookTx', '.play', '#lookTx'])
  assert.match(hits.reopen, /^pages\/play\/index\?/)
  assert.equal(resume.read(scope).owe, '9001')
  assert.equal(a.posts.length, 0)
  const b = await again(t, a, {})
  await b.until(() => b.count() === 1, '同站补交')
  assert.equal(b.page._runSessionScope().routeSessionId, scope.routeSessionId)
  assert.deepEqual(b.posts.map(p => p.nodeId), [9001])
  assert.equal(a.log.filter(x => x.endsWith('/advanced/action')).length, 1)
  assert.deepEqual(b.log.filter(x => /\/(advanced\/action|run\/enter)$/.test(x)), [])
  assert.deepEqual(b.asked, [])
  assert.ok(!resume.read(scope).rescueNode)
})

test('未作答就停帧，回来在原站，不代替玩家开题', async t => {
  const a = await start(t, {}), hits = stall(a.page)
  a.page.onStoryDone()
  await a.until(() => !!hits.reopen, '开题停帧')
  const original = a.srv.sessions[9001].id, run = a.page._runSessionScope().routeSessionId
  const b = await again(t, a, {})
  await b.ready(1)
  assert.equal(b.page._runSessionScope().routeSessionId, run)
  assert.equal(b.page.data.dice.seat.id, 9001)
  assert.equal(b.page.data.chapterGameAnchor, 'nextSeat')
  // peek 用 start 读回上一局，不能另开 session，也不能再次计次或提交。
  assert.equal(b.srv.sessions[9001].id, original)
  assert.equal(b.srv.seq, a.srv.seq)
  assert.equal(b.can(), false)
  assert.deepEqual(b.log.filter(x => /\/(advanced\/action|run\/enter)$/.test(x)), [])
  assert.deepEqual(b.posts, [])
})

test('继续和退回都探测，任一节点及时返回就不重启', async t => {
  const a = await start(t, {}), page = a.page
  page.onStoryDone()
  await a.until(a.can, '开题')
  const hits = stall(page, true)
  await a.give('choice', true)
  await a.go()
  await a.ready(2)
  assert.deepEqual(Array.from(hits), ['.play', '#lookTx', '.play', '#lookTx'])
  assert.ok(!hits.reopen)
  page.goStop(9002)
  await a.until(a.can, '第二题')
  const n = hits.length
  page.onGameStageBack()
  await a.until(() => !a.can() && a.up().seat, '退回故事')
  assert.deepEqual(hits.slice(n), ['.play', '#lookTx'])
  assert.ok(!hits.reopen)
})
