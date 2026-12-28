'use strict'
const test = require('node:test')
const { start, sleep, KINDS, X } = require('../q-stuck/kit.js')

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const host = require('../../helpers/route-playthrough-page.js')
const { createEnv } = require('../pet/lib/host.js')

// 总控接线，仅内存编译。每处必须唯一，接完后直接跑落盘源码。
const wiring = [
  ["const diceEntry = require('./utils/dice-question-entry.js');", "const diceEntry = require('./utils/dice-question-entry.js');\nconst direct = require('./utils/direct-question.js');"],
  ['if (activeDone) {', 'if (activeDone && !direct.holding(this)) {'],
  ['if (this._applyR5AdvancedView(view))', 'if (this._applyR5AdvancedView(direct.panel(this, view)))'],
  ['diceEntry.submit(this, req, kit, payload);', 'direct.submit(this, kit); diceEntry.submit(this, req, kit, payload);'],
  ['playKit: this._quizTake(this._withShellHead(', 'playKit: direct.take(this, view, this._withShellHead('],
  ['onKitVerdictTap() {', 'onKitVerdictTap() {\n    if (direct.next(this)) return;'],
  ['if (!(await this.refreshRouteState())) { if (this._advancedReadyIntent === context) this._advancedReadyIntent = null; return; }',
    'if (!(await this.refreshRouteState()) || !current()) { if (this._advancedReadyIntent === context) { this._advancedReadyIntent = null; direct.retry(this); } return; }'],
  ['this._advancedReadyNodeId = node.nodeId;', 'if (direct.land(this, node)) return;\n    this._advancedReadyNodeId = node.nodeId;'],
]
function wired() {
  let src = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8')
  for (const [before, after] of wiring) {
    if (!src.includes(after)) {
      assert.equal(src.split(before).length, 2, before)
      src = src.replace(before, after)
    }
    assert.equal(src.split(after).length, 2, after)
  }
  return src
}

// 接上真实整屏 playKit、键盘、台面，沿用页面模板的两个事件。
function mount(w) {
  const p = w.page, d = p.data
  const tag = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').match(/<cy-playkit id="playKit"[^>]*>/)[0]
  const env = createEnv({ root: X })
  const shell = env.make('pages/playkit/components/playkit/index', {
    modern: d.modern, dice: d.dice.on, show: d.playKit.show, kit: p._kit(),
  })
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-hangman').self
  const stage = child.selectComponent('#cy-play-stage')
  shell.self.selectOwnerComponent = () => p
  child.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => child
  shell.self._pkStage = stage
  stage._pkHost = shell.self
  stage.setData({ reducedMotion: true })
  const emit = (name, detail) => {
    const bind = tag.match(new RegExp('bind:' + name + '="(\\w+)"'))
    if (bind) p[bind[1]]({ detail, currentTarget: { id: 'playKit' } })
  }
  shell.on = emit
  stage.__i.on = emit
  const find = p.selectComponent, set = p.setData
  p.selectComponent = id => id === '#playKit' ? shell.self : find(id)
  p.setData = function (patch, cb) {
    set.call(this, patch, cb)
    if ('playKit' in patch || 'playKit.show' in patch) shell.props({ show: d.playKit.show, kit: d.playKit.kit })
  }
  shell.self._paintKit(p._kit())
  shell.self._syncOutcome(true, p._kit())
  return {
    stage, child, env,
    submit(which) {
      child.onInput({ detail: { value: Object.values(KINDS.spell[which].picks).join('') } })
      assert.ok(child.data.canSubmit)
      child.onSubmit()
      child.onSubmit()
    },
    close() { p.selectComponent = find; p.setData = set; shell.destroy() },
  }
}

