'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {
  STUCK_IDLE_MS,
  STUCK_MAX_ASK,
  LOST_SCENE_MAX_LINES,
  leadProgress,
  stuckHintState,
  lastRollLine,
  roadPickupState,
  lostScene,
} = require('../../pages/play/utils/dice-upgrades.js')

// --- E1: pet map-leading ---
test('E1: returns static mode without location permission or invalid totals', () => {
  assert.deepEqual(leadProgress({ totalM: 200, remainM: 100, hasLocation: false }), { mode: 'static' })
  assert.deepEqual(leadProgress({ totalM: 200, remainM: 100 }), { mode: 'static' })
  assert.deepEqual(leadProgress({ totalM: 0, remainM: 0, hasLocation: true }), { mode: 'static' })
  assert.deepEqual(leadProgress({ totalM: 100, remainM: NaN, hasLocation: true }), { mode: 'static' })
})

test('E1: tracks forward progress and never moves backward', () => {
  const s1 = leadProgress({ totalM: 100, remainM: 60, hasLocation: true })
  assert.deepEqual(s1, {
    mode: 'live',
    remainM: 60,
    progress: 0.4,
    arrived: false,
    vibrate: false,
    jump: false,
  })
  // GPS drifts back to 80m: remainM must stay clamped at prevM (60m)
  const s2 = leadProgress({ totalM: 100, remainM: 80, prevM: s1.remainM, hasLocation: true })
  assert.equal(s2.remainM, 60)
  assert.equal(s2.progress, 0.4)
  assert.equal(s2.arrived, false)
})

test('E1: never passes destination and triggers vibrate + jump on arrival', () => {
  const over = leadProgress({ totalM: 100, remainM: -12, prevM: 15, hasLocation: true })
  assert.deepEqual(over, {
    mode: 'live',
    remainM: 0,
    progress: 1,
    arrived: true,
    vibrate: true,
    jump: true,
  })
  // After arrival, noisy GPS reading does not un-arrive
  const after = leadProgress({ totalM: 100, remainM: 25, prevM: 0, hasLocation: true })
  assert.equal(after.remainM, 0)
  assert.equal(after.arrived, true)
  assert.equal(after.vibrate, true)
  assert.equal(after.jump, true)
})

// --- E2: stuck hint prompt ---
test('E2: does not prompt without hint', () => {
  assert.deepEqual(stuckHintState({ idleMs: 90000, askedCount: 0, hasHint: false }), {
    shouldPrompt: false,
    askedCount: 0,
    remaining: 0,
    reason: 'no_hint',
  })
})

test('E2: prompts only after 45,000 ms idle and at most 2 times per question', () => {
  assert.equal(STUCK_IDLE_MS, 45000)
  assert.equal(STUCK_MAX_ASK, 2)

  const tooEarly = stuckHintState({ idleMs: 44999, askedCount: 0, hasHint: true })
  assert.equal(tooEarly.shouldPrompt, false)
  assert.equal(tooEarly.reason, 'not_idle')

  const first = stuckHintState({ idleMs: 45000, askedCount: 0, hasHint: true })
  assert.deepEqual(first, { shouldPrompt: true, askedCount: 1, remaining: 1, reason: 'idle_timeout' })

  const second = stuckHintState({ idleMs: 60000, askedCount: 1, hasHint: true })
  assert.deepEqual(second, { shouldPrompt: true, askedCount: 2, remaining: 0, reason: 'idle_timeout' })

  const third = stuckHintState({ idleMs: 120000, askedCount: 2, hasHint: true })
  assert.deepEqual(third, { shouldPrompt: false, askedCount: 2, remaining: 0, reason: 'max_reached' })
})

