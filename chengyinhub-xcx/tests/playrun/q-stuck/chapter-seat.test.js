'use strict'
// 换章以后章名停在下半屏（真机 12-26 纸本 17000138）：收尾再对准一次。章名已经在上面、玩家碰过、盖着东西的不动。
const test = require('node:test'), assert = require('node:assert/strict')
global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844 }) }
const { methods } = require('../../../pages/playrun/story/way.js')
const H = require('../../../pages/playrun/components/story-side/carry.js').win('Height')
function page(top, more) {
  let lands = 0
  const p = { data: { dice: { fly: null }, chapter: { id: 3 }, chapterFull: true }, _wayS: 100, _storyTouchAt: 0, setData() {} }
  Object.assign(p, methods({ trail: {}, resume: {}, toast() {}, land() { lands += 1 } }), more)
  p.createSelectorQuery = () => { let f; const q = { select: () => q, boundingClientRect: (g) => { f = g; return q }, exec: () => f(top == null ? null : { top, height: 30 }) }; return q }
  p._waySeat(true); clearTimeout(p._wayQ); return lands
}
test('章名停在下半屏：再对准一次', () => { assert.equal(page(H * .68), 1) })
test('滚过了头、章名不在屏上：也再对准', () => { assert.equal(page(null), 1); assert.equal(page(-40), 1) })
test('不该动的都不动', () => {
  assert.equal(page(H * .2), 0); assert.equal(page(H * .2, { _wayT: 1 }), 0)
  assert.equal(page(H * .68, { _storyTouchAt: 200 }), 0); assert.equal(page(H * .68, { _playDisposed: true }), 0); assert.equal(page(H * .68, { _wayT: 1 }), 0)
})
