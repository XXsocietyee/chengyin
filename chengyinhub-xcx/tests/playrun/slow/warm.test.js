'use strict'
// 只给真机对照：diceOff 写 warm，总控不提前备骰子，别的照原样
const test = require('node:test'), assert = require('node:assert/strict'), g = {}; let def; global.getApp = () => ({ globalData: g }); global.Component = (o) => { def = o }; global.wx = {}
require('../../../pages/playrun/components/run-stage/index.js')
test('开关', () => {
  g.diceOff = 'warm'; let read = 0; const me = new Proxy({}, { get() { read += 1; throw new Error('动手了') } })
  def.methods._warm.call(me); assert.equal(read, 0); assert.equal(g.offHit.warm, 1)
  g.diceOff = ''; assert.throws(() => def.methods._warm.call(me), /动手了/); assert.equal(g.offHit.warm, 1)
})
