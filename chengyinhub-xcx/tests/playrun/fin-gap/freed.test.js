'use strict'
// 切在后台时收到「骰子的画布还了」：原样记住，回来照发一次。带 all 的只放开路线图和护照，不带的才挂结局那一屏
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), X = path.resolve(process.env.GAP_XCX || path.join(__dirname, '../../..'))
const H = require(X + '/tests/helpers/route-playthrough-page.js'), { component, canvas } = require(X + '/tests/playrun/story-page/mount.js')
const run = { enabled: true, phase: 'DONE', stateVersion: 9, sessionId: 's', pet: 'peng', card: { serial: 'A', completedAt: '2026-12-24 10:00' }, start: { final: true }, mid: null, end: { n: 18, total: 22, need: 18, ok: true, final: true }, stat: { hp: 5, sta: 5, luck: 5 }, zero: [], echo: [{ stop: 8, text: '把门留着' }], road: { over: true, now: 0 }, answers: [], deeds: [], items: [], ending: { version: 'whole', lines: ['完'] }, say: {}, heals: {}, place: {}, need: {} }
/** 总控停在收场那一步、写过话。回 { c, told 流程收到几次, hear 骰子说还了, end 结局挂上没有, hush 路线图和护照停没停手 } */
function stage(t) {
  H.installGlobals(); Object.assign(global.wx, { createOffscreenCanvas: canvas, onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {} }); global.getCurrentPages = () => []
  const c = component(X + '/pages/playrun/components/run-stage/index'); t.after(() => c.gone()); c.start({ send: () => new Promise(() => {}), topicId: 1, passport: true, map: true })
  Object.assign(c._s, { run, seen: run, scene: 'duel', kind: 'end', step: 'leave', tale: 'ink', cast: true, visit: 5 }); c._go({ type: 'seen', what: 'x' })
  const told = [], go = c._go; c._go = function (e) { if (e.name === 'die-canvas-freed') told.push(e.payload); return go.call(c, e) }
  return { c, told, hear: (payload) => c.onAct({ detail: { type: 'die-canvas-freed', payload } }), end: () => c._v.parts.some((p) => p.name === 'story-ending'), map: () => c._v.parts.filter((p) => p.name === 'run-map').map((p) => !!p.data.hush) }
}
const ALL = { all: true }
test('后台里只来带 all 的：回来不挂结局，路线图放开', (t) => {
  const s = stage(t); assert.deepEqual(s.map(), [true]); s.c.pageLife('hide'); s.hear(ALL); assert.equal(s.told.length, 0, '没人看的时候就办了'); s.c.pageLife('show')
  assert.equal(s.end(), false, '提前挂了结局'); assert.deepEqual([s.c._s.bare, s.c._s.cast], [false, false]); assert.deepEqual(s.map(), [false]); assert.deepEqual(s.told, [ALL])
})
test('后台里只来不带的：回来挂上结局', (t) => { const s = stage(t); s.c.pageLife('hide'); s.hear({}); assert.equal(s.end(), false); s.c.pageLife('show'); assert.equal(s.end(), true); assert.equal(s.told.length, 1) })
for (const [name, list] of [['先不带、后带 all', [{}, ALL]], ['先带 all、后不带', [ALL, {}]]]) test('两种都来（' + name + '）：按不带的算，只发一次', (t) => { const s = stage(t); s.c.pageLife('hide'); list.forEach(s.hear); s.c.pageLife('show'); assert.equal(s.end(), true); assert.deepEqual(s.told, [{}]) })
test('发过就清掉：再切一次后台回来不重发；换了一局也不带过去', (t) => {
  const s = stage(t); s.c.pageLife('hide'); s.hear({}); s.c.pageLife('show'); s.c.pageLife('hide'); s.c.pageLife('show'); assert.equal(s.told.length, 1)
  s.c.pageLife('hide'); s.hear({}); s.c.start({ send: () => new Promise(() => {}), topicId: 1 }); s.c.pageLife('show'); assert.equal(s.told.length, 1)
})
