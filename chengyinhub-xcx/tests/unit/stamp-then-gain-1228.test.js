'use strict'
// 站上那枚印、「获得」、飞进背包的东西、宠物的话，一件一件来（真机 2026-12-28 四样叠在一起）
const test = require('node:test'), assert = require('node:assert/strict')
test('印还在屏上：先记在页面上，走完放开并叫醒后面排着的', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let def; global.Component = (d) => { def = d }; global.getApp = () => ({ globalData: {} }); global.wx = global.wx || {}
  const f = require.resolve('../../pages/playkit/components/proto-bag/index.js'); delete require.cache[f]; require(f)
  let woke = 0; const page = { setData() {}, data: { nodes: [{ id: 1, name: '还东西', done: true }] }, _resumeStoryMoments() { woke += 1 } }
  global.getCurrentPages = () => [page]
  const c = Object.assign({ _attached: true, data: { nodes: [], fly: null, reducedMotion: true, lookClass: '', city: '' }, setData(p) { Object.assign(this.data, p) }, triggerEvent() {}, selectOwnerComponent: () => page }, def.methods)
  assert.equal(c.issueCollectible({ id: 1, name: '还东西' }), true); assert.equal(page._stampFly, true)
  t.mock.timers.tick(1400); assert.equal(page._stampFly, false); assert.equal(woke, 1)
  c._flown = null; c.issueCollectible({ id: 1, name: '还东西' }); def.lifetimes.detached.call(c); assert.equal(page._stampFly, false)
})
