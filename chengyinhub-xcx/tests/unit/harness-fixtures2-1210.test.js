'use strict'
/* harness-fixtures2-1210: every game fixture in scripts/_shot_states.js uses the backend's runtime shape
 * (AdvancedGameRuntimeServiceImpl.playKitRuntime → pickPlayKit), so each DevTools frame shows what production renders.
 * Item numbers follow docs/handoff/proto-parity-1208/HARNESS-FIXTURES-AUDIT-1210.md. */
const test = require('node:test')
const assert = require('node:assert/strict')
const h = require('../../scripts/_shot_states.js')

const kit = (k) => h.kitFor(k, { img: (n) => 'http://x/' + n })
const patch = (k, ph) => h.verdictPatch(k, ph, kit(k))

// FEEDBACK 1210 P1 (#313): production used to open in the empty upload state because the author photos only reached the
// unbound authorImages; now they reach the bound images unchanged, so the frame shows the author's photos.
test('#1 album: author images arrive as [{url,line}] and production shows them (bound images)', () => {
  const a = kit('album')
  assert.deepEqual(a.images[0], { url: 'http://x/9914611.jpg', line: '' })
  assert.deepEqual(a.images, a.authorImages)
  assert.equal(a.title, '相册')
  assert.ok(patch('album', 'correct').images.every((x) => typeof x.url === 'string'))
})

test('#2 dailySign: no lines and no serial before the claim; the claim brings one line', () => {
  const d = kit('dailySign')
  assert.deepEqual([d.lines, d.serialLabel, d.claimed], [[], '', false])
  assert.deepEqual(patch('dailySign', 'correct').lines, ['今日宜慢行'])
})

test('#3 profile: no placeholder, every question required', () => {
  for (const q of kit('profile').questions) { assert.ok(!q.placeholder, q.key); assert.equal(q.required, true) }
})

test('#4 scan: no title (component falls back to its own)', () => {
  assert.ok(!kit('scan').title)
})

test('#5 d20: not a preview, no kicker or outcome texts; the roll receipt has no text', () => {
  const d = kit('d20')
  assert.equal(d.preview, false)
  assert.equal(d.kicker, '')
  assert.ok(!('successText' in d) && !('failText' in d))
  assert.equal(patch('d20', 'correct').result.text, '')
})

test('#6 check: no title or outcome texts on the kit; settled text only in the receipt', () => {
  const c = kit('check')
  assert.ok(!('title' in c) && !('successText' in c) && !('failText' in c))
  assert.deepEqual(Object.keys(c.mods[0]).sort(), ['held', 'label', 'value', 'when'])
  assert.equal(patch('check', 'correct').receipt.text, '你稳稳翻了过去。')
})

test('#7 bingo: labels plus the built-in BingoCells condition per cell; no demo rewards', () => {
  const b = kit('bingo')
  assert.equal(b.labels.length, 9)
  assert.equal(b.cellSpecs[0].how, '完成第 1 个点')
  assert.equal(b.cellSpecs[4].how, '两天各来一次')
  assert.ok(b.cellSpecs.every((c) => c.how))
  assert.deepEqual([b.lineReward, b.fullReward], ['', ''])
})

test('#8 branch: options {id, t}, stepId and writable; no fb / end', () => {
  const b = kit('branch')
  assert.deepEqual(b.options, [{ id: 'o1', t: '跟它进弄堂' }, { id: 'o2', t: '目送它离开' }])
  assert.equal(b.stepId, 'a')
  assert.equal(b.writable, true)
})

test('#9 pricePair: items carry name', () => {
  assert.deepEqual(kit('pricePair').items.map((x) => x.name), ['A', 'B', 'C', 'D'])
})

test('#10 slowtask: waitDays / started / claimed / daysLeft as the backend always sends', () => {
  const s = kit('slowtask')
  assert.deepEqual([s.started, s.claimed, s.daysLeft], [false, false, 1])
  assert.ok(patch('slowtask', 'correct').unlockText)
})

test('#11 react / stopwatch: configs carry the validator-required goalMs / toleranceMs', () => {
  assert.equal(kit('react').goalMs, 320)
  assert.equal(kit('stopwatch').toleranceMs, 300)
})

test('#12 accusation correct: 正常结案 with terminal + screen', () => {
  const p = patch('accusation', 'correct')
  assert.deepEqual([p.outcome, p.outcomeLabel, p.terminal, p.screen], ['SOLVED', '正常结案', true, []])
})

test('#13 hidden: correct marks targets found (no passed); wrong uses one try', () => {
  const ok = patch('hidden', 'correct')
  assert.ok(!('passed' in ok))
  assert.ok(ok.targets.every((t) => t.found === true))
  assert.equal(patch('hidden', 'wrong').used, 1)
})

test('#14 / #15 hangman fills the blank on correct; hangman / typeIn wrong set wrongFeedback', () => {
  assert.deepEqual(patch('hangman', 'correct').slots[1], { i: 1, kind: 'FILLED', ch: '飞' })
  assert.equal(patch('hangman', 'wrong').wrongFeedback, '不对，再想想。')
  assert.equal(patch('typeIn', 'wrong').wrongFeedback, '不对，再想想。')
})

test('#16 mixer: lastTrackId on both verdicts', () => {
  assert.equal(patch('mixer', 'correct').lastTrackId, 'track0')
  assert.equal(patch('mixer', 'wrong').lastTrackId, 'track1')
})

test('#17 compare / sort: lastMarked / lastOrder come back', () => {
  assert.deepEqual(patch('compare', 'wrong').lastMarked, ['r2'])
  assert.deepEqual(patch('sort', 'correct').lastOrder, ['i0', 'i1', 'i2', 'i3'])
  assert.equal(patch('sort', 'wrong').lastOrder.length, 4)
})

test('#18 estimate: tiers are HIT / CLOSE / MISS, guess always present, no locked', () => {
  const w = patch('estimate', 'wrong')
  assert.deepEqual([w.tier, w.guess], ['MISS', 60])
  assert.ok(!('locked' in w) && !('locked' in patch('estimate', 'correct')))
})

test('#19 / #20 completion frames carry their content', () => {
  const r = patch('random', 'correct')
  assert.equal(r.drawn.length, 1)
  assert.equal(r.remaining, 3)
  assert.equal(patch('diyname', 'correct').value, '梧桐信')
  assert.ok(patch('note', 'correct').mine)
})

test('#21 compass / quiet / shout: no invented success field', () => {
  for (const k of ['compass', 'quiet', 'shout']) assert.ok(!('success' in patch(k, 'correct')), k)
})
