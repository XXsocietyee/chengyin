'use strict'
// story-tail.js 自己的规矩，用真时间
const test = require('node:test'), assert = require('node:assert/strict'), T = require('../../../pages/play/utils/story-tail.js')
const VH = 844, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

test('会变矮的都算上，不相干的不垫', () => {
  for (const k of ['chapterParas', 'chapterParas[3]', 'chapterParas[3].text', 'dice.way', 'dice.end', 'dice.mid.d', 'dice', 'quiz.land', 'quiz', 'playKit', 'flowHold', 'nextNode', 'allDone', 'dice.seatH']) assert.equal(T.may({ [k]: 1 }).length, 1, k)
  for (const k of ['chapterParas[3].in', 'chapterParas[3].chars', 'dice.edge', 'dice.lock', 'dice.page', 'dice.atlas', 'tail', 'quiz.veil', 'tilt', 'paraLimit']) assert.equal(T.may({ [k]: 1 }).length, 0, k)
})
test('到站时原样再写一遍的不垫：还是这一站、站数没少、行没变；换了站、行少了还垫', () => {
  const { same } = require('../../../pages/play/utils/story-tail.js'), now = { nextNode: { nodeId: 5 }, chapterRoute: { count: 2, stops: [1, 2] }, chapterParas: [{ text: '甲' }], playKit: {}, chapter: { id: 1 }, allDone: false }
  assert.ok(same(now, { nextNode: { nodeId: 5, x: 1 } }, 'nextNode')); assert.ok(same(now, { chapterRoute: { count: 2, stops: [3, 4] } }, 'chapterRoute')); assert.ok(same(now, { chapterParas: [{ text: '甲' }, { text: '乙' }] }, 'chapterParas'))
  assert.ok(same(now, { chapter: { id: 1 } }, 'chapter') && same(now, { allDone: false }, 'allDone')); assert.ok(!same(now, { chapter: { id: 2 } }, 'chapter') && !same(now, { allDone: true }, 'allDone'))
  const h = { dice: { seatH: 108, seat: { h: 108 } } }; assert.ok(same(h, { 'dice.seatH': 120 }, 'dice.seatH') && same(h, { 'dice.seatH': 88 }, 'dice.seatH'), '拿到定位卡变矮，空位还占着原来的高'); assert.ok(!same(h, { 'dice.seat': null }, 'dice.seat'))
  assert.ok(!same(now, { nextNode: null }, 'nextNode')); assert.ok(!same(now, { chapterRoute: { count: 2, stops: [3] } }, 'chapterRoute')); assert.ok(!same(now, { chapterParas: [{ text: '乙' }] }, 'chapterParas'))
})
test('量完怎么做：够不着就撤，露出来先滚回去，不满一屏留刚好那一点', () => {
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: null }), { off: 0 })
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: 900 }), { off: 0 })
  assert.deepEqual(T.plan({ at: 500, edge: 800, end: 700 }), { to: 398 })
  assert.deepEqual(T.plan({ at: 398, edge: 800, end: 802 }), { off: 0 })
  assert.deepEqual(T.plan({ at: 50, edge: 800, end: 700 }), { to: 0 })
  assert.deepEqual(T.plan({ at: 0, edge: 800, end: 700 }), { off: 102 })
})

/** 只有滚动区的小台子：手按着、量的时候正文又变、关掉开关 */
function page(o) {
  const p = Object.assign({ data: { dice: { on: true }, quiz: {}, playKit: {}, chapterFull: true, tail: 0 }, h: 2000, top: 1200, _storyAt: 1, _sky: true, sets: [] }, o)
  p.setData = function (d, cb) { p.sets.push(d); for (const k in d) if (/^dice\./.test(k)) p.data.dice[k.slice(5)] = d[k]; else if (k !== 'h') p.data[k] = d[k]; if ('h' in d) p.h = d.h; p.worst = Math.max(p.worst || 0, p.top - Math.max(0, p.h + p.data.tail - VH)); if (cb) cb() }
  p.createSelectorQuery = () => { let s; const q = { select: (x) => { s = x; return q }, boundingClientRect: () => q, fields: () => q, exec: (f) => setImmediate(() => { if (p.busy) p.busy(); if (s === '#storyTail') { if (p.h < p.top + VH) f([{ top: p.h - p.top }]) } else f([{ scrollTop: p.top, bottom: VH, node: { scrollTo: (x) => { p.top = x.top } } }]) }) }; return q }
  return Object.assign(p, T.methods())
}
test('手按着不撤、量的时候又变矮不撤旧的、关了开关不垫、没跑在 Skyline 上不动', async () => {
  const a = page(); a._tailOn(); a._storyTouchAt = Date.now() + 200; a.setData({ 'dice.way': null, h: 1500 }); assert.equal(a.data.tail, T.TALL); a.setData({ 'dice.at': 1 }); assert.equal(a.data.tail, T.TALL, '又往上加了'); await sleep(400); assert.ok(a.data.tail > 0); await sleep(900); assert.equal(a.data.tail, 0); assert.ok(a.top + VH <= 1500); assert.ok(!(a.worst > 0.5))
  const b = page(); b._tailOn(); let once = 0; b.busy = () => { if (!once++) { b.busy = null; b.setData({ 'dice.end': null, h: 1100 }) } }; b.setData({ 'dice.way': null, h: 1500 }); await sleep(900); assert.equal(b.data.tail, 0); assert.ok(!(b.worst > 0.5)); assert.ok(b.top + VH <= 1100)
  const c = page(); c.data.dice.noTail = true; c._tailOn(); c.setData({ 'dice.way': null }); assert.equal(c.data.tail, 0)
  const d = page({ _sky: false }); d._tailOn(); d.setData({ 'dice.way': null }); assert.equal(d.sets.length, 1); assert.equal(d.data.tail, 0)
})

// 真页面：滑过以后点「我已到达」，到题出来，一次都不垫。真机上开题时底下垫着更容易闪退
test('真页面点「我已到达」到题出来：底下一次都不垫', { timeout: 60000 }, async (t) => {
  const K = require('../story-gate/kit.js'), w = await K.start(t, { look: { style: 'SURVIVAL', palette: 'DEFAULT' }, lookClass: 'look--survival look-dice', at: 'lat' }), p = w.page, all = [], set = p.setData
  p.setData = function (d, cb) { if (d.tail) all.push(Object.keys(d).join()); return set.call(this, d, cb) }
  p._tailSet = null; p._sky = true; p._tailOn(); p._storyAt = 900; p._storyTop = 900
  p.goStop(9001); await w.until(w.can, '题'); await K.sleep(200); assert.deepEqual(all, [])
  p.setData({ quiz: Object.assign({}, p.data.quiz, { land: true }) }); p._going = { id: '9001' }; p.setData({ chapterRoute: { count: 1, stops: [] } }); assert.deepEqual(all.filter((k) => /chapterRoute/.test(k)), [], '到站路上一律不垫'); p._going = null
})
