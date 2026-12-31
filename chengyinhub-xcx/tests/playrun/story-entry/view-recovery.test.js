'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { start, open } = require('../story-gate/kit.js')
const resume = require('../../../pages/play/utils/story-resume.js')

const playRestart = require('../../../pages/play/utils/play-restart')
const restart = require('../../../utils/play-restart')

// 模拟整个 JS 进程被替换，仅保留磁盘和假服务器。先从首页走接续，再让真实页面读节点。
async function reboot(t, a, ended = false) {
  const store = a.kept()
  a.close()
  const b = await open({ user: a.user, done: a.done, keys: a.keys, store, body: ended ? d => { d.routeState.status = 'COMPLETED' } : a.body, kinds: a.kinds })
  t.after(() => b.close())
  b.srv.sessions = a.srv.sessions; b.srv.seq = a.srv.seq
  b.app.getUsageConsent = () => ({ granted: () => true })
  let url
  wx.redirectTo = o => { url = o.url }
  wx.reLaunch = o => { url = o.url }
  restart.launch(b.app, wx, { path: 'pages/index/index' })
  assert.ok(restart.forward(b.app, wx))
  assert.equal(url, '/pages/play/index')
  b.page._restartRun = playRestart.enter(b.app, wx, {})
  assert.ok(b.page._restartRun)
  await b.enter()
  if (ended) assert.equal(url, '/pages/index/index')
  else assert.notEqual(url, '/pages/index/index')
  assert.equal(b.page._restartRun, null)
  return b
}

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
      return { boundingClientRect: () => ({ exec(cb) { if (reply && sel === '.play' && !hits.frozen) cb([]) } }) }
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
  assert.deepEqual(hits.slice(0, 2), ['.play', '#lookTx'])
  assert.deepEqual(hits.slice(-2), ['.play', '#lookTx'])
  assert.ok(hits.length >= 4 && hits.slice(2, -2).every(sel => sel === '.play'))
  assert.equal(hits.reopen, 'pages/index/index')
  assert.equal(resume.read(scope).owe, '9001')
  assert.equal(a.posts.length, 0)
  const b = await reboot(t, a)
  await b.until(() => b.count() === 1, '同站补交')
  assert.equal(b.page._runSessionScope().routeSessionId, scope.routeSessionId)
  assert.deepEqual(b.posts.map(p => p.nodeId), [9001])
  assert.equal(a.log.filter(x => x.endsWith('/advanced/action')).length, 1)
  assert.deepEqual(b.log.filter(x => /\/(advanced\/action|run\/enter)$/.test(x)), [])
  assert.deepEqual(b.asked, [])
  assert.ok(!wx.getStorageSync('cy_play_restart'))
})

test('未作答就停帧，回来在原站，不代替玩家开题', async t => {
  const a = await start(t, {}), hits = stall(a.page)
  a.page.onStoryDone()
  await a.until(() => !!hits.reopen, '开题停帧')
  const original = a.srv.sessions[9001].id, run = a.page._runSessionScope().routeSessionId
  const b = await reboot(t, a)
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
  assert.deepEqual(hits.slice(0, 2), ['.play', '#lookTx'])
  assert.deepEqual(hits.slice(-2), ['.play', '#lookTx'])
  assert.ok(hits.length >= 4 && hits.slice(2, -2).every(sel => sel === '.play'))
  assert.ok(!hits.reopen)
  page.goStop(9002)
  await a.until(a.can, '第二题')
  const n = hits.length
  page.onGameStageBack()
  await a.until(() => !a.can() && a.up().seat, '退回故事')
  assert.deepEqual(hits.slice(n), ['.play', '#lookTx'])
  assert.ok(!hits.reopen)
})

test('重启时原局已结束，读完节点即回首页，不开题、不提交、不重试', async t => {
  const a = await start(t, {}), hits = stall(a.page)
  a.page.onStoryDone()
  await a.until(() => !!hits.reopen, '开题停帧')
  const b = await reboot(t, a, true)
  assert.ok(!restart.forward(b.app, wx))
  assert.deepEqual(b.log.filter(x => /\/(advanced\/(start|action)|run\/enter)$/.test(x)), [])
  assert.deepEqual(b.posts, [])
})

test('WebView 进题先回、出题后停，原站接续不重开不代答', async t => {
  const a = await start(t, {}), hits = stall(a.page, true)
  a.page.renderer = 'webview'
  a.page.onStoryDone()
  await a.until(a.can, '首轮有回调且题已能操作')
  assert.deepEqual(hits.slice(0, 2), ['.play', '#lookTx'])
  hits.frozen = true
  const n = hits.length
  await a.until(() => !!hits.reopen, '开题后停帧')
  assert.deepEqual(hits.slice(n), ['.play', '.play'])
  const b = await reboot(t, a)
  await b.ready(1)
  assert.equal(b.page.data.dice.seat.id, 9001)
  assert.equal(b.srv.seq, a.srv.seq)
  assert.deepEqual(b.log.filter(x => /\/(advanced\/action|run\/enter)$/.test(x)), [])
})
