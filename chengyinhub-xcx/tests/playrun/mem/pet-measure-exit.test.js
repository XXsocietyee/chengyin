'use strict'
// 由 attached 发起查询，只由替身保留原生回调，不额外保留组件。
const test = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const { component } = require('../story-page/mount.js')
const file = require.resolve('../../../pages/playrun/components/run-pet/index.js').slice(0, -3)
const turn = () => new Promise(resolve => setImmediate(resolve))

function mount(pending, Marker) {
  const pet = component(file, { show: true, storyCard: true, pet: 'peng', look: 'paper', mode: 'corner' })
  const stage = { data: { d: {} }, marker: new Marker() }
  pet.selectOwnerComponent = () => stage
  pet.createSelectorQuery = () => ({
    select() { return this }, boundingClientRect() { return this }, node() { return this },
    exec(cb) { pending.push(cb) },
  })
  pet.up()
  pet.pageLife('resize')
  assert.equal(pending.length, 2)
  return () => { pet.pageLife('hide'); pet.gone() }
}

test('角宠首次量框和旋屏量框不回，离开后两个回调都不能再留着舞台', async t => {
  class StageMarker {}
  const old = global.wx, pending = []
  global.wx = {
    getDeviceInfo: () => ({ platform: 'android' }),
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
    getStorageSync() {}, nextTick: f => f(),
  }
  t.after(() => { global.wx = old })
  let leave = mount(pending, StageMarker)
  assert.equal(queryObjects(StageMarker), 1)
  leave()
  leave = null
  await turn()
  const held = queryObjects(StageMarker)
  pending.reverse().forEach(cb => cb([null, { node: { getContext: () => assert.fail('离开后重新装了画布') } }]))
  pending.length = 0
  await turn()
  assert.equal(queryObjects(StageMarker), 0)
  assert.equal(held, 0)
})
