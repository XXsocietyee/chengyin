'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const H = require('../helpers/route-playthrough-page.js')
const read = file => fs.readFileSync(path.join(__dirname, '../../pages/play', file), 'utf8')

// 主文件由总控接线。未合入时在内存里合成，合入后直接执行页面源码。
function wire(js) {
  if (js.includes('nodesFailure.receive(')) return js
  return js.replace("const app = getApp();", "const nodesFailure = require('./utils/nodes-failure.js'); const app = getApp();")
    .replace('successStatusAbnormal: (res) => settle(fromHttpStatusAbnormal(res))',
      'successStatusAbnormal: (res, status) => settle(nodesFailure.failed(url, fromHttpStatusAbnormal(res), res, status))')
    .replace('settle(connectionFailure(failData, status))',
      'settle(nodesFailure.failed(url, connectionFailure(failData, status), failData, status))')
    .replace('if (!res.offlineCopy && !res.netFail && that._routeOfflineCopy)',
      'if (nodesFailure.receive(that, res)) return; if (!res.offlineCopy && !res.netFail && that._routeOfflineCopy)')
    .replace('requestNodes().then(onNodes).catch(() => {',
      'requestNodes().then(onNodes).catch((err) => { const received = that._playLoadSettled === loadEpoch;')
    .replace('if (that._applyFeOfflineCache()) return;',
      'if (nodesFailure.rejected(that, err, received)) return; if (that._applyFeOfflineCache()) return;')
    .replace('if (this._enterAway()) return;', 'if (!this.data.nodeFailure && this._enterAway()) return;')
}

function markup(xml) {
  if (xml.includes('nodes-failure.wxml')) return xml
  return xml
    .replace(/<view class="play-empty"[^>]*><view [^>]+>/, tag => tag.replace('--cyb-ink:#FFFFFF;--cyb-ink-rgb:255,255,255', "{{nodeFailure ? 'position:absolute;--cyb-ink:var(--lk-ink);--cyb-bg:var(--lk-pop);background:var(--lk-pop);border-radius:var(--lk-r);' : '--cyb-ink:#FFFFFF;--cyb-ink-rgb:255,255,255'}}"))
    .replace('<view class="play-empty-card">', '<block wx:if="{{nodeFailure}}"><include src="nodes-failure.wxml" /></block><view wx:else class="play-empty-card">')
    .replace('!xmasFinale.show}}" bind:back="openLeaveConfirm"', '!xmasFinale.show && !nodeFailure}}" bind:back="openLeaveConfirm"')
    .replace('wx:if="{{enterIn.on}}"', 'wx:if="{{enterIn.on && !nodeFailure && !storyOffline}}"')
}

function start() {
  H.installGlobals()
  const requests = []
  const app = getApp()
  app.sendRequest = req => requests.push(req)
  global.getApp = () => app
  const config = H.loadPageConfig(wire(read('index.js')))
  const p = { ...config, data: structuredClone(config.data), setData(patch, cb) {
    for (const [key, value] of Object.entries(patch)) {
      const keys = key.split('.')
      const field = keys.pop()
      keys.reduce((obj, k) => obj[k], this.data)[field] = value
    }
    if (cb) cb.call(this)
  } }
  p.data.topicId = 8
  const cache = require('../../pages/play/utils/route-offline-cache.js')
  const scope = p._runSessionScope()
  const data = { mode: 1, topicId: 8, registered: true, look: { style: 'PAPER' }, diceRun: { enabled: true },
    routeState: { sessionId: '7', currentNodeId: 2, nodeStates: { 1: 'COMPLETED', 2: 'PLAYABLE' } },
    nodes: [{ nodeId: 1, chapterId: 1, done: true }, { nodeId: 2, chapterId: 1 }],
    chapters: [{ chapterId: 1, blocks: [{ type: 'text', content: 'A' }, { type: 'node', nodeId: 2 }, { type: 'text', content: 'B' }] },
      { chapterId: 2, chapterLocked: true, description: 'C' }] }
  const load = async (reply, retry) => {
    if (retry) p.reloadPlay()
    else p.loadData(true)
    assert.equal(requests.length, 1)
    const r = requests.shift()
    assert.equal(r.method, 'GET')
    reply(r)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(requests.length, 0)
    assert.equal(p.data.loading, false)
  }
  return { p, data, scope, cache, load, app }
}

test('连接失败、网关停服和服务异常只读已开放段落，不开局', async () => {
  for (const reply of [r => r.fail({ errMsg: 'offline' }), r => r.successStatusAbnormal({}, 503),
    r => r.success({ code: 500, msg: '服务暂不可用' })]) {
    const { p, data, scope, cache, load } = start()
    assert.ok(cache.save(scope, data))
    await load(reply)
    assert.deepEqual(p.data.nodeFailure.chapters.map(c => c.text), ['A'])
    assert.match(p.data.lookClass, /look--paper/)
    assert.ok(!p.data.dice.on && !p.data.chapterFull && !p.data.nodes.length)
  }
})

