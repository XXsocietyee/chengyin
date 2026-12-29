// 真机 12-28 17:02、17:23：上一站的地图撤掉以后，点下一站「已到达」整页锁死。地图进门挂一次，换站只换目的地
const test = require('node:test'), assert = require('node:assert/strict')
const H = require('../helpers/route-playthrough-page.js'); H.installGlobals(); H.loadPageConfig()
const draw = require('../playrun/story-page/film-draw.js')
const { keepMap } = require('../../pages/play/utils/dice-lead.js')
const layout = draw.load(draw.PLAY)
Object.assign(layout.tpl, draw.load(require.resolve('../../pages/play/dice-card.wxml')).tpl); layout.using = {}
const only = (n) => n.flatMap((x) => { if (x.attrs && x.attrs.id === 'nextSeat') return [x]; const kids = only(x.kids || []); return kids.length ? [{ ...x, kids }] : [] })
layout.tree = only(layout.tree)
const flat = (r) => r.flatMap((x) => [x, ...flat(x[3] || [])])
const pin = (n) => ({ lat: 31 + n / 100, lng: 121 })
const stop = (id, more) => ({ card: true, id, ch: 2, place: true, name: 's' + id, pin: pin(id), ...more })
const base = () => ({ modern: true, chapterFull: true, chapter: { id: 2 }, chapterParas: [], paraLimit: 0, mapBusy: true, dice: { on: true, maps: true, leads: {}, cards: {}, seat: null }, playKit: {}, advancedPlay: {}, chapterGate: {}, quiz: {}, album: {}, nextNode: {} })
const put = (d, patch) => Object.assign(d.dice, keepMap(d, patch))
const maps = (d) => flat(draw.tree(draw.PLAY, d, () => null)).filter((n) => n[2].class === 'dc-map')
const go = (d) => flat(draw.tree(draw.PLAY, d, () => null)).filter((n) => (n[2].class || '').includes('dc-action')).map((n) => n[2]['data-nodeid'])

test('做完、没有下一站、不带位置的一站、换章：一直是同一张地图', () => {
  const d = base()
  put(d, { cards: { 4: stop(4) }, seat: { id: 4, see: true, h: 88 } })
  const first = maps(d); assert.equal(first.length, 1); assert.deepEqual(go(d), ['4'])
  const same = (at) => { const m = maps(d); assert.equal(m.length, 1); assert.equal(m[0][0], first[0][0]); assert.deepEqual(d.dice.stay.m.pin || d.dice.stay.pin, at) }
  put(d, { cards: { 4: stop(4, { done: true }) }, seat: null }); same(pin(4))
  assert.equal(d.dice.stay.on, false); assert.ok(!go(d).includes('4'), '藏着的那张不冒充做完的站')
  put(d, { cards: { 5: stop(5, { pin: null, place: false }) }, seat: { id: 5, see: true, h: 88 } }); same(pin(4)); assert.deepEqual(go(d), ['5'])
  d.chapter = { id: 3 }
  put(d, { cards: { 6: stop(6, { ch: 3 }) }, seat: { id: 6, see: true, h: 88 } }); same(pin(6)); assert.deepEqual(go(d), ['6'])
})
test('没有地图时不凭空挂一张；圣诞不动', () => {
  const d = base(); put(d, { cards: { 5: stop(5, { pin: null }) }, seat: { id: 5, see: true } }); assert.equal(d.dice.stay, undefined)
  const c = { ...base(), carol: true }; put(c, { cards: { 4: stop(4) }, seat: { id: 4, see: true } }); assert.equal(c.dice.stay, undefined)
})
