'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
let def = null
const old = { Component: global.Component, Behavior: global.Behavior }
global.Behavior = (d) => d; global.Component = (d) => { def = d }
require('../../../pages/playrun/components/run-pet/index.js')
Object.assign(global, old)
const M = def.methods

function pet(want, frame) {
  const c = { t: 0, calls: [], _clk: { now: () => c.t }, _core: { actor: { want }, free: 1e9, tap() { c.calls.push('tap') } }, _f: { st: { name: want, frame }, body: {} } }
  return Object.assign(c, { _still: M._still, _stir: M._stir, _call: M._call, _halt() { c.calls.push('halt') }, _run() { c.calls.push('run') } })
}

test('站久了：喘完一口才定住，定整三口，接得上', () => {
  const c = pet('idle', 0)
  assert.equal(c._still(), 0)                       // 刚安静下来照常喘
  c.t = 12001; c._f.st.frame = 7
  assert.equal(c._still(), 0)                       // 喘到一半不定
  c._f.st.frame = 0
  assert.equal(Math.round(c._still()), 15500)       // 62 格 × 3 / 12
  assert.equal(c._still(), 0)                       // 歇完不能接着歇，先喘一口
  c._f.st.frame = 7; c._still(); c._f.st.frame = 0
  c._f.body.down = .1
  assert.equal(c._still(), 0)                       // 蔫着在慢慢喘，不定
})
test('马上有事要做就不定；定着时一叫就醒', () => {
  const c = pet('idle', 7); c._still(); c._f.st.frame = 0; c.t = 13000
  c._core.free = 5000; assert.equal(c._still(), 0)
  c._core.free = 1e9; assert.ok(c._still() > 0)
  c._nap = () => {}; c._turn = {}; c._call('tap', [])
  assert.deepEqual(c.calls, ['halt', 'run', 'tap'])
  assert.equal(c._still(), 0)                       // 刚被叫过，重新数安静
})