async function open(t, dice = true) {
  const load = host.loadPageConfig
  let w
  try {
    host.loadPageConfig = () => load(wired())
    w = await start({ dice, kinds: ['spell'], present: 'fullscreen', r5: true, rolls: [15],
      face: { spell: { inputMode: 'keyboard', pool: [] } } })
  } finally { host.loadPageConfig = load }
  t.after(() => w.close())
  if (dice) await w.opening()
  else await w.enter()
  w.clear()
  await w.at(1)
  w.lag = 300
  w.read(1)
  await sleep(60)
  w.page.onStoryTap({})
  await w.until(() => w.old() && w.page.data.playKit.show, '键盘题面打开', 3000)
  assert.equal(w.page._kit().inputMode, 'keyboard')
  assert.ok(!w.page._quizNow)
  w.count = () => w.srv.sent.filter(([op]) => op === 'action').length
  return w
}

function reading(w, m) {
  const d = w.page.data
  assert.equal(d.playKit.show, true)
  assert.ok(!d.playKit.quiz && !d.r5Verdict.show && !d.heroFlight?.opacity)
  assert.equal(m.child.data.solved, true)
  assert.ok(m.child.data.passShown)
  assert.equal(m.stage.data.verdict, 'win')
  assert.equal(m.stage.data.resultAction, '继续')
  assert.equal(m.stage.__i.find(q => q.at.catchtap === 'onResultTap').length, 1)
  assert.equal(w.arrived, undefined)
}

async function advance(w, m) {
  const page = w.page, d = page.data, set = page.setData
  const id = d.advancedPlay.node.nodeId
  const frames = []
  page.setData = function (patch, cb) {
    set.call(this, patch, cb)
    const seat = d.dice.seat, card = d.dice.cards?.[id]
    const rows = d.chapterParas, badge = rows.findIndex(p => p.kind === 'stopdone' && p.nodeId === id)
    frames.push({
      old: !d.playKit.show && (seat?.see && seat.id === id || card && !card.done &&
        rows.some(p => p.kind === 'game' && p.nodeId === id)),
      badge, count: rows.filter(p => p.kind === 'stopdone' && p.nodeId === id).length,
      story: badge >= 0 && rows.slice(badge + 1).some(p => p.kind === 'text' && p.in),
      next: seat?.see && seat.id !== id && !d.playKit.show,
    })
  }
  m.stage.onResultTap()
  m.stage.onResultTap()
  await w.until(() => frames.some(f => f.next), '下一站出现', 5000)
  await sleep(120)
  page.setData = set
  assert.deepEqual(w.arrived, [1])
  assert.ok(frames.every(f => !f.old && f.count <= 1))
  const badge = frames.findIndex(f => f.badge >= 0), story = frames.findIndex(f => f.story)
  assert.ok(badge >= 0 && badge <= story && story < frames.findIndex(f => f.next))
  assert.equal(frames.at(-1).count, 1)
}

test('整屏逐字：每包慢 300ms，错后刷新一次，答对后乱序与全量刷新不吞回复，双点仅到站一次', async t => {
  const w = await open(t), p = w.page, m = mount(w)
  const stopped = p._diceStopped
  let updates = 0
  p._diceStopped = function () { updates++; return stopped.call(this) }
  m.submit('wrong')
  await w.until(() => p._kit().version > 1, '判错')
  await m.env.clock.wait(50)
  assert.equal(m.child.data.verdict, 'no')
  assert.equal(updates, 1)
  const stale = structuredClone(w.game.data.state)
  w.game.hydrate(stale)
  assert.equal(updates, 1)
  m.submit('right')
  await w.until(() => m.stage.data.resultAction, '判对')
  assert.equal(w.count(), 2)
  const reply = w.game.data.state.outcomeFeedback.reply
  assert.equal(m.stage.data.outcomeCard.reply, reply)
  assert.equal(w.game.hydrate(stale), false)
  const snapshot = structuredClone(w.game.data.state)
  delete snapshot.outcomeFeedback
  delete snapshot.playKit.hangman.feedback
  w.game.hydrate(snapshot)
  p.loadData(false)
  await sleep(550)
  reading(w, m)
  assert.equal(m.stage.data.outcomeCard.reply, reply)
  w.deaf = true
  m.stage.onResultTap()
  await sleep(100)
  reading(w, m)
  w.deaf = false
  await advance(w, m)
  assert.equal(w.count(), 2)
  m.close()
})