// --- E3: last-roll callback line ---
test('E3: prefers author lines matching the real road roll result', () => {
  const author = { roadWin: '作者：你赢了我', roadLose: '作者：我赢了你' }
  assert.equal(lastRollLine({ roadRoll: 'player_win' }, author), '作者：你赢了我')
  assert.equal(lastRollLine({ roadRoll: 'pet_win' }, author), '作者：我赢了你')
  // 12-27 业主 E05，网页定稿 run-play 的 memo()：没掷过不套用输赢台词，题名用「」。
  assert.equal(lastRollLine({ firstTry: { title: 'A' } }, author), '「A」你一次就对了，我看见的')
})

test('E3: falls back to real run events in priority order and empty string if none', () => {
  assert.equal(
    lastRollLine({ roadRoll: 'pet_win', mostRetried: { title: 'A', attempts: 3 }, firstTry: { title: 'B' } }),
    '路上那回是我赢的，你记得吧'
  )
  assert.equal(
    lastRollLine({ roadRoll: 'player_win', mostRetried: { title: 'A', attempts: 3 }, firstTry: { title: 'B' } }),
    '「A」卡了你好久，我一直陪着'
  )
  // 12-27 业主 E05，网页定稿 run-play 的 memo()：未写赢局台词时，重试、一次答对优先于赢局兜底。
  assert.equal(lastRollLine({ roadRoll: 'player_win' }), '路上那回，是你赢了我')
  assert.equal(lastRollLine({ roadRoll: 'player_win', firstTry: { title: 'B' } }), '「B」你一次就对了，我看见的')
  assert.equal(
    lastRollLine({ mostRetried: { title: 'A', attempts: 4 }, firstTry: { title: 'B' } }),
    '「A」卡了你好久，我一直陪着'
  )
  // attempts <= 1 does not qualify as mostRetried
  assert.equal(
    lastRollLine({ mostRetried: { title: 'A', attempts: 1 }, firstTry: { title: 'B' } }),
    '「B」你一次就对了，我看见的'
  )
  assert.equal(lastRollLine({}), '')
  assert.equal(lastRollLine(null), '')
})

// --- E4: on-the-way pickup ---
test('E03: digs silently and collects only on the matching tap', () => {
  const item = { id: 'p1', name: '旧车票' }
  const mid = roadPickupState({ bag: [], storyPickedIds: [] }, { type: 'dig', item })
  assert.deepEqual(mid.carrying, item)
  assert.equal(mid.bag.length, 0)
  assert.equal(mid.toast, '')
  assert.equal(mid.popup, false)
  assert.equal(mid.badgeDelta, 0)

  // 12-27 业主 E03，网页定稿 stops 的宠物拾取交互：走到终点仍叼着，点中才收。
  const waiting = roadPickupState(mid, { type: 'arrive' })
  assert.deepEqual(waiting, mid)
  assert.deepEqual(roadPickupState(waiting, { type: 'tap', id: '2' }), waiting)
  const arrived = roadPickupState(waiting, { type: 'tap', id: item.id })
  assert.equal(arrived.carrying, null)
  assert.deepEqual(arrived.bag, [item])
  assert.deepEqual(arrived.storyPickedIds, ['p1'])
  assert.equal(arrived.toast, '获得 旧车票')
  assert.equal(arrived.popup, false)
  assert.equal(arrived.badgeDelta, 1)
  const twice = roadPickupState(arrived, { type: 'tap', id: item.id })
  assert.deepEqual(twice.bag, [item])
  assert.equal(twice.badgeDelta, 0)
})

test('E4: deduplicates against storyPickedIds across E4 and G', () => {
  const item = { id: 'shared-1', name: '黄铜钥匙' }
  // Already picked by G before dig
  const blockedDig = roadPickupState({ bag: [], storyPickedIds: ['shared-1'] }, { type: 'dig', item })
  assert.equal(blockedDig.carrying, null)
  assert.equal(blockedDig.badgeDelta, 0)

  // Picked by G between dig and arrive
  const mid = roadPickupState({ bag: [], storyPickedIds: [] }, { type: 'dig', item })
  const dupArrive = roadPickupState({ ...mid, storyPickedIds: ['shared-1'] }, { type: 'arrive' })
  assert.equal(dupArrive.carrying, null)
  assert.equal(dupArrive.bag.length, 0)
  assert.equal(dupArrive.toast, '')
  assert.equal(dupArrive.badgeDelta, 0)
})

