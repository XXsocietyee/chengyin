'use strict'
// 猜图:先选、按「确认」才判;圣诞颂歌(direct)照旧点一张就交
const test = require('node:test'), assert = require('node:assert/strict')
function make(direct) {
  let def; global.Component = (o) => { def = o }; global.Behavior = (b) => b; global.wx = global.wx || {}
  const f = require.resolve('../../pages/playkit/components/playkit-pricepair/index.js'); delete require.cache[f]; require(f)
  const sent = [], c = Object.assign({ data: { posters: [{ id: 'a', state: '' }, { id: 'b', state: '' }, { id: 'c', state: 'no' }], chosen: -1, submitting: false, revealed: false, direct }, setData(p) { Object.assign(this.data, p) }, triggerEvent(n, d) { sent.push([n, d]) } }, def.methods)
  return { c, sent, tap: (i) => c.onPick({ currentTarget: { dataset: { i } } }) }
}
test('选了不交,换得了、取消得了,确认只交一次', () => {
  const { c, sent, tap } = make(false)
  c.onConfirm(); tap(0); tap(1); tap(1); assert.equal(c.data.chosen, -1); tap(2); assert.equal(c.data.chosen, -1, '错过的那张不再选'); tap(1)
  assert.deepEqual(sent, []); c.onConfirm(); c.onConfirm(); tap(0)
  assert.deepEqual(sent, [['submit', { index: 1, pickId: 'b' }]])
})
test('圣诞颂歌:点一张就交', () => { const { sent, tap } = make(true); tap(0); assert.deepEqual(sent, [['submit', { index: 0, pickId: 'a' }]]) })