test('不同账号、主题、局号和过期副本不能回放，等于同一局才读', async () => {
  for (const mode of ['owner', 'topic', 'run', 'expired', 'hidden', 'same']) {
    const { p, data, scope, cache, load } = start()
    if (mode === 'owner') scope.memberId = 2
    if (mode === 'topic') data.topicId = 9
    if (mode === 'expired') data.expiresAt = Date.now() - 1
    if (mode === 'hidden') data.routeState.nodeStates[2] = 'HIDDEN'
    p.options = { routeSessionId: mode === 'run' ? '8' : '7' }
    assert.ok(cache.save(scope, data))
    await load(r => r.successStatusAbnormal(null, 502))
    assert.equal(p.data.nodeFailure.chapters.length, mode === 'same' ? 1 : 0, mode)
  }
})

test('拒绝访问与会话变更不回退，重试收到拒绝后撤下副本', async () => {
  for (const reply of [r => r.fail({}, 401), r => r.successStatusAbnormal({}, 403),
    r => r.success({ code: 403 }), r => r.fail({ reason: 'sessionChanged' }),
    r => r.success({ code: 500, msg: '无权限' }), r => r.successStatusAbnormal({ code: 402 }, 503),
    r => r.successStatusAbnormal({ data: { playable: false } }, 503)]) {
    const { p, data, scope, cache, load } = start()
    cache.save(scope, data)
    await load(r => r.fail({ errMsg: 'offline' }))
    assert.equal(p.data.nodeFailure.chapters.length, 1)
    await load(reply, true)
    assert.ok(!p.data.nodeFailure && !p.data.chapterFull)
    assert.ok(p.data.emptyTip)
  }
})

test('自由探索按局读取，锁定章节没有正文', async () => {
  for (const sessionId of ['7', '8']) {
    const { p, data, scope, load } = start()
    const free = require('../../pages/play/utils/fe-story-cache.js')
    free.save({ ...scope, routeSessionId: '7' }, { ...data, mode: 2, storyTotal: 2, storyUnlocked: 1 })
    p.options = { sessionId }
    p.rebuild = () => {}
    await load(r => r.successStatusAbnormal({}, 503))
    assert.equal(!!p.data.storyOffline, sessionId === '7')
    if (sessionId === '7') assert.ok(!p.data.chapterCards[1].description)
  }
})

test('没有副本时，按钮与系统返回都回上一页，重试只重读节点', async () => {
  const { p, load } = start()
  await load(r => r.fail({ errMsg: 'offline' }))
  assert.deepEqual(p.data.nodeFailure.chapters, [])
  await load(r => r.successStatusAbnormal({}, 503), true)
  const xml = markup(read('index.wxml'))
  assert.match(xml, /!xmasFinale.show && !nodeFailure}}" bind:back="openLeaveConfirm"/)
  assert.match(xml, /enterIn.on && !nodeFailure/)
  assert.doesNotMatch(xml.match(/<view class="play-back [^>]*pv-ending__back[^>]*>/)[0], /nodeFailure/)
  assert.match(xml, /class="play-empty"[^>]*><view [^>]*position:absolute;--cyb-ink:var\(--lk-ink\)/)
  assert.match(xml, /<include src="nodes-failure.wxml"/)
  const view = read('nodes-failure.wxml')
  assert.match(view, /bindtap="reloadPlay"/)
  assert.match(view, /bindtap="goBackDetail"/)
  assert.match(view, /bind:back="goBackDetail"/)
  let back = 0
  global.getCurrentPages = () => [{}, p]
  wx.navigateBack = () => { back++; p._playDisposed = true }
  p._enterFrom = true
  p.goBackDetail()
  assert.equal(back, 1)
})

test('拒绝后再次断网不能恢复旧内容，其他账号不受影响', async () => {
  const { data, scope, cache, load, p } = start()
  const other = { ...scope, memberId: 2 }
  cache.save(scope, data)
  cache.save(other, data)
  await load(r => r.successStatusAbnormal(null, 403))
  assert.equal(cache.read(scope), null)
  assert.ok(cache.read(other))
  await load(r => r.fail({ errMsg: 'offline' }), true)
  assert.deepEqual(p.data.nodeFailure.chapters, [])
})

test('票夹外观只给本人本主题使用，错误页不启动掷骰', async () => {
  for (const owner of [1, 2]) {
    const { p, app, load } = start()
    app.globalData.enterTicket = { owner, topicId: 8, row: { cmsTopic: { lookJson: { style: 'CYBER' }, diceOn: true } } }
    await load(r => r.successStatusAbnormal(null, 503))
    assert.equal(p.data.lookClass.includes('look--cyber'), owner === 1)
    assert.ok(!p.data.dice.on)
  }
})

test('只读遇到待选分支停止，重试成功清空旧正文', async () => {
  const { p, cache, data, scope, load } = start()
  data.chapters[0].blocks[1] = { type: 'branch' }
  cache.save(scope, data)
  await load(r => r.fail({ errMsg: 'offline' }))
  assert.equal(p.data.nodeFailure.chapters[0].text, 'A')
  await load(r => r.success({ code: 200, data: { nodes: [] } }), true)
  assert.equal(p.data.emptyKind, 'empty')
  assert.ok(!p.data.nodeFailure && !p._routeOfflineCopy)
})