// --- E5: dice-loss alternate scene ---
test('E5: caps follow-up lines at 5 and trims blanks', () => {
  assert.equal(LOST_SCENE_MAX_LINES, 5)
  const out = lostScene({
    lines: ['一', '  ', '二', '三', '四', '五', '六', '七'],
    item: { id: 'i1', name: '徽章' },
    seen: false,
  })
  assert.deepEqual(out.lines, ['一', '二', '三', '四', '五'])
  assert.equal(out.grantItem, false)
  assert.equal(out.bagItem, null)
})

test('E5: collectible item only enters bag once seen === true', () => {
  const item = { id: 'i1', name: '徽章' }
  assert.equal(lostScene({ lines: ['输了'], item, seen: false }).grantItem, false)
  assert.equal(lostScene({ lines: ['输了'], item, seen: 1 }).grantItem, false)
  const seenOut = lostScene({ lines: ['输了'], item, seen: true })
  assert.equal(seenOut.grantItem, true)
  assert.deepEqual(seenOut.bagItem, item)
})

// --- Runtime wiring tests for E1–E5 in dice-lead.js / dice-run.js / dice-card.wxml ---
const fs = require('node:fs')
const path = require('node:path')
const diceLead = require('../../pages/play/utils/dice-lead.js')
const diceRun = require('../../pages/play/utils/dice-run.js')

function makeLeadPage(node, hooks) {
  const page = {
    data: { dice: { on: true, look: 'paper', pal: 'default' }, chapter: { id: 1 }, nodes: [node], gpsOk: true },
    _loc: null,
    _diceSet(patch) { Object.assign(this.data.dice, patch) },
    ...diceLead.methods,
    ...hooks,
  }
  return page
}

