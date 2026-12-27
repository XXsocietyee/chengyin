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
  // Unmatched roadRoll does not leak author roadWin/roadLose
  assert.equal(lastRollLine({ firstTry: { title: '钟楼' } }, author), '『钟楼』你一次就对了，我看见的')
})

test('E3: falls back to real run events in priority order and empty string if none', () => {
  assert.equal(
    lastRollLine({ roadRoll: 'pet_win', mostRetried: { title: 'A', attempts: 3 }, firstTry: { title: 'B' } }),
    '路上那回是我赢的，你记得吧'
  )
  assert.equal(
    lastRollLine({ roadRoll: 'player_win', mostRetried: { title: 'A', attempts: 3 }, firstTry: { title: 'B' } }),
    '路上那回，是你赢了我'
  )
  assert.equal(
    lastRollLine({ mostRetried: { title: '石桥', attempts: 4 }, firstTry: { title: 'B' } }),
    '『石桥』卡了你好久，我一直陪着'
  )
  // attempts <= 1 does not qualify as mostRetried
  assert.equal(
    lastRollLine({ mostRetried: { title: '石桥', attempts: 1 }, firstTry: { title: '钟楼' } }),
    '『钟楼』你一次就对了，我看见的'
  )
  assert.equal(lastRollLine({}), '')
  assert.equal(lastRollLine(null), '')
})

// --- E4: on-the-way pickup ---
test('E4: digs mid-walk with no popup/toast and deposits on station arrival', () => {
  const item = { id: 'p1', name: '旧车票' }
  const mid = roadPickupState({ bag: [], storyPickedIds: [] }, { type: 'dig', item })
  assert.deepEqual(mid.carrying, item)
  assert.equal(mid.bag.length, 0)
  assert.equal(mid.toast, '')
  assert.equal(mid.popup, false)
  assert.equal(mid.badgeDelta, 0)

  const arrived = roadPickupState(mid, { type: 'arrive' })
  assert.equal(arrived.carrying, null)
  assert.deepEqual(arrived.bag, [item])
  assert.deepEqual(arrived.storyPickedIds, ['p1'])
  assert.equal(arrived.toast, '获得 旧车票')
  assert.equal(arrived.popup, false)
  assert.equal(arrived.badgeDelta, 1)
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