test('整屏逐字：动作超时只查原回执，返回重进不重判、不自动离开', async t => {
  const w = await open(t), p = w.page, send = w.app.sendRequest
  let receipt, reads = 0
  w.app.sendRequest = r => {
    if (r.url.endsWith('/advanced/action')) {
      // 服务端已经写入，丢掉响应，等真实请求看门狗触发。
      return send({ ...r, success: result => {
        const cmd = w.srv.sent.find(([op]) => op === 'action')[1]
        receipt = { sessionId: cmd.sessionId, idempotencyKey: cmd.idempotencyKey, view: result.data }
      } })
    }
    if (r.url.endsWith('/advanced/receipt')) {
      reads++
      assert.equal(r.data.idempotencyKey, receipt.idempotencyKey)
      return setTimeout(() => r.success({ code: 200, data: receipt }), w.lag)
    }
    return send(r)
  }
  let m = mount(w)
  m.submit('right')
  await sleep(140)
  assert.equal(w.game.data.acting, true)
  assert.equal(m.child.data.solved, false)
  await w.until(() => m.stage.data.resultAction, '原回执找回', 30000)
  reading(w, m)
  assert.equal(reads, 1)
  p.onCardSystemBack({})
  await sleep(100)
  m.close()
  assert.equal(p.data.advancedPlay.show, false)
  w.card(1)
  await w.until(() => p.data.playKit.show && p._kit().solved, '重进已过题', 5000)
  m = mount(w)
  await sleep(550)
  reading(w, m)
  await advance(w, m)
  assert.equal(w.count(), 1)
  m.close()
})

test('普通整屏逐字：判对时还未放行，玩家点继续才查状态，等服务端放行只交一次到站', async t => {
  const w = await open(t, false), m = mount(w), send = w.app.sendRequest
  let allowed = false, reads = 0
  w.app.sendRequest = r => {
    if (!/\/advanced\/(action|state)$/.test(r.url)) return send(r)
    if (r.url.endsWith('/state')) reads++
    return send({ ...r, success: result => {
      if (!allowed) result.data.readyForBase = false
      r.success(result)
    } })
  }
  m.submit('right')
  await w.until(() => m.stage.data.resultAction, '判对')
  await sleep(480)
  reading(w, m)
  assert.equal(reads, 0)
  m.stage.onResultTap()
  m.stage.onResultTap()
  await sleep(120)
  assert.equal(reads, 1)
  reading(w, m)
  allowed = true
  m.stage.onResultTap()
  await w.until(() => w.done.has(1), '放行后到站', 5000)
  assert.equal(reads, 2)
  assert.deepEqual(w.arrived, [1])
  assert.equal(w.count(), 1)
  m.close()
})

test('路线先回已完成：全量重铺仍等玩家点继续，不再发到站', async t => {
  const w = await open(t), p = w.page, m = mount(w)
  m.submit('right')
  await w.until(() => m.stage.data.resultAction, '判对')
  const id = p.data.advancedPlay.node.nodeId
  const route = w.receive(id).routeState
  assert.equal(p._applyRouteState({ ...route, routeMode: 'BRANCH_GRAPH' }), true)
  await sleep(480)
  assert.equal(p.data.nodes.find(n => n.nodeId === id).done, true)
  assert.equal(p.data.playKit.show, true)
  assert.equal(m.stage.data.resultAction, '继续')
  m.stage.onResultTap()
  await sleep(200)
  assert.equal(p.data.playKit.show, false)
  assert.deepEqual(w.arrived, [1])
  assert.equal(w.count(), 1)
  m.close()
})