test('Wiring E1 + E4: dice-lead calls _diceLeadProgress and _diceRoadPickup on GPS fixes and vibrates on arrival', () => {
  const prevWx = global.wx
  const prevSetTimeout = global.setTimeout
  const vibrates = []
  const toasts = []
  const timers = []
  global.wx = {
    vibrateShort: o => vibrates.push(o),
    showToast: o => toasts.push(o),
  }
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length }
  try {
    const node = {
      nodeId: 101,
      chapterId: 1,
      name: '钟楼',
      address: '中山东路',
      lat: 31.23,
      lng: 121.47,
      done: false,
      roadPickup: { id: 'rp-1', name: '旧邮票' },
    }
    const leadCalls = []
    const pickupCalls = []
    let pickupState = {}
    const p = makeLeadPage(node, {
      setData(patch) { Object.assign(this.data, patch) },
      _diceLeadProgress(opts) { leadCalls.push(opts); return leadProgress(opts) },
      _diceRoadPickup(ev) {
        pickupCalls.push(ev)
        pickupState = roadPickupState(pickupState, ev)
        return pickupState
      },
    })

    // First fix ~111m away (u = 0)
    p._loc = { latitude: 31.231, longitude: 121.47, accuracy: 10, capturedAt: Date.now() }
    p._leadLay()
    assert.equal(leadCalls.length, 1)
    assert.equal(p.data.dice.leads[1].arrived, false)
    assert.match(p.data.dice.leads[1].leadText, /^还有 \d+ 米$/)
    assert.equal(p.data.dice.leads[1].u, 0)
    assert.equal(pickupCalls.length, 0)

    // Mid-walk fix ~30m away (u > 0.5): digs silently, no toast
    p._loc = { latitude: 31.23027, longitude: 121.47, accuracy: 10, capturedAt: Date.now() }
    p._leadLay()
    assert.equal(leadCalls.length, 2)
    assert.ok(p.data.dice.leads[1].u > 0.5)
    assert.equal(pickupCalls.length, 1)
    assert.equal(pickupCalls[0].type, 'dig')
    assert.equal(toasts.length, 0)

    // 12-27 业主 E02、E03，网页定稿 stops：半程闻，到站跳和震，点宠物后才飞包。
    assert.equal(p.data.dice.leads[1].sniff, true)
    assert.equal(timers[0].ms, 1500)
    timers[0].fn()
    assert.equal(p.data.dice.leads[1].sniff, false)
    p._loc = { latitude: 31.23, longitude: 121.47, accuracy: 10, capturedAt: Date.now() }
    p._leadLay()
    assert.equal(p.data.dice.leads[1].arrived, true)
    assert.equal(p.data.dice.leads[1].leadText, '到了')
    assert.equal(p.data.dice.leads[1].leadJump, true)
    assert.equal(vibrates.length, 1)
    assert.deepEqual(timers.map(t => t.ms), [1500, 900, 160, 320])
    timers.slice(2).forEach(t => t.fn())
    assert.equal(vibrates.length, 3)
    assert.equal(pickupCalls.length, 1)
    assert.equal(pickupState.bag.length, 0)
    assert.equal(p.data.roadPickupBanner, undefined)
    const carrying = p.data.dice.leads[1].carrying
    assert.deepEqual(carrying, node.roadPickup)
    p.data.chapterFull = true
    const tap = { currentTarget: { dataset: { nodeid: node.nodeId, ch: node.chapterId, pickup: carrying.id } } }
    p._leadAct(tap)
    p._leadAct(tap)
    assert.equal(pickupCalls.length, 2)
    assert.deepEqual(pickupCalls[1], { type: 'tap', id: carrying.id })
    assert.deepEqual(pickupState.bag, [node.roadPickup])
    assert.deepEqual(timers.slice(4).map(t => t.ms), [900, 2200])
    assert.equal(toasts.length, 0)
    assert.deepEqual(p.data.roadPickupBanner, { text: '获得 ' + carrying.name, image: '', flying: true, badgeDelta: 1 })
    assert.equal(p.data.dice.leads[1].carrying, null)
    assert.equal(p.data.dice.leads[1].badgeDelta, 1)

    // Re-render at arrival does not re-trigger vibrate or toast
    p._leadLay()
    assert.equal(vibrates.length, 3)
    assert.equal(toasts.length, 0)

    const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/dice-card.wxml'), 'utf8')
    assert.match(wxml, /m\.leadText/)
    assert.match(wxml, /m\.pickupToast/)
  } finally {
    global.wx = prevWx
    global.setTimeout = prevSetTimeout
  }
})

