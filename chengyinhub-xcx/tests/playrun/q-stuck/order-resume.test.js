'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep } = require('../m7-q/kit.js')
const resume = require('../../../pages/play/utils/story-resume.js')

// 用现有规则走完前三站。七站星尘，第四站排序，保留同一局的服务端会话和本地记录。
async function route() {
  const w = await open({ dice: true, kinds: ['order'], rolls: [15] })
  await w.opening()
  for (const n of w.page.data.nodes.slice(0, 3)) w.receive(n.nodeId)
  const saved = { user: w.user, done: w.done, runKey: w.run.sessionId, store: w.kept(), sessions: {} }
  w.close()
  return saved
}

async function resumeAtFour(saved) {
  const { user, done, store, runKey } = saved
  const w = await open({ dice: true, kinds: ['order'], user, done, store, body(d) {
    d.runKey = d.routeState.sessionId = runKey
    d.routeState.configVersion = 1
    const last = d.nodes.pop()
    const end = d.chapters.at(-1)
    end.blocks = end.blocks.filter(b => b.nodeId !== last.nodeId)
    delete d.routeState.nodeStates[last.nodeId]
  } })
  Object.assign(w.srv.sessions, saved.sessions)
  const p = w.page, d = p.data, send = w.app.sendRequest
  // 通用宿主默认给非数字局号。用规则服务器的真实局号贯通存储、路线与开题。
  const scope = { ...p._runSessionScope(), routeSessionId: runKey }
  p._runSessionScope = () => scope
  const events = [], entries = []
  let left = false
  global.wx.reLaunch = () => { left = true }
  w.app.sendRequest = r => {
    if (r.url.endsWith('/enter')) {
      const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
      const q = p._quizNow
      const matched = events.includes('state') && q?.up && q.nodeId === String(data.nodeId) &&
        q.kit.type === data.kit && String(q.kit.sessionId) === String(data.gameId) && q.kit.version === data.gameVersion
      events.push(matched ? 'matched' : 'early')
      entries.push(data)
      return setImmediate(() => r.success(matched && w.accept
        ? { code: 200, data: { diceAttempts: entries.length } } : { code: 400 }))
    }
    if (r.url.endsWith('/run/state')) return send({ ...r, success(res) {
      events.push('state')
      res.data.stat.sta = 0
      res.data.zero = ['sta']
      r.success(res)
    } })
    return send(r)
  }
  await w.enter()
  await sleep(160)
  return Object.assign(w, {
    events, entries, readSave: () => resume.read(scope),
    async play() {
      p.onSeatGo({ currentTarget: { dataset: { nodeid: d.nextNode.nodeId, ch: d.chapter.id } } })
      await w.until(() => w.ph === 'play' && p._quizNow?.up, '当前排序题可作答')
      await sleep(50)
      assert.equal(p._quizNow.kit.type, 'sort')
    },
    leave() {
      p.openLeaveConfirm()
      assert.equal(d.leavePop.show, true)
      p.onLeaveConfirm({ detail: { value: 1 } })
      assert.ok(left)
      w.hide()
      p.onUnload()
      saved.store = w.kept()
      saved.sessions = w.srv.sessions
      w.close()
    },
  })
}

async function oldRecord() {
  const saved = await route(), w = await resumeAtFour(saved)
  for (let i = 0; i < 3; i++) {
    await w.play()
    w.page.onCardSystemBack({})
    await w.until(() => w.scene === 'story' && !w.page.data.advancedPlay.show, '退题回正文')
    await sleep(40)
  }
  const { questionOpen, questionEntries, openNodeId } = w.readSave()
  assert.equal(openNodeId, '')
  assert.equal(questionOpen.kit, 'sort')
  assert.equal(questionEntries.length, 3)
  assert.equal(new Set(questionEntries.map(e => e.entryId)).size, 3)
  w.leave()
  return { saved, questionOpen, questionEntries }
}

test('体力为零，排序退出再离开：十次续玩正文与第四站可见，匹配前不重送旧进入记录', async () => {
  const { saved, questionOpen, questionEntries } = await oldRecord()
  const early = []
  for (let i = 0; i < 10; i++) {
    const w = await resumeAtFour(saved), d = w.page.data
    assert.equal(w.scene, 'story')
    assert.equal(d.nextNode.nodeId, d.nodes[3].nodeId)
    assert.equal(w.run.road.now, 4)
    assert.deepEqual(w.run.zero, ['sta'])
    assert.ok(!w.log.some(s => s.startsWith('view ball')))
    assert.ok(!d.quiz.veil && !d.quiz.lock && !d.playKit.show && !d.dice.lock && !d.dice.veil)
    assert.ok(d.chapterFull && w.paras().some(x => x.kind === 'text' && x.in))
    assert.equal(d.doneCount, 3)
    assert.equal(d.nodes.length, 7)
    assert.equal(d.dice.seat.id, d.nodes[3].nodeId)
    assert.ok(d.dice.seat.see && d.dice.cards[d.dice.seat.id] && !d.dice.cards[d.dice.seat.id].done)
    assert.deepEqual(w.readSave().questionEntries, questionEntries)
    assert.deepEqual(w.readSave().questionOpen, questionOpen)
    assert.equal(w.arrived, undefined)
    assert.ok(!w.srv.sent.some(([op]) => op === 'action' || op === 'start'))
    assert.ok(w.events.includes('state'))
    early.push(w.events.filter(e => e === 'early').length)
    w.leave()
  }
  assert.deepEqual(early, Array(10).fill(0))
  const w = await resumeAtFour(saved)
  w.accept = true
  await w.play()
  const ids = w.entries.map(e => e.entryId)
  // 三条原号补送；玩家本次明确点开只登记一个新编号。
  assert.equal(ids.length, 4)
  assert.equal(new Set(ids).size, ids.length)
  for (const old of questionEntries) {
    const sent = w.entries.find(e => e.entryId === old.entryId)
    assert.equal(sent.openId, old.openId)
    assert.equal(sent.gameVersion, old.gameVersion)
  }
  assert.equal(w.readSave().questionEntries.length, 0)
  await w.give('order', true)
  await w.go()
  await w.until(() => w.done.has(4), '第四站只完成一次')
  assert.deepEqual(w.arrived, [4])
  w.close()
})

test('排序重开时服务端版本前进：旧编号留在原队列，不改版本补发或随新回执删除', async () => {
  const { saved, questionOpen, questionEntries } = await oldRecord()
  const game = saved.sessions[questionOpen.nodeId]
  game.version += 1
  const w = await resumeAtFour(saved)
  w.accept = true
  await w.play()
  assert.equal(w.entries.length, 1)
  assert.equal(w.entries[0].gameVersion, game.version)
  assert.ok(!questionEntries.some(e => e.entryId === w.entries[0].entryId))
  assert.deepEqual(w.readSave().questionEntries, questionEntries)
  assert.equal(w.arrived, undefined)
  w.close()
})
