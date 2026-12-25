'use strict'
// 「大骰子的画布还了」在流程里怎么走：没说以前，路线图、护照都停手；说了、或者等不到，才放开。
const test = require('node:test'), assert = require('node:assert/strict')
const flow = require('../../../pages/playrun/components/run-stage/engine/flow.js')
const run = { enabled: true, phase: 'DONE', stateVersion: 9, sessionId: 's', pet: 'peng', card: { serial: 'A', completedAt: '2026-12-24 10:00' }, start: { final: true }, mid: null, end: { n: 18, final: true }, stat: { hp: 5, sta: 5, luck: 5 }, zero: [], echo: [], road: { over: true, now: 0 }, answers: [], deeds: [], items: [], ending: { lines: ['完'] }, say: {}, heals: {}, place: {} }
const at = (more) => { const r = { ...run, ...more }; let s = { ...flow.create({ book: true, map: true }), run: r, seen: r, scene: 'duel', kind: 'end', cast: true }; return { get s() { return s }, go(e) { const r = flow.next(s, e); s = r.state; return r.view } } }
const seen = (what) => (what === 'freed' ? { type: 'act', name: 'die-canvas-freed' } : { type: 'seen', what }), hush = (v) => v.parts.filter((p) => /run-(map|passport)/.test(p.name)).map((p) => !!p.data.hush), tick = (v, k) => ({ type: 'tick', key: v.timers.find((t) => t.do === k).key })
test('最后一颗停住：路线图、护照挂上，都停手；画布还了路线图才动手', () => {
  const g = at(); let v = g.go(seen('stop')); assert.deepEqual(hush(v), [true, true])
  v = g.go(seen('freed')); assert.deepEqual(hush(v), [true, true], '骰子还在掷，这时说的不算')
  v = g.go({ type: 'done', part: 'run-duel' }); assert.equal(v.step, 'leave'); assert.deepEqual(hush(v), [true, true])
  v = g.go(seen('freed')); assert.deepEqual(hush(v), [false, true]); assert.ok(!v.timers.some((t) => t.do === 'freed'))
})
test('一直没说还了：骰子拆掉以后等 3 秒，换几屏都不重新数，到点放开', () => {
  const g = at(); g.go(seen('stop')); let v = g.go({ type: 'done', part: 'run-duel' }); assert.ok(!v.timers.some((t) => t.do === 'freed'), '骰子还没拆，不数')
  v = g.go(tick(v, 'leave')); const t = v.timers.find((x) => x.do === 'freed'); assert.equal(t.ms, 3000); assert.deepEqual(hush(v), [true, true])
  v = g.go({ type: 'page', name: 'map' }); assert.equal(v.timers.find((x) => x.do === 'freed').key, t.key); assert.ok(hush(v).every(Boolean))
  v = g.go(tick(v, 'freed')); assert.equal(v.parts.find((p) => p.name === 'run-map').data.hush, undefined)
})
test('再掷一颗又占上；带到另一个总控的那一份不带着', () => { const g = at(); assert.equal(flow.pack(g.s).cast, false); g.go({ type: 'done', part: 'run-duel' }); g.go(seen('freed')); assert.equal(g.s.cast, false) })
test('写过话：骰子还在淡，画布先还了，路线图当场就动手，不等换屏', () => {
  const g = at({ echo: [{ stop: 8, text: '把门留着' }] }); g.go(seen('stop')); let v = g.go({ type: 'done', part: 'run-duel' }); assert.equal(g.s.tale, 'ink'); assert.deepEqual(hush(v), [true, true])
  v = g.go(seen('freed')); assert.equal(v.scene, 'duel'); assert.equal(g.s.bare, true); assert.deepEqual(hush(v), [false, true])
})
test('整场放完才说的那一句：放开路线图，不把结局提前挂上', () => {
  const g = at({ echo: [{ stop: 8, text: '把门留着' }] }); g.go(seen('stop')); g.go({ type: 'done', part: 'run-duel' })
  const v = g.go({ type: 'act', name: 'die-canvas-freed', payload: { all: true } }); assert.equal(g.s.bare, false); assert.ok(!v.parts.some((p) => p.name === 'story-ending')); assert.deepEqual(hush(v), [false, true])
})
test('没写过话：故事页铺结局时骰子留着，路线图一直停手；换了屏、还了才动手', () => {
  const g = at(); g.go({ type: 'page', name: 'tale-early' }); g.go(seen('stop')); let v = g.go({ type: 'done', part: 'run-duel' }); assert.equal(g.s.tale, 'wait'); assert.deepEqual(hush(v), [true, true])
  v = g.go({ type: 'page', name: 'tale-laid' }); assert.deepEqual(hush(v), [true, true]); v = g.go(tick(v, 'leave')); assert.equal(v.scene, 'read'); assert.deepEqual(hush(v), [true, true])
  assert.deepEqual(hush(g.go(seen('freed'))), [false, true])
})