test('Wiring E2: _diceStuckArm / Touch / Clear manage 45s timer and call _diceStuckHint + pet.say max 2x', () => {
  const prevSetTimeout = global.setTimeout
  const prevClearTimeout = global.clearTimeout
  let nextId = 1
  const scheduled = new Map()
  global.setTimeout = (fn, ms) => {
    const id = nextId++
    scheduled.set(id, { fn, ms })
    return id
  }
  global.clearTimeout = id => { scheduled.delete(id) }
  try {
    const m = diceRun.methods(() => Promise.resolve({}), { toast() {} })
    const said = []
    const hintCalls = []
    const ctx = {
      data: { dice: { on: true }, quiz: { hasHint: true } },
      _playDisposed: false,
      _diceStage: { selectComponent: sel => sel === '#pet' ? { say: msg => said.push(msg) } : null },
      _diceStuckHint(opts) { hintCalls.push(opts); return m._diceStuckHint.call(this, opts) },
      _diceStuckArm: m._diceStuckArm,
      _diceStuckTouch: m._diceStuckTouch,
      _diceStuckClear: m._diceStuckClear,
      _diceStuckFire: m._diceStuckFire,
      onCardQuizAct: m.onCardQuizAct,
      onCardQuizDone: m.onCardQuizDone,
      onQuizAct() {},
      onQuizDone() {},
      _quizNow: { veil: true },
    }

    // No hint => no timer armed
    ctx._diceStuckArm(false)
    assert.equal(scheduled.size, 0)

    // Has hint => armed at 45000ms
    ctx._diceStuckArm(true)
    assert.equal(scheduled.size, 1)
    assert.equal(Array.from(scheduled.values())[0].ms, 45000)

    // Touch resets the timer
    const firstId = Array.from(scheduled.keys())[0]
    ctx.onCardQuizAct({ detail: { type: 'tap' } })
    assert.equal(scheduled.has(firstId), false)
    assert.equal(scheduled.size, 1)

    // Fire 1st time
    const [id1, t1] = Array.from(scheduled.entries())[0]
    scheduled.delete(id1)
    t1.fn()
    assert.equal(hintCalls.length, 1)
    assert.deepEqual(said, ['要看提示吗？'])
    assert.equal(scheduled.size, 1)

    // Fire 2nd time (max 2x, no further timer scheduled)
    const [id2, t2] = Array.from(scheduled.entries())[0]
    scheduled.delete(id2)
    t2.fn()
    assert.equal(hintCalls.length, 2)
    assert.deepEqual(said, ['要看提示吗？', '要看提示吗？'])
    assert.equal(scheduled.size, 0)

    // Clear removes pending timer on done
    ctx._diceStuckArm(true)
    assert.equal(scheduled.size, 1)
    ctx.onCardQuizDone({})
    assert.equal(scheduled.size, 0)
  } finally {
    global.setTimeout = prevSetTimeout
    global.clearTimeout = prevClearTimeout
  }
})

test('Wiring E3: _diceTale and _diceBook share exact lastLine without requiring host _diceLastRollLine', () => {
  const m = diceRun.methods(() => Promise.resolve({ code: 200, data: {} }), { toast() {} })
  const ctx = {
    data: {
      dice: { on: true, page: { ending: { authorLines: { roadWin: '作者：你赢了我' } }, passport: {} } },
      nodes: [],
      topicId: 1,
      activityId: 0,
    },
    _runPanels: { run: { sessionId: 's1', phase: 'PLAYING', roadRoll: 'player_win' } },
    _diceStage: { tell() {} },
    _diceKit: { playOf: () => ({ nodes: [] }) },
    _runSessionScope: () => 'scope-1',
    _diceSet(patch) { Object.assign(this.data.dice, patch) },
    setData(patch) {
      if (patch['dice.page.passport']) this.data.dice.page.passport = patch['dice.page.passport']
    },
    _diceEndingChapter: () => Promise.resolve(null),
    _diceTale: m._diceTale,
    _diceBook: m._diceBook,
    _diceBookMore() {},
    _diceRouteCard() {},
    _diceTell() {},
    _reviewOrderedNodes: () => [],
    _reviewDistanceKm: () => 0,
    _runElapsedSeconds: () => 0,
  }
  ctx._diceTale({ over: true })
  ctx._diceBook()
  assert.equal(ctx.data.dice.lastLine, '作者：你赢了我')
  assert.equal(ctx.data.dice.page.passport.lastLine, '作者：你赢了我')
})

test('Wiring E3: 最后一句算错了结局照样出来', async () => {
  const diceUpgrades = require('../../pages/play/utils/dice-upgrades.js')
  const orig = diceUpgrades.lastRollLine
  diceUpgrades.lastRollLine = () => { throw new Error('boom') }
  try {
    const m = diceRun.methods(() => Promise.resolve({ code: 200, data: {} }), { toast() {} })
    const told = []
    const ctx = {
      data: {
        dice: { on: true, page: { ending: {}, passport: {} } },
        nodes: [],
        topicId: 1,
        activityId: 0,
      },
      _runPanels: { run: { sessionId: 's1', phase: 'DONE', roadRoll: 'player_win' } },
      _diceStage: { tell() {} },
      _diceKit: { playOf: () => ({ nodes: [] }) },
      _runSessionScope: () => 'scope-1',
      _diceSet(patch) { Object.assign(this.data.dice, patch) },
      setData() {},
      _diceEndingChapter: () => Promise.resolve(null),
      _diceTale: m._diceTale,
      _diceBook: m._diceBook,
      _diceBookMore() {},
      _diceRouteCard() {},
      _diceTell(ev) { told.push(ev) },
      _reviewOrderedNodes: () => [],
      _reviewDistanceKm: () => 0,
      _runElapsedSeconds: () => 0,
    }
    ctx._diceTale({ over: true })
    ctx._diceBook()
    await new Promise((r) => setTimeout(r, 20))
    assert.ok(told.includes('ending-bottom'), '最后一句抛错时结局仍应走到 ending-bottom')
  } finally {
    diceUpgrades.lastRollLine = orig
  }
})

test('Wiring E5: _diceShowLostScene calls _diceLostScene, caps at 5, and grants only when seen === true', () => {
  const m = diceRun.methods(() => Promise.resolve({}), { toast() {} })
  const calls = []
  const ctx = {
    data: { dice: { on: true } },
    _diceSet(patch) { Object.assign(this.data.dice, patch) },
    _diceLostScene(raw) { calls.push(raw); return m._diceLostScene.call(this, raw) },
    _diceShowLostScene: m._diceShowLostScene,
  }
  const item = { id: 'badge-1', name: '夜路徽章' }
  const r1 = ctx._diceShowLostScene({ lines: ['一', '二', '三', '四', '五', '六'], item, seen: false })
  assert.equal(calls.length, 1)
  assert.equal(r1.grantItem, false)
  assert.equal(ctx.data.dice.lostLines.length, 5)
  assert.equal(ctx.data.dice.lostScene.grantItem, false)
  assert.equal(ctx.data.dice.lostScene.bagItem, null)

  const r2 = ctx._diceShowLostScene({ lines: ['一', '二'], item, seen: true })
  assert.equal(calls.length, 2)
  assert.equal(r2.grantItem, true)
  assert.deepEqual(ctx.data.dice.lostScene.bagItem, item)
})

test('A3 stopCard: 保留玩家写过的那句话、已完成兜底和成品图(对照网页定稿 play.html:6745 / q.js:96)', () => {
  const diceLead = require('../../pages/play/utils/dice-lead.js')
  const fs = require('node:fs')
  const path = require('node:path')
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/dice-card.wxml'), 'utf8')
  assert.match(wxml, /<image wx:if="\{\{m\.done && m\.img\}\}" class="dc-done-img"/)

  const page = {
    data: {
      carol: false,
      isMock: false,
      isPreview: false,
      topicId: 1,
      chapter: { id: 10 },
      nodes: [
        { nodeId: 1, chapterId: 10, name: '老邮局', done: true, status: 'COMPLETED' },
        { nodeId: 2, chapterId: 10, name: '钟楼', done: true, status: 'COMPLETED' },
        { nodeId: 3, chapterId: 10, name: '临时站', done: false, status: 'IN_PROGRESS' },
      ],
      chapterParas: [
        { kind: 'stopdone', nodeId: 1, mine: '寄给明年的信', mineImg: 'https://x.test/done1.png', echo: { answer: '等她来' } },
        { kind: 'stopdone', nodeId: 2 },
        { kind: 'stopdone', nodeId: 3 },
      ],
      chapterPrior: [],
      dice: { on: true, echo: {} },
    },
    _quizLaid: { id: 3 },
  }
  const built = diceLead.cards(page)
  assert.equal(built[1].result, '等她来')
  assert.equal(built[1].img, 'https://x.test/done1.png')
  assert.equal(built[2].result, '')
  assert.equal(built[2].doneLabel, '已完成')
  assert.equal(built[2].review, false)
  assert.equal(built[2].img, undefined)
  assert.equal(built[3].result, '')
  assert.equal(built[3].doneLabel, undefined)
  assert.equal(built[3].review, false)
})
